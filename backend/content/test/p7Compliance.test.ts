// P7 (YouTube compliance, 2026-12-10): CI must not store YouTube API metadata
// longer than needed, and the YouTube validation must run independently of the
// Spotify checks.
import * as fs from 'fs';
import * as path from 'path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { buildPrBody, type Entry } from '../../scripts/clip-fix-pr-body';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

type Step = { name?: string; uses?: string; run?: string; with?: Record<string, unknown> };
type Job = {
  needs?: string | string[];
  if?: string;
  'timeout-minutes'?: number;
  permissions?: Record<string, string>;
  steps: Step[];
};
const wf = yaml.load(read('.github/workflows/youtube-validate-nightly.yml')) as {
  jobs: Record<string, Job>;
};
const runs = (job: Job) => job.steps.map((s) => s.run ?? '').join('\n');

describe('P7: nightly workflow', () => {
  it('YouTube and Spotify validation are separate, independent jobs', () => {
    const yt = wf.jobs.validate;
    const sp = wf.jobs.spotify;
    expect(yt).toBeDefined();
    expect(sp).toBeDefined();
    expect(runs(yt)).toMatch(/youtube\/validate\.ts --all/);
    expect(runs(yt)).not.toMatch(/spotify/);
    expect(runs(sp)).toMatch(/spotify-validate/);
    expect(runs(sp)).toMatch(/spotify-identity-audit/);
    expect(runs(sp)).not.toMatch(/youtube/);
    expect(sp.needs).toBeUndefined();
    expect(yt.needs).toBeUndefined();
  });

  it('the Spotify job cannot write to the repository', () => {
    expect(wf.jobs.spotify.permissions?.contents).toBe('read');
    expect(runs(wf.jobs.spotify)).not.toMatch(/git (commit|push)/);
  });

  it('the replacement PR depends only on the YouTube job', () => {
    expect(wf.jobs['autofix-pr'].needs).toBe('validate');
    expect(wf.jobs['autofix-pr'].if).toMatch(/failure\(\)/);
  });

  it('the P6 caption report is produced and kept 7 days', () => {
    expect(runs(wf.jobs.validate)).toMatch(/--caption-report output\/youtube-caption-report\.md/);
    const up = wf.jobs.validate.steps.find((s) => s.with?.name === 'youtube-caption-report');
    expect(up?.with?.['retention-days']).toBe(7);
  });

  it('YouTube artifacts are kept 7 days, every artifact at most 30', () => {
    const uploads = Object.values(wf.jobs).flatMap((j) =>
      j.steps.filter((s) => (s.uses ?? '').startsWith('actions/upload-artifact')),
    );
    expect(uploads.length).toBeGreaterThan(0);
    for (const u of uploads) expect(Number(u.with?.['retention-days'])).toBeLessThanOrEqual(30);
    const autofix = uploads.find((u) => u.with?.name === 'youtube-autofix-report');
    expect(autofix?.with?.['retention-days']).toBe(7);
  });
});

describe('P7: bot PR body carries no YouTube metadata', () => {
  const entries: Entry[] = [
    {
      filename: 'songs-gen-x.yaml',
      itemId: 'some-song',
      displayName: 'Some Song — Some Artist',
      oldVideoId: 'AAAAAAAAAAA',
      status: 'broken',
      reasons: ['video not found'],
      replacement: {
        videoId: 'BBBBBBBBBBB',
        title: 'UniqueVideoTitle 1987 (Official Video)',
        channelTitle: 'UniqueChannelName',
        score: 12,
        blockReasons: [],
      },
      applied: true,
    },
  ];

  it('omits the video title and channel but keeps the link and flags', () => {
    const { body, applied } = buildPrBody(entries);
    expect(applied).toBe(1);
    expect(body).not.toContain('UniqueVideoTitle');
    expect(body).not.toContain('UniqueChannelName');
    expect(body).toContain('https://www.youtube.com/watch?v=BBBBBBBBBBB');
    expect(body).toContain('⚠ year in title');
    expect(body).toContain('⚠ unofficial channel');
    expect(body).toContain('Some Song — Some Artist');
  });

  it('autofix prints title/channel only outside CI', () => {
    const src = read('backend/youtube/autofix.ts');
    const i = src.indexOf('Titel        :');
    expect(i).toBeGreaterThan(0);
    expect(src.slice(Math.max(0, i - 300), i)).toMatch(/if \(!process\.env\.CI\)/);
  });
});

describe('P7: local curation output is purged', () => {
  it('deletes listed files older than the limit, keeps fresh and unlisted ones', async () => {
    const os = await import('os');
    const { purgeStaleCurationOutput, CURATION_FILES } = await import('../../youtube/curationOutput');
    // Runs only inside a fresh temp directory, never on real files.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'qv-p7-'));
    fs.mkdirSync(path.join(root, 'output'));
    fs.mkdirSync(path.join(root, 'scripts'));
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const old = path.join(root, CURATION_FILES[0]);
    const fresh = path.join(root, CURATION_FILES[1]);
    const other = path.join(root, 'output', 'youtube-caption-report.md');
    for (const f of [old, fresh, other]) fs.writeFileSync(f, 'x');
    fs.utimesSync(old, new Date(now - 8 * day), new Date(now - 8 * day));
    fs.utimesSync(other, new Date(now - 60 * day), new Date(now - 60 * day));
    const deleted = purgeStaleCurationOutput(7, now, root);
    expect(deleted).toEqual([CURATION_FILES[0]]);
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    expect(fs.existsSync(other)).toBe(true);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('every curation script that writes these files purges first', () => {
    for (const f of [
      'backend/youtube/autofix.ts',
      'backend/scripts/batch-pick-clips.ts',
      'backend/scripts/topic-pick-clips.ts',
    ]) {
      expect(read(f)).toMatch(/purgeStaleCurationOutput\(\)/);
    }
  });
});

describe('P7: local curation files hold no YouTube titles or channel names', () => {
  const TITLE = 'UniqueVideoTitle 1987 (Official Video)';
  const CHANNEL = 'UniqueChannelName';

  it('the autofix report keeps id, score, reasons and signals only', async () => {
    const { toStoredReport } = await import('../../youtube/autofix');
    const stored = toStoredReport([
      {
        filename: 'songs-gen-x.yaml',
        itemId: 'some-song',
        displayName: 'Some Song — Some Artist',
        oldVideoId: 'AAAAAAAAAAA',
        status: 'broken',
        reasons: ['video not found'],
        replacement: {
          videoId: 'BBBBBBBBBBB',
          title: TITLE,
          channelTitle: CHANNEL,
          score: 12,
          scoreNotes: ['+10 HD'],
          blockReasons: [],
        },
        applied: true,
      },
    ]);
    const json = JSON.stringify(stored);
    expect(json).not.toContain('UniqueVideoTitle');
    expect(json).not.toContain(CHANNEL);
    expect(stored[0].replacement?.videoId).toBe('BBBBBBBBBBB');
    expect(stored[0].replacement?.signals).toMatchObject({ yearInTitle: true, unofficialChannel: true, studioTitle: true });
    // The PR body built from the stored report still shows both flags.
    const { body } = buildPrBody(stored as unknown as Entry[]);
    expect(body).toContain('⚠ year in title');
    expect(body).toContain('⚠ unofficial channel');
    expect(body).toContain('https://www.youtube.com/watch?v=BBBBBBBBBBB');
  });

  it('a stored pick drops title/channel (also for alternates) and keeps signals', async () => {
    const { toStoredPick } = await import('../../youtube/curationSignals');
    const stored = toStoredPick({
      itemId: 'x',
      topVideoId: 'CCCCCCCCCCC',
      topTitle: 'Some Song (Live at Wembley)',
      channelTitle: 'SomeArtistVEVO',
      score: 9,
      alternates: [{ videoId: 'DDDDDDDDDDD', title: 'Alt Title', score: 5 }],
    });
    const json = JSON.stringify(stored);
    expect(json).not.toMatch(/Wembley|SomeArtistVEVO|Alt Title|topTitle|channelTitle/);
    expect(stored.alternates).toEqual([{ videoId: 'DDDDDDDDDDD', score: 5 }]);
    expect(stored.signals).toMatchObject({ channelKind: 'VEVO', nonStudio: true, federation: false });
  });

  it('vet-picks classifies from stored signals', async () => {
    const os = await import('os');
    const { execFileSync } = await import('child_process');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qv-p7-vet-'));
    const file = path.join(dir, 'picks.json');
    const sig = (o: object) => ({
      channelKind: 'other', studioTitle: false, nonStudio: false, federation: false,
      unofficialChannel: true, yearInTitle: false, ...o,
    });
    fs.writeFileSync(file, JSON.stringify([
      { itemId: 'a-topic', topVideoId: 'AAAAAAAAAAA', signals: sig({ channelKind: 'Topic' }) },
      { itemId: 'b-live', topVideoId: 'BBBBBBBBBBB', signals: sig({ channelKind: 'VEVO', nonStudio: true }) },
      { itemId: 'c-fifa', topVideoId: 'CCCCCCCCCCC', signals: sig({ federation: true }) },
      { itemId: 'd-other', topVideoId: 'DDDDDDDDDDD', signals: sig({}) },
      { itemId: 'e-legacy', topVideoId: 'EEEEEEEEEEE' },
    ]));
    const out = execFileSync(process.execPath, [path.join(ROOT, 'backend/scripts/vet-picks.mjs'), file], { encoding: 'utf-8' });
    fs.rmSync(dir, { recursive: true, force: true });
    expect(out).toMatch(/\[ACCEPT\] a-topic/);
    expect(out).toMatch(/\[REJECT\(non-studio\)\] b-live/);
    expect(out).toMatch(/\[REJECT\(federation-embed-block\)\] c-fifa/);
    expect(out).toMatch(/\[REVIEW\(uploader\?\)\] d-other/);
    expect(out).toMatch(/\[REVIEW\(no signals[^\]]*\)\] e-legacy/);
    expect(out).toMatch(/--skip-arg:\s*b-live,c-fifa,d-other,e-legacy/);
  });

  it('the pick scripts write the stored form', () => {
    for (const f of ['backend/scripts/batch-pick-clips.ts', 'backend/scripts/topic-pick-clips.ts']) {
      const src = read(f);
      expect(src).toMatch(/picks\.map\(toStoredPick\)/);
      expect(src).toMatch(/JSON\.stringify\(stored/);
      expect(src).not.toMatch(/JSON\.stringify\(picks/);
    }
  });
});
