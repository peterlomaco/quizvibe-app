// P7 (YouTube compliance, 2026-12-10): curation decisions need a video's title
// and channel name, but those are YouTube API data and must not be stored.
// deriveCurationSignals() turns them into small booleans/categories at the
// moment they are read from the API; only these signals are written to local
// curation files and the CI report. Titles/channels stay in memory (and on the
// local terminal) during manual curation only.

// Non-studio signals (R1 policy: no live/cover/remix etc.).
export const NON_STUDIO =
  /\b(live|en vivo|en directo|in concert|concert|tour|acoustic|unplugged|covers?|covered|remix|rmx|reaction|karaoke|instrumental|backing track|sped\s?up|slowed|nightcore|8d|mashup|parody|tribute|demo|rehearsal|bbc|jools holland|top of the pops|glastonbury|sessions?)\b/i;

// Studio-safe title signals.
export const STUDIO_TITLE =
  /\b(official\s+(music\s+)?video|official\s+mv|official\s+audio|lyric(s)?\s+video|\(audio\)|visualizer)\b/i;

// Federation channels embed-block despite embeddable=true (FIFA trap, 2026-05-29).
export const FEDERATION = /\b(fifa|uefa|olympics?|ioc|nba|nfl|nhl|mlb|premier league)\b/i;

// Bot-PR flags (unchanged from clip-fix-pr-body.ts).
export const OFFICIAL_CHANNEL = /vevo|- topic$|official|records|recordings|music group|entertainment$/i;
export const YEAR_IN_TITLE = /\b(19[0-9]{2}|20[0-9]{2})\b/;

export type ChannelKind = 'Topic' | 'VEVO' | 'official' | 'other';

export interface CurationSignals {
  channelKind: ChannelKind;
  /** Title looks like an official studio upload. */
  studioTitle: boolean;
  /** Title signals live/cover/remix etc. */
  nonStudio: boolean;
  /** Channel or title from a sports federation (embed-block risk). */
  federation: boolean;
  /** Channel not recognisably official (re-uploads get region claim blocks). */
  unofficialChannel: boolean;
  /** Title contains a 4-digit year (spoils "Which year?"). */
  yearInTitle: boolean;
}

export function channelKindOf(channelTitle: string): ChannelKind {
  const c = (channelTitle || '').toLowerCase();
  if (/\s-\s*topic$/.test(c) || /\btopic$/.test(c)) return 'Topic';
  if (/vevo$/.test(c)) return 'VEVO';
  if (/\bofficial\b/.test(c)) return 'official';
  return 'other';
}

export function deriveCurationSignals(title: string, channelTitle: string): CurationSignals {
  const t = title || '';
  const ch = channelTitle || '';
  return {
    channelKind: channelKindOf(ch),
    studioTitle: STUDIO_TITLE.test(t),
    nonStudio: NON_STUDIO.test(t),
    federation: FEDERATION.test(ch) || FEDERATION.test(t),
    unofficialChannel: !OFFICIAL_CHANNEL.test(ch),
    yearInTitle: YEAR_IN_TITLE.test(t),
  };
}

/**
 * P7: the form of a curation pick that may be written to disk — no title or
 * channel name (also not for alternates), plus the derived signals.
 */
export function toStoredPick<
  T extends {
    topTitle: string;
    channelTitle: string;
    alternates?: { videoId: string; score: number; title?: string }[];
  },
>(pick: T) {
  const { topTitle, channelTitle, alternates, ...rest } = pick;
  return {
    ...rest,
    ...(alternates ? { alternates: alternates.map(({ videoId, score }) => ({ videoId, score })) } : {}),
    signals: deriveCurationSignals(topTitle, channelTitle),
  };
}
