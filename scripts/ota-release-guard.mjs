#!/usr/bin/env node
// OTA release guard — MANDATORY for every production OTA (Peter 2026-12-02).
//
//   node scripts/ota-release-guard.mjs verify  --profile production --expected-runtime <fp> --build-id <easBuildId> [--require <str>]... [--out <dir outside the repo>]
//   node scripts/ota-release-guard.mjs publish --record <outDir>.record.json --confirm <checksum>
//
// verify (read-only towards EAS; writes only the local export + record):
//   1. clean git tree, no local .env files, HEAD recorded
//   2. EAS environment variables match the profile (values of keys never printed)
//   3. runtime fingerprint == --expected-runtime (and == EAS build record if --build-id)
//   4. export with a CLEARED Metro cache via `eas env:exec <env>` (iOS)
//   5. bundle scan: PROD/STAGING URLs, STAGING-only markers, extra --require strings
//   6. checksum of the export, channel/branch mapping, the group live for THIS
//      runtime (update:list), rollback (= republish that group) + publish commands
//   → writes <out>.record.json; exit 1 on ANY mismatch.
//
// publish (NOT for use without Peter's explicit go):
//   re-checks HEAD, clean tree and the export checksum against the record and
//   the --confirm value, then publishes EXACTLY that export with --skip-bundler.
//   Post-publication smoke test remains manual (see CLAUDE.md "OTA release guard").

import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  PROFILES,
  checkEnv,
  currentGroupForRuntime,
  dirChecksum,
  forbiddenEnvFiles,
  isCleanGitStatus,
  parseEasEnvList,
  publishCommand,
  rollbackCommand,
  scanBundle,
} from './lib/otaGuardCore.mjs';

const args = process.argv.slice(2);
const cmd = args[0];
function opt(name, multi = false) {
  const vals = [];
  for (let i = 1; i < args.length; i++) if (args[i] === `--${name}`) vals.push(args[i + 1]);
  return multi ? vals : vals[0];
}
function sh(command, { quiet = false } = {}) {
  return execSync(command, { encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
}
const errors = [];
function fail(msg) {
  errors.push(msg);
  console.error(`✗ ${msg}`);
}
function ok(msg) {
  console.log(`✓ ${msg}`);
}
function abortIfErrors(stage) {
  if (errors.length) {
    console.error(`\nABORTED at ${stage}: ${errors.length} problem(s). Nothing was published.`);
    process.exit(1);
  }
}
function fingerprint() {
  const out = sh('npx expo-updates fingerprint:generate --platform ios', { quiet: true });
  return JSON.parse(out).hash;
}
function gitState() {
  return {
    head: sh('git rev-parse HEAD', { quiet: true }).trim(),
    porcelain: sh('git status --porcelain', { quiet: true }),
  };
}
function findBundle(outDir) {
  const dir = join(outDir, '_expo', 'static', 'js', 'ios');
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).find((n) => n.endsWith('.hbc'));
  return f ? join(dir, f) : null;
}

if (cmd === 'verify') {
  const profileName = opt('profile');
  const profile = PROFILES[profileName];
  const expectedRuntime = opt('expected-runtime');
  const buildId = opt('build-id');
  // Export OUTSIDE the repo by default: .gitignore and other repo files are
  // part of the Expo fingerprint (verified 2026-12-02), so the guard must not
  // need any repo change to hold its output.
  const git0 = gitState();
  const outDir = resolve(opt('out') ?? join('..', 'qv-ota-exports', `${profileName}-${git0.head.slice(0, 7)}`));
  const extra = opt('require', true);
  // --build-id is mandatory: the expected runtime must be checked against the
  // EAS build record of the binary the update targets, not typed from memory.
  if (!profile || !expectedRuntime || !buildId) {
    console.error('usage: verify --profile production|preview --expected-runtime <fp> --build-id <easBuildId> [--require <str>] [--out dir]');
    process.exit(2);
  }

  // 1. git + local env files
  const git = gitState();
  if (!isCleanGitStatus(git.porcelain)) fail('git working tree is not clean');
  else ok(`clean git tree at ${git.head}`);
  const envFiles = forbiddenEnvFiles(readdirSync('.'));
  if (envFiles.length) fail(`local env file(s) present: ${envFiles.join(', ')} (remove them; only .env.example is allowed)`);
  else ok('no local .env files');
  abortIfErrors('git/env-files');

  // 2. EAS environment
  let envText = '';
  try {
    envText = sh(`npx eas env:list --environment ${profile.easEnvironment} --format long --include-sensitive`, { quiet: true });
  } catch (e) {
    fail(`eas env:list failed: ${String(e.stdout || e.message).split('\n')[0]}`);
  }
  abortIfErrors('EAS environment');
  const envErrors = checkEnv(parseEasEnvList(envText), profile);
  envErrors.forEach(fail);
  if (!envErrors.length) ok(`EAS environment "${profile.easEnvironment}" matches profile`);
  abortIfErrors('EAS environment');

  // 3. fingerprint
  let fp = '';
  try {
    fp = fingerprint();
  } catch (e) {
    fail(`fingerprint generation failed: ${e.message}`);
  }
  if (fp && fp !== expectedRuntime) fail(`runtime fingerprint ${fp} != expected ${expectedRuntime}`);
  else if (fp) ok(`fingerprint ${fp}`);
  if (buildId) {
    let b = {};
    try {
      b = JSON.parse(sh(`npx eas build:view ${buildId} --json`, { quiet: true }));
    } catch (e) {
      fail(`eas build:view ${buildId} failed: ${e.message}`);
    }
    if (b.runtimeVersion !== expectedRuntime) fail(`EAS build ${buildId} runtime ${b.runtimeVersion} != expected ${expectedRuntime}`);
    else ok(`EAS build ${buildId} runtime matches (build ${b.appBuildVersion}, channel ${b.channel})`);
    if (b.channel && b.channel !== profile.channel) fail(`EAS build channel ${b.channel} != profile channel ${profile.channel}`);
  }
  abortIfErrors('fingerprint');

  // 4. export with cleared cache
  rmSync(outDir, { recursive: true, force: true });
  try {
    sh(`npx eas env:exec ${profile.easEnvironment} "npx expo export --platform ios --output-dir ${outDir} --clear" --non-interactive`, { quiet: true });
  } catch (e) {
    fail(`export failed: ${String(e.stderr || e.message).split('\n').filter(Boolean).slice(-1)[0]}`);
  }
  abortIfErrors('export');
  const bundle = findBundle(outDir);
  if (!bundle) fail('export produced no iOS .hbc bundle');
  abortIfErrors('export');
  ok(`exported ${bundle}`);

  // 5. bundle scan
  const scanErrors = scanBundle(readFileSync(bundle), profile, extra);
  scanErrors.forEach(fail);
  if (!scanErrors.length) ok(`bundle scan passed (${profile.bundleMustContain.length + extra.length} required, ${profile.bundleMustNotContain.length} forbidden)`);
  // working tree must still be clean after export (dist dirs must be ignored)
  if (!isCleanGitStatus(gitState().porcelain)) fail('export modified tracked files or left untracked files (add the out dir to .gitignore)');
  abortIfErrors('bundle scan');

  // 6. checksum, baseline, record
  const checksum = dirChecksum(outDir);
  ok(`export checksum ${checksum}`);
  let baseline = null;
  let currentGroup = null;
  try {
    // channel → branch mapping only; channel:view lists just the branch's
    // newest group across ALL runtimes, so it cannot give the live group.
    const ch = JSON.parse(sh(`npx eas channel:view ${profile.channel} --json --non-interactive`, { quiet: true }));
    const br = ch.currentPage.updateBranches.find((x) => x.name === profile.branch);
    if (!br) fail(`channel ${profile.channel} does not map to branch ${profile.branch}`);
  } catch (e) {
    fail(`could not read channel ${profile.channel}: ${e.message}`);
  }
  try {
    const list = JSON.parse(
      sh(
        `npx eas update:list --branch ${profile.branch} --platform ios --runtime-version ${expectedRuntime} --limit 10 --json --non-interactive`,
        { quiet: true },
      ),
    );
    baseline = (list.currentPage ?? []).map((u) => ({
      group: u.group,
      runtimeVersion: u.runtimeVersion,
      isRollBackToEmbedded: !!u.isRollBackToEmbedded,
      message: u.message,
    }));
    currentGroup = currentGroupForRuntime(baseline, expectedRuntime);
    ok(`baseline: ${currentGroup ? `live group for runtime = ${currentGroup}` : 'no update for this runtime (devices run the embedded bundle)'}`);
  } catch (e) {
    fail(`could not list updates on branch ${profile.branch} for runtime ${expectedRuntime}: ${e.message}`);
  }
  abortIfErrors('baseline');

  const message = `${profileName} OTA ${git.head.slice(0, 7)} (guard-verified ${checksum.slice(0, 12)})`;
  const record = {
    verifiedAt: new Date().toISOString(),
    profile: profileName,
    commit: git.head,
    runtimeVersion: expectedRuntime,
    easBuildId: buildId ?? null,
    outDir,
    bundle,
    checksum,
    requiredExtraStrings: extra,
    baseline,
    liveGroupBeforePublish: currentGroup,
    rollbackCommand: rollbackCommand(profile, expectedRuntime, currentGroup),
    publishCommand: publishCommand(profile, outDir, message),
    postPublishSmokeTest: 'CLAUDE.md → "OTA release guard" → smoke test',
  };
  writeFileSync(`${outDir}.record.json`, JSON.stringify(record, null, 2));
  console.log(`\nVERIFIED. Record: ${outDir}.record.json`);
  console.log(`Rollback (record BEFORE publishing): ${record.rollbackCommand}`);
  console.log(`Publish only with Peter's go: node scripts/ota-release-guard.mjs publish --record ${outDir}.record.json --confirm ${checksum}`);
} else if (cmd === 'publish') {
  const recordPath = opt('record');
  const confirm = opt('confirm');
  if (!recordPath || !confirm) {
    console.error('usage: publish --record <file> --confirm <checksum>');
    process.exit(2);
  }
  const record = JSON.parse(readFileSync(recordPath, 'utf8'));
  const git = gitState();
  if (git.head !== record.commit) fail(`HEAD ${git.head} != verified commit ${record.commit}`);
  if (!isCleanGitStatus(git.porcelain)) fail('git working tree is not clean');
  if (confirm !== record.checksum) fail('--confirm does not match the verified checksum');
  const now = dirChecksum(record.outDir);
  if (now !== record.checksum) fail(`export changed since verification (${now} != ${record.checksum})`);
  if (fingerprint() !== record.runtimeVersion) fail('runtime fingerprint changed since verification');
  abortIfErrors('pre-publish re-check');
  ok('re-check passed; publishing the verified export');
  const out = sh(record.publishCommand, { quiet: true });
  const updates = JSON.parse(out);
  for (const u of updates) {
    console.log(`published group ${u.group} runtime ${u.runtimeVersion} commit ${u.gitCommitHash}`);
    if (u.runtimeVersion !== record.runtimeVersion) fail(`published runtime ${u.runtimeVersion} != ${record.runtimeVersion}`);
    if (u.gitCommitHash !== record.commit) fail(`published commit ${u.gitCommitHash} != ${record.commit}`);
  }
  writeFileSync(recordPath, JSON.stringify({ ...record, publishedAt: new Date().toISOString(), published: updates.map((u) => ({ group: u.group, id: u.id })) }, null, 2));
  if (errors.length) {
    console.error(`\nPUBLISHED WITH MISMATCH — evaluate rollback now: ${record.rollbackCommand}`);
    process.exit(1);
  }
  console.log('\nPublished. Run the post-publication smoke test now.');
} else {
  console.error('usage: ota-release-guard.mjs verify|publish ...');
  process.exit(2);
}
