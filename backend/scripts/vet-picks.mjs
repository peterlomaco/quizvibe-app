// Vettar scripts/batch-picks.json mot R1 studio-only-policyn (2026-05-29) INNAN
// apply. Auto-pickern straffar inte "live"/"cover" → en live-officiell video kan
// hamna överst. Detta script flaggar dem + kräver studio-säker källa.
//
// Regler:
//  - REJECT om titeln innehåller live/cover/remix/acoustic/instrumental/tribute m.m.
//  - ACCEPT om kanalen är "- Topic" / VEVO / "official", ELLER titeln har
//    "official video/audio/lyric" — OCH inte rejectad ovan.
//  (P7: bedöms via lagrade signals, inte lagrad titel/kanal.)
//  - annars REVIEW (osäker uppladdare → skippas i auto-apply, listas för manuell koll).
//
// Output: tabell + en `--skip`-rad (REJECT+REVIEW-ids) att klistra in i apply-batch-picks.
//
// Användning: node scripts/vet-picks.mjs [path-to-picks.json]

import { readFileSync } from 'fs';

const path = process.argv[2] || 'scripts/batch-picks.json';
const picks = JSON.parse(readFileSync(path, 'utf8'));

// P7 (YouTube compliance, 2026-12-10): batch-picks.json no longer stores the
// video title or channel name. The pick scripts derive the signals below when
// they read the API (backend/youtube/curationSignals.ts — same regexes as
// before) and store only those. A pick without signals (pre-P7 file) is REVIEW.
const reject = [];
const review = [];
const accept = [];

for (const p of picks) {
  const s = p.signals;
  let verdict;
  if (!s) verdict = 'REVIEW(no signals — re-run the pick script)';
  else if (s.federation) verdict = 'REJECT(federation-embed-block)';
  else if (s.nonStudio) verdict = 'REJECT(non-studio)';
  else if (s.channelKind === 'Topic' || s.channelKind === 'VEVO' || s.channelKind === 'official' || s.studioTitle)
    verdict = 'ACCEPT';
  else verdict = 'REVIEW(uploader?)';

  const row = { id: p.itemId, verdict, kind: s ? s.channelKind : '?', vid: p.topVideoId };
  if (verdict === 'ACCEPT') accept.push(row);
  else if (verdict.startsWith('REJECT')) reject.push(row);
  else review.push(row);
}

const line = (r) => `  [${r.verdict}] ${r.id}  (${r.kind})  https://www.youtube.com/watch?v=${r.vid}`;
console.log(`\n=== ACCEPT (${accept.length}) — studio-säkra ===`);
accept.forEach((r) => console.log(line(r)));
console.log(`\n=== REVIEW (${review.length}) — osäker uppladdare, skippas i auto-apply ===`);
review.forEach((r) => console.log(line(r)));
console.log(`\n=== REJECT (${reject.length}) — icke-studio (live/cover/etc) ===`);
reject.forEach((r) => console.log(line(r)));

const skip = [...reject, ...review].map((r) => r.id);
console.log(`\nTotal picks: ${picks.length} | accept: ${accept.length} | skip: ${skip.length}`);
console.log(`\n--skip-arg:\n${skip.join(',')}`);
