// Build 40 → 1.0.1 upgrade: when may a preserved Build 40 ledger entry count
// as "this phone's own leftover row"? (Phase D, Peter 2026-12-01.)
//
// The storage transition keeps Build 40's own-lobby ledger as a separate,
// time-limited record (storageTransition.ts, LEGACY_LEDGER_STORE). This module
// decides — purely, no storage or network — whether ONE active membership of
// the signed-in account may be treated as own and silently reclaimed.
//
// Every condition must hold; anything missing, malformed, expired or
// unverifiable → false, and the membership keeps the existing protection
// ("Already in a game"). The rule never makes a row LESS protected than it is
// without the legacy record.
//
//   0. HOST rows only. A non-host row can be taken over by another device of
//      the same account (a code-only join reuses an existing non-host row with
//      the same player name), and nothing in the row tells the two apart, so
//      ownership of a non-host row cannot be established. Known limitation:
//      such rows still show "Already in a game"; log out and back in clears
//      them. A host row is only ever written by the device that created it.
//   1. Its key is in the preserved Build 40 ledger.
//   2. Within LEGACY_TRUST_WINDOW_MS of the migration (rooms live 24 h, so
//      afterwards every room the ledger can name has expired) and not before
//      it (a device clock moved backwards → unverifiable).
//   3. The room existed before the migration. rooms.expires_at is set once by
//      the creating device (registerActiveRoom: its clock + 24 h) and never
//      extended, so for a Build 40 host row this compares two readings of
//      the same phone's clock.
//   4. Nothing wrote the row after the migration (lobby_players.updated_at,
//      bumped by the touch_updated_at trigger on every write).
//
// Account isolation comes from the caller: the guard only ever sees rows with
// user_id = auth.uid(), and logout clears the record.

import type { LegacyLedgerRecord } from './storageTransition';

export const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const LEGACY_TRUST_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface LegacyCandidate {
  roomCode: string;
  playerId: string;
  isHost: boolean;
  /** lobby_players.updated_at (ISO). */
  updatedAt?: string;
}

/** True when the record has passed its trust window (or can't be dated). */
export function isLegacyRecordExpired(record: LegacyLedgerRecord, nowMs: number): boolean {
  const migratedMs = Date.parse(record.migratedAt);
  if (Number.isNaN(migratedMs)) return true;
  return nowMs >= migratedMs + LEGACY_TRUST_WINDOW_MS;
}

export function isTrustedLegacyHostRow(
  m: LegacyCandidate,
  record: LegacyLedgerRecord | null,
  roomExpiresAt: string | undefined,
  nowMs: number,
): boolean {
  if (!record || !m.isHost) return false;
  if (!record.keys.includes(`${m.roomCode.toUpperCase()}:${m.playerId}`)) return false;

  const migratedMs = Date.parse(record.migratedAt);
  if (Number.isNaN(migratedMs)) return false;
  if (nowMs < migratedMs || isLegacyRecordExpired(record, nowMs)) return false;

  const expiresMs = roomExpiresAt ? Date.parse(roomExpiresAt) : NaN;
  if (Number.isNaN(expiresMs) || expiresMs - ROOM_LIFETIME_MS > migratedMs) return false;

  const updatedMs = m.updatedAt ? Date.parse(m.updatedAt) : NaN;
  if (Number.isNaN(updatedMs) || updatedMs > migratedMs) return false;

  return true;
}
