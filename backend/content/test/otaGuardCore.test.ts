// OTA release guard core (scripts/lib/otaGuardCore.mjs). Locks the checks that
// stop a production OTA from shipping the wrong environment (Metro-cache
// finding 2026-12-02).
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PROFILES,
  SUPABASE,
  checkEnv,
  dirChecksum,
  forbiddenEnvFiles,
  isCleanGitStatus,
  parseEasEnvList,
  publishCommand,
  rollbackCommand,
  scanBundle,
} from '../../../scripts/lib/otaGuardCore.mjs';

const prod = PROFILES.production;
const preview = PROFILES.preview;
const goodProdEnv = {
  EXPO_PUBLIC_SUPABASE_URL: SUPABASE.prod,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
  EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_x',
  EXPO_PUBLIC_YT_OWN_WRAPPER: '1',
};

describe('parseEasEnvList', () => {
  it('parses Name/Value blocks', () => {
    const text = [
      'Name          EXPO_PUBLIC_SUPABASE_URL',
      'Value         https://pyndqehlebtxochwpwex.supabase.co',
      'Scope         project',
      '———',
      'Name          EXPO_PUBLIC_YT_OWN_WRAPPER',
      'Value         1',
    ].join('\n');
    expect(parseEasEnvList(text)).toEqual({
      EXPO_PUBLIC_SUPABASE_URL: SUPABASE.prod,
      EXPO_PUBLIC_YT_OWN_WRAPPER: '1',
    });
  });
});

describe('checkEnv', () => {
  it('passes a correct production environment', () => {
    expect(checkEnv(goodProdEnv, prod)).toEqual([]);
  });
  it('fails when production points at STAGING', () => {
    const errs = checkEnv({ ...goodProdEnv, EXPO_PUBLIC_SUPABASE_URL: SUPABASE.staging }, prod);
    expect(errs.join()).toMatch(/EXPO_PUBLIC_SUPABASE_URL/);
  });
  it('fails on a missing key and never prints key values', () => {
    const errs = checkEnv({ ...goodProdEnv, EXPO_PUBLIC_REVENUECAT_IOS_KEY: '' }, prod);
    expect(errs).toHaveLength(1);
    expect(errs[0]).not.toMatch(/appl_/);
  });
  it('fails when the own YouTube wrapper is off', () => {
    expect(checkEnv({ ...goodProdEnv, EXPO_PUBLIC_YT_OWN_WRAPPER: '0' }, prod)).toHaveLength(1);
  });
});

describe('scanBundle', () => {
  const prodBundle = Buffer.from(
    `xx pyndqehlebtxochwpwex.supabase.co yy tottbiuikbdarsjlpxwn www.youtube-nocookie.com zz`,
  );
  it('accepts a correct production bundle (bare STAGING ref literal is allowed)', () => {
    expect(scanBundle(prodBundle, prod, ['youtube-nocookie.com'])).toEqual([]);
  });
  it('rejects a production bundle with the STAGING Supabase host (Metro cache case)', () => {
    const b = Buffer.from('tottbiuikbdarsjlpxwn.supabase.co youtube-nocookie.com');
    const errs = scanBundle(b, prod);
    expect(errs.some((e) => e.includes('missing required') && e.includes('pyndq'))).toBe(true);
    expect(errs.some((e) => e.includes('forbidden') && e.includes('tottb'))).toBe(true);
  });
  it('rejects STAGING-only debug UI in production', () => {
    const b = Buffer.from('pyndqehlebtxochwpwex.supabase.co YT privacy ✓ nocookie');
    expect(scanBundle(b, prod).join()).toMatch(/YT privacy/);
  });
  it('enforces extra required strings (e.g. S8 host)', () => {
    const b = Buffer.from('pyndqehlebtxochwpwex.supabase.co');
    expect(scanBundle(b, prod, ['youtube-nocookie.com']).join()).toMatch(/youtube-nocookie/);
  });
  it('preview profile: STAGING host required, PROD host forbidden (bare PROD ref allowed)', () => {
    expect(scanBundle(Buffer.from('tottbiuikbdarsjlpxwn.supabase.co pyndqehlebtxochwpwex'), preview)).toEqual([]);
    expect(scanBundle(Buffer.from('tottbiuikbdarsjlpxwn.supabase.co pyndqehlebtxochwpwex.supabase.co'), preview)).toHaveLength(1);
  });
});

describe('dirChecksum', () => {
  let dir = '';
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  it('is deterministic and changes on any modification, addition or rename', () => {
    dir = mkdtempSync(join(tmpdir(), 'otaguard-'));
    mkdirSync(join(dir, 'a'));
    writeFileSync(join(dir, 'a', 'x.hbc'), 'one');
    writeFileSync(join(dir, 'metadata.json'), '{}');
    const c1 = dirChecksum(dir);
    expect(dirChecksum(dir)).toBe(c1);
    writeFileSync(join(dir, 'a', 'x.hbc'), 'two');
    const c2 = dirChecksum(dir);
    expect(c2).not.toBe(c1);
    writeFileSync(join(dir, 'extra.txt'), '');
    expect(dirChecksum(dir)).not.toBe(c2);
  });
});

describe('misc guards', () => {
  it('clean git status', () => {
    expect(isCleanGitStatus('')).toBe(true);
    expect(isCleanGitStatus(' M app/quiz.tsx\n')).toBe(false);
  });
  it('local env files', () => {
    expect(forbiddenEnvFiles(['.env.example', 'app.json'])).toEqual([]);
    expect(forbiddenEnvFiles(['.env', '.env.local', '.env.example'])).toEqual(['.env', '.env.local']);
  });
  it('commands target the right branch and use --skip-bundler', () => {
    expect(rollbackCommand(prod, 'ed3a9cbe8c54')).toContain('--branch production');
    const p = publishCommand(prod, 'dist-ota', 'msg "x"');
    expect(p).toContain('--skip-bundler --input-dir "dist-ota"');
    expect(p).toContain('--environment production');
    expect(p).not.toContain('"x"');
  });
});
