// P7 (YouTube compliance, 2026-12-10): local curation files are temporary.
// Since the retention follow-up they hold no YouTube title or channel name
// (only ids, scores and derived signals, see curationSignals.ts); this purge is
// kept as a safeguard. Files are deleted once older than CURATION_MAX_AGE_DAYS
// (7; YouTube allows at most 30 days for Non-Authorized Data). Every script that writes one of these
// files calls purgeStaleCurationOutput() first, and it can be run on its own:
//   cd backend && npm run purge-curation-output
import * as fs from 'fs';
import * as path from 'path';

export const CURATION_MAX_AGE_DAYS = 7;

const BACKEND = path.resolve(__dirname, '..');

/** Local curation files (relative to backend/) covered by the safeguard purge. */
export const CURATION_FILES = [
  'output/youtube-autofix-report.json', // youtube/autofix.ts
  'scripts/batch-picks.json', // scripts/batch-pick-clips.ts, topic-pick-clips.ts
] as const;

/** Deletes the listed files older than maxAgeDays. Returns the deleted paths. */
export function purgeStaleCurationOutput(
  maxAgeDays: number = CURATION_MAX_AGE_DAYS,
  now: number = Date.now(),
  root: string = BACKEND,
): string[] {
  const cutoff = now - maxAgeDays * 24 * 60 * 60 * 1000;
  const deleted: string[] = [];
  for (const rel of CURATION_FILES) {
    const file = path.join(root, rel);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(file);
    } catch {
      continue; // not there
    }
    if (stat.isFile() && stat.mtimeMs < cutoff) {
      fs.unlinkSync(file);
      deleted.push(rel);
    }
  }
  return deleted;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const deleted = purgeStaleCurationOutput();
  console.log(
    deleted.length
      ? `Deleted stale curation output: ${deleted.join(', ')}`
      : `No curation output older than ${CURATION_MAX_AGE_DAYS} days.`,
  );
}
