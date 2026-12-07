// Pure checks for scripts/ota-release-guard.mjs (no I/O except hashing files).
// Unit-tested in backend/content/test/otaGuardCore.test.ts.
//
// Background (2026-12-02): an `expo export` without --clear reused Metro's
// transform cache and inlined the STAGING Supabase URL into a "production"
// bundle. Every production OTA must therefore be exported with a cleared
// cache, scanned, checksummed and published exactly as verified.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const SUPABASE = {
  prod: 'https://pyndqehlebtxochwpwex.supabase.co',
  staging: 'https://tottbiuikbdarsjlpxwn.supabase.co',
};

/**
 * Release profiles. `requiredEnv` values: string = exact match, true = must
 * exist (value never printed). Bundle rules are byte-string searches in the
 * Hermes bytecode (.hbc), which stores ASCII string literals verbatim.
 */
export const PROFILES = {
  production: {
    easEnvironment: 'production',
    channel: 'production',
    branch: 'production',
    requiredEnv: {
      EXPO_PUBLIC_SUPABASE_URL: SUPABASE.prod,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: true,
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: true,
      EXPO_PUBLIC_YT_OWN_WRAPPER: '1',
    },
    bundleMustContain: [SUPABASE.prod.replace('https://', '')],
    bundleMustNotContain: [
      SUPABASE.staging.replace('https://', ''),
      // STAGING-only S8 debug UI (badge / failure simulation). Absent from a
      // correct production export (verified 2026-12-02).
      'YT privacy',
      'sim armed',
    ],
  },
  preview: {
    easEnvironment: 'preview',
    channel: 'preview',
    branch: 'preview',
    requiredEnv: {
      EXPO_PUBLIC_SUPABASE_URL: SUPABASE.staging,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: true,
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: true,
      EXPO_PUBLIC_YT_OWN_WRAPPER: '1',
    },
    bundleMustContain: [SUPABASE.staging.replace('https://', '')],
    // The bare PROD ref may appear (storageTransition PROTECTED_SESSION_REFS);
    // the PROD Supabase host must not.
    bundleMustNotContain: [SUPABASE.prod.replace('https://', '')],
  },
};

/**
 * Parses `eas env:list --format long --include-sensitive` output into
 * { NAME: value }. Blocks look like "Name  X\nValue  Y\n...".
 */
export function parseEasEnvList(text) {
  const out = {};
  let current = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.match(/^(Name|Value)\s+(.*)$/);
    if (!m) continue;
    if (m[1] === 'Name') current = m[2].trim();
    else if (current) {
      out[current] = m[2].trim();
      current = null;
    }
  }
  return out;
}

/** Returns error strings (never containing secret values). */
export function checkEnv(envMap, profile) {
  const errors = [];
  for (const [name, expected] of Object.entries(profile.requiredEnv)) {
    if (!(name in envMap) || envMap[name] === '') {
      errors.push(`env ${name} missing in EAS environment "${profile.easEnvironment}"`);
    } else if (expected !== true && envMap[name] !== expected) {
      const shown = name.includes('KEY') ? '<redacted>' : envMap[name];
      errors.push(`env ${name} = ${shown}, expected ${expected}`);
    }
  }
  return errors;
}

/** Bundle content rules. `buf` is the .hbc Buffer. */
export function scanBundle(buf, profile, extraMustContain = []) {
  const errors = [];
  for (const s of [...profile.bundleMustContain, ...extraMustContain]) {
    if (!buf.includes(Buffer.from(s, 'utf8'))) errors.push(`bundle is missing required string "${s}"`);
  }
  for (const s of profile.bundleMustNotContain) {
    if (buf.includes(Buffer.from(s, 'utf8'))) errors.push(`bundle contains forbidden string "${s}"`);
  }
  return errors;
}

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files.push(...walk(p));
    else files.push(p);
  }
  return files;
}

/**
 * Deterministic checksum of an export directory: sha256 over the sorted list
 * of "<relative posix path>\0<sha256 of file>\n". Any added, removed,
 * renamed or modified file changes it.
 */
export function dirChecksum(dir) {
  const entries = walk(dir)
    .map((f) => {
      const rel = relative(dir, f).split(sep).join('/');
      const h = createHash('sha256').update(readFileSync(f)).digest('hex');
      return `${rel}\0${h}\n`;
    })
    .sort();
  return createHash('sha256').update(entries.join('')).digest('hex');
}

/** True when `git status --porcelain` output means a clean tree. */
export function isCleanGitStatus(porcelain) {
  return String(porcelain).trim() === '';
}

/** Local env files Expo CLI would load (only .env.example is allowed). */
export function forbiddenEnvFiles(fileNames) {
  return fileNames.filter((n) => /^\.env(\..+)?$/.test(n) && n !== '.env.example');
}

/**
 * The update group devices of `runtime` are served right now, from
 * `eas update:list --branch <b> --platform ios --runtime-version <rt> --json`
 * (`currentPage`, newest first). null = devices run the embedded bundle
 * (no update for the runtime, or the newest one is a roll-back-to-embedded).
 *
 * Do NOT use `eas channel:view` for this: it returns only the branch's newest
 * group across ALL runtimes, so another build's update (e.g. the Build 40 gate)
 * hides the group that is live for this runtime (bug found 2026-12-07: S8 was
 * live but the guard reported "no update" and printed a rollback that would
 * have dropped S8).
 */
export function currentGroupForRuntime(updates, runtime) {
  const newest = (updates ?? []).find((u) => u.runtimeVersion === runtime);
  if (!newest || newest.isRollBackToEmbedded) return null;
  return newest.group;
}

/**
 * Rollback = restore what is live BEFORE this publish: republish that group,
 * or roll back to the embedded bundle when no update was live.
 */
export function rollbackCommand(profile, runtime, currentGroup = null) {
  if (currentGroup) {
    return `npx eas update:republish --group ${currentGroup} --platform ios --message "Rollback to ${currentGroup.slice(0, 8)} (runtime ${runtime.slice(0, 8)})" --non-interactive`;
  }
  return `npx eas update:roll-back-to-embedded --branch ${profile.branch} --platform ios --runtime-version ${runtime} --message "Rollback to embedded (${runtime.slice(0, 8)})"`;
}

export function publishCommand(profile, outDir, message) {
  return `npx eas update --branch ${profile.branch} --environment ${profile.easEnvironment} --platform ios --skip-bundler --input-dir "${outDir}" --message "${message.replace(/"/g, "'")}" --non-interactive --json`;
}
