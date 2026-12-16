// P5 (YouTube compliance, 2026-12-10): channelTitle is YouTube API data and must
// not be stored in the catalogue, the exported client data or the bot PR body.
// Curation scripts may still read it live from the API (temporary use).
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { loadCatalog } from '../registry';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

function yamlFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...yamlFiles(p));
    else if (e.name.endsWith('.yaml')) out.push(p);
  }
  return out;
}

describe('P5: channelTitle is not stored', () => {
  it('no catalogue YAML (including deferred/) contains channelTitle', () => {
    const offenders = yamlFiles(path.join(ROOT, 'backend', 'content', 'catalog')).filter((f) =>
      /\bchannelTitle\s*:/.test(fs.readFileSync(f, 'utf-8')),
    );
    expect(offenders).toEqual([]);
  });

  it('the catalogue still loads and validates', () => {
    const { files } = loadCatalog();
    expect(files.size).toBeGreaterThan(0);
  });

  it('the exported client data contains no channelTitle', () => {
    expect(read('src/utils/musicQuestions.ts')).not.toMatch(/channelTitle/);
    expect(read('src/utils/mediaSource.ts')).not.toMatch(/channelTitle/);
  });

  it('the music export does not emit channelTitle', () => {
    expect(read('backend/scripts/export-music-questions.ts')).not.toMatch(/channelTitle/);
  });

  it('apply-batch-picks never writes channelTitle into YAML', () => {
    expect(read('backend/scripts/apply-batch-picks.ts')).not.toMatch(/channelTitle:\s*"\$\{/);
  });

  it('the bot PR body has no Channel column', () => {
    const src = read('backend/scripts/clip-fix-pr-body.ts');
    expect(src).not.toMatch(/\| Channel \|/);
    expect(src).not.toMatch(/esc\(\s*r\.channelTitle/);
  });
});
