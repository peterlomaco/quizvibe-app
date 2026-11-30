import { useState } from 'react';
import {
  isBlockedLetterPair,
  isLetterCellIndex,
  parseRoomCode,
  ROOM_CODE_DIGITS,
  ROOM_CODE_LEADING_LETTERS,
  ROOM_CODE_LENGTH,
} from '../utils/roomCode';

/**
 * Lokalt utkast för en rumskod (Focused Input View, 2026-11-30).
 *
 * Samma regler som JoinModal:s cell-inmatning hade: tecknen fylls i ordning
 * (bokstav, bokstav, siffra, siffra, bokstav, bokstav), bokstavsceller tar
 * bara A–Z och sifferceller bara 0–9, och ett blockerat bokstavspar
 * (isBlockedLetterPair) avvisas när paret blir komplett. Backsteg tar bort
 * sista tecknet. Utkastet skrivs aldrig till formuläret förrän anroparen
 * bekräftar. Montera med ny `key` per öppning så det seedas färskt.
 */
export function useRoomCodeDraft(initial: string) {
  const [draft, setDraft] = useState(initial.slice(0, ROOM_CODE_LENGTH));

  // Cellen som skrivs i nu (sista cellen när koden är komplett).
  const activeIndex = Math.min(draft.length, ROOM_CODE_LENGTH - 1);
  const mode: 'letter' | 'digit' = isLetterCellIndex(activeIndex) ? 'letter' : 'digit';
  const complete = draft.length === ROOM_CODE_LENGTH;

  /** Returnerar 'blocked' om tecknet skulle ge ett blockerat bokstavspar. */
  const pressKey = (char: string): 'ok' | 'blocked' | 'ignored' => {
    if (draft.length >= ROOM_CODE_LENGTH) return 'ignored';
    const index = draft.length;
    const allowed = isLetterCellIndex(index) ? /[^A-Z]/g : /[^0-9]/g;
    const clean = char.toUpperCase().replace(allowed, '').slice(0, 1);
    if (!clean) return 'ignored';
    const next = draft + clean;
    if (next.length === ROOM_CODE_LEADING_LETTERS && isBlockedLetterPair(next)) return 'blocked';
    if (
      next.length === ROOM_CODE_LENGTH &&
      isBlockedLetterPair(next.slice(ROOM_CODE_LEADING_LETTERS + ROOM_CODE_DIGITS))
    ) {
      return 'blocked';
    }
    setDraft(next);
    return 'ok';
  };

  const backspace = () => setDraft((prev) => prev.slice(0, -1));

  /** Inklistrad text: ersätter hela utkastet om den innehåller en giltig kod. */
  const paste = (text: string): boolean => {
    const parsed = parseRoomCode(text);
    if (!parsed) return false;
    setDraft(parsed);
    return true;
  };

  return { draft, activeIndex, mode, complete, pressKey, backspace, paste };
}
