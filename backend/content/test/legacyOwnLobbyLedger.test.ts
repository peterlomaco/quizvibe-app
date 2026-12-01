import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase D (Peter 2026-12-01): när får en bevarad Build 40-ledgerpost göra en
 * aktiv rad "egen"? Bara host-rader, inom 24 h, rum + rad oförändrade sedan
 * uppgraderingen. Allt annat (inkl. trasig/utgången post) behåller spärren.
 */

const mem = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('../../../src/utils/storageScope', () => ({
  envKey: (s: string) => `env/test/${s}`,
  scopedStorage: {
    getItem: async (k: string) => mem.store.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.store.set(k, v),
    removeItem: async (k: string) => void mem.store.delete(k),
  },
}));

const { isTrustedLegacyHostRow, isLegacyRecordExpired, LEGACY_TRUST_WINDOW_MS } = await import(
  '../../../src/utils/legacyOwnLobbyLedger'
);
const { getLegacyOwnLedger, clearOwnMemberships, recordOwnMembership, getOwnMembershipKeys } = await import(
  '../../../src/utils/ownLobbyLedger'
);

const MIGRATED = '2026-12-02T10:00:00.000Z';
const MIG_MS = Date.parse(MIGRATED);
const NOW = MIG_MS + 2 * 3600 * 1000;
const rec = { keys: ['OL12DA:1', 'TK34OV:joiner-9'], migratedAt: MIGRATED };
const host = { roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: '2026-12-02T09:00:00.000Z' };
const EXPIRES_BEFORE = '2026-12-03T09:00:00.000Z'; // skapat 09:00
const LEGACY_KEY = 'env/test/legacyOwnLobbyLedger';

describe('isTrustedLegacyHostRow', () => {
  it('host-rad som uppfyller alla villkor → egen', () => {
    expect(isTrustedLegacyHostRow(host, rec, EXPIRES_BEFORE, NOW)).toBe(true);
  });

  it('rumkoden jämförs skiftlägesokänsligt', () => {
    expect(isTrustedLegacyHostRow({ ...host, roomCode: 'ol12da' }, rec, EXPIRES_BEFORE, NOW)).toBe(true);
  });

  it('non-host-rad → aldrig egen, även när allt annat stämmer', () => {
    expect(
      isTrustedLegacyHostRow({ ...host, roomCode: 'TK34OV', playerId: 'joiner-9', isHost: false }, rec, EXPIRES_BEFORE, NOW),
    ).toBe(false);
  });

  it('ingen post / nyckel saknas → inte egen', () => {
    expect(isTrustedLegacyHostRow(host, null, EXPIRES_BEFORE, NOW)).toBe(false);
    expect(isTrustedLegacyHostRow({ ...host, playerId: '2' }, rec, EXPIRES_BEFORE, NOW)).toBe(false);
  });

  it('utgångstid: precis innan 24 h → egen, vid 24 h → inte egen', () => {
    expect(isTrustedLegacyHostRow(host, rec, EXPIRES_BEFORE, MIG_MS + LEGACY_TRUST_WINDOW_MS - 1)).toBe(true);
    expect(isTrustedLegacyHostRow(host, rec, EXPIRES_BEFORE, MIG_MS + LEGACY_TRUST_WINDOW_MS)).toBe(false);
    expect(isLegacyRecordExpired(rec, MIG_MS + LEGACY_TRUST_WINDOW_MS)).toBe(true);
  });

  it('klockan bakåt (nu före migratedAt) → overifierbart → inte egen', () => {
    expect(isTrustedLegacyHostRow(host, rec, EXPIRES_BEFORE, MIG_MS - 1000)).toBe(false);
  });

  it('rum skapat efter migreringen, eller okänd expires_at → inte egen', () => {
    expect(isTrustedLegacyHostRow(host, rec, '2026-12-03T10:00:01.000Z', NOW)).toBe(false);
    expect(isTrustedLegacyHostRow(host, rec, undefined, NOW)).toBe(false);
    expect(isTrustedLegacyHostRow(host, rec, 'garbage', NOW)).toBe(false);
  });

  it('rad skriven efter migreringen, eller okänd updated_at → inte egen', () => {
    expect(isTrustedLegacyHostRow({ ...host, updatedAt: '2026-12-02T10:00:01.000Z' }, rec, EXPIRES_BEFORE, NOW)).toBe(false);
    expect(isTrustedLegacyHostRow({ ...host, updatedAt: undefined }, rec, EXPIRES_BEFORE, NOW)).toBe(false);
  });

  it('trasig migratedAt → inte egen', () => {
    expect(isTrustedLegacyHostRow(host, { ...rec, migratedAt: 'nope' }, EXPIRES_BEFORE, NOW)).toBe(false);
  });
});

describe('getLegacyOwnLedger / clearOwnMemberships', () => {
  beforeEach(() => mem.store.clear());

  it('giltig post läses', async () => {
    mem.store.set(LEGACY_KEY, JSON.stringify(rec));
    expect(await getLegacyOwnLedger(NOW)).toEqual(rec);
  });

  it('utgången post raderas och ger null', async () => {
    mem.store.set(LEGACY_KEY, JSON.stringify(rec));
    expect(await getLegacyOwnLedger(MIG_MS + LEGACY_TRUST_WINDOW_MS)).toBeNull();
    expect(mem.store.has(LEGACY_KEY)).toBe(false);
  });

  it('trasig post raderas och ger null', async () => {
    mem.store.set(LEGACY_KEY, '{broken');
    expect(await getLegacyOwnLedger(NOW)).toBeNull();
    expect(mem.store.has(LEGACY_KEY)).toBe(false);
  });

  it('saknad post → null', async () => {
    expect(await getLegacyOwnLedger(NOW)).toBeNull();
  });

  it('logout (clearOwnMemberships) rensar både vanliga ledgern och Build 40-posten', async () => {
    await recordOwnMembership('AB23XY', '1');
    mem.store.set(LEGACY_KEY, JSON.stringify(rec));
    await clearOwnMemberships();
    expect((await getOwnMembershipKeys()).size).toBe(0);
    expect(mem.store.has(LEGACY_KEY)).toBe(false);
  });
});
