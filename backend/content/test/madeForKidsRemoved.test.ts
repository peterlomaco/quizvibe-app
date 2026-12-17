// Made for Kids / dead clips removed 2026-12-17 (checked live against the YouTube
// Data API). They must not return through the catalogue or the generated data,
// which is the single source for every game mode, theme packages and fallbacks.
// Only the ids are listed; a YouTube status is never stored in the catalogue.
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from '../registry';
import { MUSIC_QUESTIONS } from '../../../src/utils/musicQuestions';

const ROOT = path.resolve(__dirname, '..', '..', '..');

const REMOVED = [
  'nSgngZ9CpTM', '-R4rbXlrOdI', 'mIQNpPzCPTg', 'GacgWYqL-Bc', 'OTZxtUxdoSc',
  'CxwTLktovTU', 'wjdqn9r4thg', 'NRc-ze7Wrxw', 'M2DaSWoK_Ig', 'TWTUV4i32m4',
  'lMbcy7NirqA', 'dKEobCuR6Ho', 'ri5_fzndMBg', 'XqZsoesa55w', 'xyjm5VQ11TQ',
  'MapBJJvjhoI', 'ElAFJopotgw',
];

describe('removed Made for Kids and dead clips', () => {
  it('are not in the active catalogue', () => {
    const ids = new Set<string>();
    for (const file of loadCatalog().files.values()) {
      for (const item of file.items) {
        for (const c of (item as { youtubeClips?: { videoId: string }[] }).youtubeClips ?? []) {
          ids.add(c.videoId);
        }
      }
    }
    expect(ids.size).toBeGreaterThan(1000);
    expect(REMOVED.filter((id) => ids.has(id))).toEqual([]);
  });

  it('are not in any source file shipped with the app', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|json)$/.test(e.name)) {
          const s = fs.readFileSync(p, 'utf-8');
          for (const id of REMOVED) if (s.includes(id)) hits.push(`${e.name}: ${id}`);
        }
      }
    };
    walk(path.join(ROOT, 'src'));
    walk(path.join(ROOT, 'app'));
    expect(hits).toEqual([]);
  });

  it('every exported question still has something to play', () => {
    const unplayable = MUSIC_QUESTIONS.filter(
      (q) => !(q.youtubeClips?.length) && !q.spotifyTrackId,
    ).map((q) => q.id);
    expect(unplayable).toEqual([]);
  });
});
