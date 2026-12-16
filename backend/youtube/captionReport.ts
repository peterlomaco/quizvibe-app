// P6 (YouTube compliance): caption-availability report for manual curation.
//
// Built from the videos.list response that youtube-validate already fetches
// (contentDetails.caption), so it costs no extra API quota. The report is
// advisory only: nothing here changes, excludes or blocks a clip. It holds
// catalogue data (file, item id, display name, video id) plus ONE derived
// flag per clip; no video titles, channel names or caption content.
//
// Caption content is never downloaded (captions.list / captions.download are
// not used).

import type { CaptionAvailability } from './client';

export interface CaptionRow {
  filename: string;
  itemId: string;
  displayName: string;
  videoId: string;
  captions: CaptionAvailability;
  /** Why the status is unknown (API error, video not found, field missing). */
  unknownReason?: string;
}

export interface CaptionItemRow {
  filename: string;
  itemId: string;
  displayName: string;
  status: CaptionAvailability;
  clips: CaptionRow[];
}

/**
 * Item level: 'available' if at least one clip has captions (the item can be
 * played with a captioned clip), 'not-available' only when EVERY clip is known
 * to have none, otherwise 'unknown'. Unknown never counts as "no captions".
 */
export function classifyCaptionItems(rows: CaptionRow[]): CaptionItemRow[] {
  const byItem = new Map<string, CaptionItemRow>();
  for (const r of rows) {
    const key = `${r.filename}::${r.itemId}`;
    let item = byItem.get(key);
    if (!item) {
      item = {
        filename: r.filename,
        itemId: r.itemId,
        displayName: r.displayName,
        status: 'unknown',
        clips: [],
      };
      byItem.set(key, item);
    }
    item.clips.push(r);
  }
  for (const item of byItem.values()) {
    if (item.clips.some((c) => c.captions === 'available')) item.status = 'available';
    else if (item.clips.every((c) => c.captions === 'not-available')) item.status = 'not-available';
    else item.status = 'unknown';
  }
  return Array.from(byItem.values()).sort(
    (a, b) => a.filename.localeCompare(b.filename) || a.itemId.localeCompare(b.itemId),
  );
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function clipList(item: CaptionItemRow, withReason: boolean): string {
  return item.clips
    .map((c) => {
      const tag = c.captions === 'available' ? 'CC' : c.captions === 'not-available' ? 'no CC' : '?';
      const reason = withReason && c.unknownReason ? ` (${c.unknownReason})` : '';
      return `\`${c.videoId}\` ${tag}${reason}`;
    })
    .join('<br>');
}

function table(items: CaptionItemRow[], withReason: boolean): string[] {
  if (items.length === 0) return ['_None._', ''];
  const lines = ['| File | Item | Name | Clips |', '|---|---|---|---|'];
  for (const i of items) {
    lines.push(
      `| ${cell(i.filename)} | ${cell(i.itemId)} | ${cell(i.displayName)} | ${clipList(i, withReason)} |`,
    );
  }
  lines.push('');
  return lines;
}

export function buildCaptionReport(rows: CaptionRow[], generatedAt: Date): string {
  const items = classifyCaptionItems(rows);
  const count = (s: CaptionAvailability) => rows.filter((r) => r.captions === s).length;

  const without = items.filter((i) => i.status === 'not-available');
  const unknown = items.filter((i) => i.status === 'unknown');
  const withCc = items.filter((i) => i.status === 'available');

  return [
    '# YouTube caption availability (curation report)',
    '',
    `Generated ${generatedAt.toISOString()} by youtube-validate. Advisory only:`,
    'no clip is removed, replaced or blocked because of this report.',
    'Source: `contentDetails.caption` from the existing videos.list call',
    '(creator-provided caption tracks; YouTube does not report automatic',
    'captions here). "Unknown" = the API could not answer for that clip.',
    '',
    '| | Available | Not available | Unknown | Total |',
    '|---|---|---|---|---|',
    `| Clips | ${count('available')} | ${count('not-available')} | ${count('unknown')} | ${rows.length} |`,
    `| Items | ${withCc.length} | ${without.length} | ${unknown.length} | ${items.length} |`,
    '',
    `## Items with no captioned clip (${without.length})`,
    '',
    ...table(without, false),
    `## Items with unknown caption status (${unknown.length})`,
    '',
    ...table(unknown, true),
    `## Items with at least one captioned clip (${withCc.length})`,
    '',
    ...table(withCc, false),
  ].join('\n');
}
