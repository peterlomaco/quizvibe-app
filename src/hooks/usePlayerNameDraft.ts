import { useCallback, useState } from 'react';
import {
  appendPlayerNameDigit,
  appendPlayerNameLetter,
  backspacePlayerNameDigits,
  backspacePlayerNameLetters,
  getPlayerNameLetters,
} from '../utils/playerName';

export type PlayerNameKbMode = 'letter' | 'digit';

/**
 * Lokalt utkast för ett PlayerName (Focused Input View, 2026-11-30).
 *
 * Samlar tangentbords-logiken som i dag är kopierad i sex formulär:
 * vilket fält (bokstäver/siffror) som skrivs i, tangenttryck, backsteg och
 * 123/ABC-växeln. Alla format-regler går genom de befintliga helpers i
 * playerName.ts, så utkastet följer exakt samma regler som formulären.
 *
 * Utkastet är skilt från formulärets värde: inget skrivs tillbaka förrän
 * anroparen bekräftar. Hooken seedas EN gång per mount — montera vyn med en
 * ny `key` varje gång den öppnas så att inget gammalt utkast eller
 * tangentbordsläge följer med.
 */
export function usePlayerNameDraft(initial: string) {
  const [draft, setDraft] = useState(initial);
  const [mode, setMode] = useState<PlayerNameKbMode>('letter');

  const hasLetters = getPlayerNameLetters(draft).length > 0;

  const pressKey = useCallback(
    (char: string) => {
      setDraft((prev) =>
        mode === 'letter' ? appendPlayerNameLetter(prev, char) : appendPlayerNameDigit(prev, char),
      );
    },
    [mode],
  );

  // Backsteg per aktivt fält, så bokstäverna aldrig muteras när siffror finns.
  // Töms bokstäverna helt försvinner även siffrorna (backspacePlayerNameLetters)
  // — då går vi tillbaka till bokstavsläget.
  const backspace = useCallback(() => {
    setDraft((prev) => {
      const next = mode === 'letter' ? backspacePlayerNameLetters(prev) : backspacePlayerNameDigits(prev);
      return next;
    });
  }, [mode]);

  // Siffror kräver minst en bokstav (samma regel som formulären).
  const selectMode = useCallback(
    (next: PlayerNameKbMode) => {
      if (next === 'digit' && !hasLetters) return;
      setMode(next);
    },
    [hasLetters],
  );

  const toggleMode = useCallback(() => {
    selectMode(mode === 'letter' ? 'digit' : 'letter');
  }, [mode, selectMode]);

  return {
    draft,
    mode,
    hasLetters,
    pressKey,
    backspace,
    selectMode,
    toggleMode,
  };
}
