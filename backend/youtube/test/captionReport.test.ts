// P6 (YouTube compliance): caption-availability curation report.
//
// Locks: (1) the tri-state parse of contentDetails.caption, (2) missing /
// unverified / field-missing clips become 'unknown' (never "no captions"),
// (3) item-level aggregation, (4) the report holds no API titles or channel
// names, (5) the report is advisory — validate's exit rule and the catalogue
// are untouched, and no extra API call is introduced.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildCaptionReport, classifyCaptionItems, CaptionRow } from '../captionReport';
import { getVideoDetails, parseCaption } from '../client';
import { classifyItems, ClipReport, toCaptionRows } from '../validate';

function report(
  itemId: string,
  videoId: string,
  status: ClipReport['status'],
  captions?: 'available' | 'not-available' | 'unknown',
): ClipReport {
  return {
    ref: {
      filename: 'songs-gen-z.yaml',
      itemId,
      displayName: `${itemId} display`,
      clip: { videoId, startSec: 0, endSec: 30 } as ClipReport['ref']['clip'],
    },
    status,
    hardReasons: status === 'broken' || status === 'missing' ? ['x'] : [],
    softReasons: [],
    details:
      captions === undefined
        ? undefined
        : ({ videoId, title: 'SECRET TITLE', channelTitle: 'SECRET CHANNEL', captions } as never),
  };
}

describe('parseCaption', () => {
  it('maps the API string enum', () => {
    expect(parseCaption('true')).toBe('available');
    expect(parseCaption('false')).toBe('not-available');
  });
  it('treats anything else as unknown', () => {
    for (const v of [undefined, null, '', 'TRUE', 'yes', 1]) {
      expect(parseCaption(v)).toBe('unknown');
    }
  });
});

describe('getVideoDetails reads captions from the existing contentDetails part', () => {
  it('no extra part or call: one request, part stays snippet,contentDetails,status', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            { id: 'a', contentDetails: { duration: 'PT1M', caption: 'true' }, status: {} },
            { id: 'b', contentDetails: { duration: 'PT1M', caption: 'false' }, status: {} },
            { id: 'c', contentDetails: { duration: 'PT1M' }, status: {} },
          ],
        }),
        { status: 200 },
      ),
    );
    const list = await getVideoDetails({ videoIds: ['a', 'b', 'c'], fetchFn, apiKey: 'k' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchFn.mock.calls[0][0]));
    expect(url.searchParams.get('part')).toBe('snippet,contentDetails,status');
    expect(list.map((d) => d.captions)).toEqual(['available', 'not-available', 'unknown']);
  });
});

describe('toCaptionRows — unknown is handled safely', () => {
  it('unverified, missing and field-missing clips are unknown with a reason', () => {
    const rows = toCaptionRows([
      report('a', 'V1', 'unverified'),
      report('b', 'V2', 'missing'),
      report('c', 'V3', 'ok', 'unknown'),
      report('d', 'V4', 'ok', 'available'),
      report('e', 'V5', 'warn', 'not-available'),
    ]);
    expect(rows.map((r) => [r.captions, r.unknownReason])).toEqual([
      ['unknown', 'API error'],
      ['unknown', 'video not found'],
      ['unknown', 'field missing'],
      ['available', undefined],
      ['not-available', undefined],
    ]);
  });
});

function row(itemId: string, videoId: string, captions: CaptionRow['captions']): CaptionRow {
  return { filename: 'f.yaml', itemId, displayName: itemId, videoId, captions };
}

describe('classifyCaptionItems', () => {
  it('available if any clip has captions', () => {
    const [i] = classifyCaptionItems([row('a', 'V1', 'not-available'), row('a', 'V2', 'available')]);
    expect(i.status).toBe('available');
  });
  it('not-available only when every clip is known to have none', () => {
    expect(classifyCaptionItems([row('a', 'V1', 'not-available')])[0].status).toBe('not-available');
    expect(
      classifyCaptionItems([row('a', 'V1', 'not-available'), row('a', 'V2', 'unknown')])[0].status,
    ).toBe('unknown');
  });
});

describe('buildCaptionReport', () => {
  const md = buildCaptionReport(
    toCaptionRows([
      report('with-cc', 'V1', 'ok', 'available'),
      report('no-cc', 'V2', 'ok', 'not-available'),
      report('gone', 'V3', 'missing'),
    ]),
    new Date('2026-12-10T12:00:00Z'),
  );

  it('reports the three states with counts', () => {
    expect(md).toContain('| Clips | 1 | 1 | 1 | 3 |');
    expect(md).toContain('## Items with no captioned clip (1)');
    expect(md).toContain('## Items with unknown caption status (1)');
    expect(md).toContain('## Items with at least one captioned clip (1)');
    expect(md).toContain('`V3` ? (video not found)');
  });

  it('stores no YouTube titles or channel names', () => {
    expect(md).not.toContain('SECRET TITLE');
    expect(md).not.toContain('SECRET CHANNEL');
  });
});

describe('advisory only', () => {
  it('caption status does not change item health (validate exit rule)', () => {
    const items = classifyItems([report('a', 'V1', 'ok', 'not-available')]);
    expect(items[0].status).toBe('ok');
  });

  it('validate writes the report only to the given path, never to the catalogue', () => {
    const src = readFileSync(join(__dirname, '..', 'validate.ts'), 'utf8');
    const writes = src.match(/writeFileSync\(\w+/g) ?? [];
    expect(writes).toEqual(['writeFileSync(captionReport']);
    expect(src).not.toMatch(/captions\.(list|download)/);
  });
});
