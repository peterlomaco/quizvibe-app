import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Ett konto, ett spel åt gången (Peter 2026-11-26). checkActiveElsewhere är
 * en HÅRD spärr mot en annan enhet: ingen "Continue here", den andra enhetens
 * spel rörs aldrig. Egna kvarlämnade rader på samma enhet städas tyst, och ett
 * startat Remote 1vs1-rum spärrar inte.
 */
const h = vi.hoisted(() => ({
  memberships: [] as { roomCode: string; playerId: string; isHost: boolean; updatedAt?: string }[],
  ledger: new Set<string>(),
  legacy: null as { keys: string[]; migratedAt: string } | null,
  legacyReads: 0,
  meta: new Map<string, { isRemote1v1?: boolean; gameStarted: boolean; expiresAt?: string }>(),
  left: [] as string[],
  alerts: [] as { title: string; buttons: { text: string }[] }[],
}));

vi.mock('../../../src/utils/mockLobbyPlayers', () => ({
  findOtherActiveMembershipsForUser: async (exclude?: string) =>
    h.memberships.filter((m) => m.roomCode !== exclude?.toUpperCase()),
  leaveOtherActiveMemberships: async (ms: { roomCode: string; playerId: string }[]) => {
    h.left.push(...ms.map((m) => m.roomCode));
  },
}));
vi.mock('../../../src/utils/ownLobbyLedger', () => ({
  getOwnMembershipKeys: async () => h.ledger,
  getLegacyOwnLedger: async () => {
    h.legacyReads++;
    return h.legacy;
  },
}));
vi.mock('../../../src/utils/mockActiveRooms', () => ({
  getRoomMeta: async (code: string) => h.meta.get(code),
}));
vi.mock('../../../src/utils/quizVibeAlert', () => ({
  quizVibeAlert: (title: string, _msg: string, buttons: { text: string; onPress?: () => void }[]) => {
    h.alerts.push({ title, buttons });
    buttons[0]?.onPress?.();
  },
}));

const { checkActiveElsewhere } = await import('../../../src/utils/activeLobbyGuard');

beforeEach(() => {
  h.memberships = [];
  h.ledger = new Set();
  h.legacy = null;
  h.legacyReads = 0;
  h.meta = new Map();
  h.left = [];
  h.alerts = [];
  vi.useRealTimers();
});

describe('checkActiveElsewhere — ett spel per konto', () => {
  it('inget aktivt deltagande → fritt fram', async () => {
    expect(await checkActiveElsewhere()).toBe(false);
    expect(h.alerts).toEqual([]);
  });

  it('lobby/spel på en ANNAN enhet → hård spärr, bara OK, den andra enheten rörs inte', async () => {
    h.memberships = [{ roomCode: 'AB23XY', playerId: '1', isHost: true }];
    h.meta.set('AB23XY', { gameStarted: true });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0].buttons.map((b) => b.text)).toEqual(['OK']);
    expect(h.left).toEqual([]);
  });

  it('spärren gäller redan i lobby-fasen (spelet ej startat)', async () => {
    h.memberships = [{ roomCode: 'AB23XY', playerId: 'joiner-1', isHost: false }];
    h.meta.set('AB23XY', { gameStarted: false });
    expect(await checkActiveElsewhere()).toBe(true);
  });

  it('egna kvarlämnade rader på samma enhet städas tyst utan popup', async () => {
    h.memberships = [{ roomCode: 'OLD123', playerId: '1', isHost: true }];
    h.ledger.add('OLD123:1');
    expect(await checkActiveElsewhere()).toBe(false);
    expect(h.left).toEqual(['OLD123']);
    expect(h.alerts).toEqual([]);
  });

  it('ett startat Remote 1vs1-rum spärrar inte (asynkron duell)', async () => {
    h.memberships = [{ roomCode: 'RM11AA', playerId: '1', isHost: true }];
    h.meta.set('RM11AA', { isRemote1v1: true, gameStarted: true });
    expect(await checkActiveElsewhere()).toBe(false);
  });

  it('en Remote 1vs1-LOBBY som inte startat spärrar', async () => {
    h.memberships = [{ roomCode: 'RM11AA', playerId: '1', isHost: true }];
    h.meta.set('RM11AA', { isRemote1v1: true, gameStarted: false });
    expect(await checkActiveElsewhere()).toBe(true);
  });

  it('rummet man själv är på väg in i undantas', async () => {
    h.memberships = [{ roomCode: 'AB23XY', playerId: 'joiner-1', isHost: false }];
    expect(await checkActiveElsewhere('ab23xy')).toBe(false);
  });
});

/**
 * Phase D (Peter 2026-12-01): Build 40 → 1.0.1-uppgradering. Den bevarade
 * Build 40-ledgern får bara göra en HOST-rad "egen", och bara när rummet och
 * raden är oförändrade sedan uppgraderingen. Allt annat behåller spärren.
 */
describe('checkActiveElsewhere — bevarad Build 40-ledger', () => {
  const MIGRATED = '2026-12-02T10:00:00.000Z';
  const NOW = new Date('2026-12-02T12:00:00.000Z');
  const BEFORE = '2026-12-02T09:00:00.000Z';
  const AFTER = '2026-12-02T11:00:00.000Z';
  // Rum skapat 09:00 → expires_at 09:00 + 24 h.
  const EXPIRES_CREATED_BEFORE = '2026-12-03T09:00:00.000Z';
  const EXPIRES_CREATED_AFTER = '2026-12-03T11:00:00.000Z';

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it('egen kvarlämnad HOST-rad från Build 40 → tyst städning, ingen popup', async () => {
    h.memberships = [{ roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: BEFORE }];
    h.legacy = { keys: ['OL12DA:1'], migratedAt: MIGRATED };
    h.meta.set('OL12DA', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(false);
    expect(h.left).toEqual(['OL12DA']);
    expect(h.alerts).toEqual([]);
  });

  it('REGRESSION: non-host-rad som en annan enhet (samma konto) tagit över före uppgraderingen → spärren kvar, raden rörs inte', async () => {
    // Telefon A skapade raden på Build 40 (nyckeln finns i A:s bevarade ledger)
    // och force-quittade. Telefon B, samma konto, joinade samma lobby via kod
    // och återanvände raden (samma player_id) — allt FÖRE A:s uppgradering, så
    // rum och rad ser exakt likadana ut som en övergiven rad.
    h.memberships = [{ roomCode: 'TK34OV', playerId: 'joiner-1700000000000-abc123', isHost: false, updatedAt: BEFORE }];
    h.legacy = { keys: ['TK34OV:joiner-1700000000000-abc123'], migratedAt: MIGRATED };
    h.meta.set('TK34OV', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0].title).toBe('Already in a game');
    expect(h.left).toEqual([]); // B:s spel rörs aldrig
  });

  it('blandat: legacy-host-rad städas, legacy-non-host-rad ger fortfarande popup', async () => {
    h.memberships = [
      { roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: BEFORE },
      { roomCode: 'TK34OV', playerId: 'joiner-9', isHost: false, updatedAt: BEFORE },
    ];
    h.legacy = { keys: ['OL12DA:1', 'TK34OV:joiner-9'], migratedAt: MIGRATED };
    h.meta.set('OL12DA', { gameStarted: false, expiresAt: EXPIRES_CREATED_BEFORE });
    h.meta.set('TK34OV', { gameStarted: false, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual(['OL12DA']);
    expect(h.alerts).toHaveLength(1);
  });

  it('host-rad i ett rum skapat EFTER uppgraderingen → främmande', async () => {
    h.memberships = [{ roomCode: 'NW56RM', playerId: '1', isHost: true, updatedAt: BEFORE }];
    h.legacy = { keys: ['NW56RM:1'], migratedAt: MIGRATED };
    h.meta.set('NW56RM', { gameStarted: false, expiresAt: EXPIRES_CREATED_AFTER });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual([]);
  });

  it('host-rad som skrivits EFTER uppgraderingen → främmande', async () => {
    h.memberships = [{ roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: AFTER }];
    h.legacy = { keys: ['OL12DA:1'], migratedAt: MIGRATED };
    h.meta.set('OL12DA', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual([]);
  });

  it('overifierbar rad (saknar updated_at eller rummets expires_at) → främmande', async () => {
    h.legacy = { keys: ['OL12DA:1'], migratedAt: MIGRATED };
    h.memberships = [{ roomCode: 'OL12DA', playerId: '1', isHost: true }];
    h.meta.set('OL12DA', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    h.alerts = [];
    h.memberships = [{ roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: BEFORE }];
    h.meta.set('OL12DA', { gameStarted: true });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual([]);
  });

  it('utan bevarad post (nyinstallation, redan körd Build 42, utgången post) → som idag', async () => {
    h.memberships = [{ roomCode: 'OL12DA', playerId: '1', isHost: true, updatedAt: BEFORE }];
    h.meta.set('OL12DA', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual([]);
  });

  it('nyckel saknas i posten (annan rumkod / annat konto) → främmande', async () => {
    h.memberships = [{ roomCode: 'BB22CC', playerId: '1', isHost: true, updatedAt: BEFORE }];
    h.legacy = { keys: ['OL12DA:1'], migratedAt: MIGRATED };
    h.meta.set('BB22CC', { gameStarted: true, expiresAt: EXPIRES_CREATED_BEFORE });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.left).toEqual([]);
  });

  it('läser inte legacy-posten när ingen host-rad saknas i ledgern', async () => {
    h.memberships = [{ roomCode: 'AB23XY', playerId: 'joiner-1', isHost: false, updatedAt: BEFORE }];
    h.meta.set('AB23XY', { gameStarted: false });
    expect(await checkActiveElsewhere()).toBe(true);
    expect(h.legacyReads).toBe(0);
  });

  it('vanliga ledgern påverkas inte: egen rad i ledgern städas som förut', async () => {
    h.memberships = [{ roomCode: 'OLD123', playerId: '1', isHost: true }];
    h.ledger.add('OLD123:1');
    expect(await checkActiveElsewhere()).toBe(false);
    expect(h.left).toEqual(['OLD123']);
    expect(h.legacyReads).toBe(0);
  });
});
