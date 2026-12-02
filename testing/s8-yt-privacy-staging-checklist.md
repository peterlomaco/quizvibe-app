# S8 — YouTube privacy-enhanced mode: STAGING physical-device checklist

**Status: device verification PENDING.** S8 is not passed until this checklist is completed on physical devices.

## Published update (2026-12-02)

| | |
|---|---|
| Update group | `87b40db8-2ba4-4307-90d3-b96cde16ca8e` (iOS update `01a2360c-4274-7934-b529-f9aae5063b9f`) |
| Branch / channel | `preview` / `preview`. STAGING only. Production stays on `e80008e0` |
| EAS environment | `preview` (STAGING Supabase `tottbiuikbdarsjlpxwn`, `EXPO_PUBLIC_YT_OWN_WRAPPER=1`) |
| Runtime | `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`, the same as the Build 44 and Build 45 artifacts |
| Reaches | STAGING TestFlight **Build 44** only. Build 43 and Build 41 have other runtimes |
| Source commit | `4b47dd6` on `feat/yt-privacy-enhanced` (from `v1.0.1-build45`) |

What `4b47dd6` contains:
- `7159047`: the S8 implementation, unchanged;
- `685d6cd`: docs only;
- the STAGING-only forced-failure hook and Web Inspector switch.

**Rollback point:** before publishing, the preview branch had **no** update for runtime `ed3a9cbe` (0 of 26), so Build 44 ran its embedded bundle. To roll back:
`npx eas update:roll-back-to-embedded --branch preview --platform ios --runtime-version ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1 --message "Rollback S8"`

## Setup

**Devices:**
- **Phone A** and **Phone B**: STAGING TestFlight Build 44.
- **Phone C** (control): Build 40-compat. It never receives this update.

**Getting the update onto A and B:** open the app, wait about 10 s, force-quit it, then open it again. expo-updates applies a downloaded update on the next cold start.

**Debug badge (STAGING only), top-left of the video player:**
- grey **"YT privacy …"**: no embed loaded yet;
- green **"YT privacy ✓ nocookie"**: the video frame was loaded from `https://www.youtube-nocookie.com/embed/…`, as seen by the native navigation guard before load;
- orange **"… sim armed (next clip)"**: failure simulation armed;
- red **"YT privacy ✗ blocked"**: a standard youtube.com embed was cancelled before it loaded.

**Long-pressing the badge for 1.2 s** arms the failure simulation for the **next** clip. To clear it, force-quit and reopen the app.

**For each test, record:** device model, iOS version, pass or fail, a screenshot of the badge, and the time (for SQL checks).

## Core tests Y1–Y13

| # | Test | Steps | Pass |
|---|---|---|---|
| Y1 | Update received | A and B: cold start twice, then open a YouTube question | Badge is visible |
| Y2 | Privacy embed on **every** clip | Play ≥ 10 YouTube clips across Music and Film/TV | Every clip turns **green ✓** before or at playback start. Never red. Grey only briefly |
| Y3 | Playback and autoplay | Host, IndDev non-host (no tap), Single | Starts at the curated start, plays inline, controls hidden, plays to the end, Q-logo end overlay. "Tap the play button" hint only where it appeared on Build 45 |
| Y4 | Mute and captions | "Audio this device" on/off mid-clip; a clip with captions (e.g. Ylvis) | Audio follows the toggle; no captions |
| Y5 | 1 by 1 | A host + B own-device player | The turn owner's and the watcher's clips play, timers stay in sync, badge green on both |
| Y6 | All at Once | A + B | Both play, countdown and timers in sync, badge green on both |
| Y7 | Single player | A | Music and Film/TV YouTube questions play |
| Y8 | H2H | A vs B | Both sides' clips play (Music + Film/TV) |
| Y9 | Clip availability (pre-game) | Make a game whose sequence contains a known-dead clip (STAGING) | Swapped before Play; the replacement plays green |
| Y10 | Intentional backup video | A multi-clip item whose first clip is dead or blocked | The backup clip of the same item plays green |
| Y11 | In-game clip error is still a clip error | Force an unavailable clip during play | "Clip unavailable" popup, question swapped, **badge stays green** (a clip error is not a privacy error), a `clip_playback_errors` row exists (SQL 1) |
| Y12 | Referer / origin | All clips above | No unexplained "Video unavailable" (errors 152/153) on clips that play on Build 45 |
| Y13 | Attribution | Tap the YouTube logo or title in the player | YouTube opens externally, as on Build 45 |

## Additional tests (Peter's requirements)

| # | Test | Steps | Pass / record |
|---|---|---|---|
| Y14 | **Forced privacy failure (fail-closed)** | Single player on A. During a YouTube clip, long-press the badge (it turns orange). Continue to the **next YouTube question** | The next player shows **red "✗ blocked"** and "Video playback unavailable". No YouTube video or audio plays at all. No "Clip unavailable" popup. No question swap |
| Y15 | No false clip report or blocklist entry | Straight after Y14, run SQL 1 and SQL 2 for the Y14 time window | **0** new `clip_playback_errors` rows for the Y14 video IDs; the blocklist is unaffected |
| Y16 | Rest-of-session experience | After Y14, play the remaining questions; then force-quit and reopen | Every later YouTube question shows "Video playback unavailable" immediately (no retries, no swaps). Timer, answering, Hints and Spotify questions work. Final Leaderboard OK. Describe what the player experiences. After restart, clips play green again |
| Y17 | Forced failure in multiplayer | All at Once on A + B; arm on A only | A fails closed as in Y14/Y16. **B keeps playing green.** Sync between A and B is not broken (both reach reveal and next question together). Record any fairness impact (A answers without the clip) |
| Y18 | Ads and fairness | Play ≥ 10 monetised official music videos (A + B in All at Once, and Single) | Record: ad shown (yes/no), type (pre-roll/mid-roll, skippable), length, which device. Check: the question timer does **not** pause for the ad, the clip starts late on that device, and the other device is unaffected. Note any fairness or sync impact. **Do not** skip or block ads programmatically |
| Y19 | Cookies and local storage | Optional, needs a Mac with Safari. Phone A via cable → Safari ▸ Develop ▸ [iPhone] ▸ QuizVibe page `se.quizvibe.app` (STAGING enables Web Inspector) | Record from the Storage tab: cookies and Local Storage for `se.quizvibe.app`, plus anything visible for `youtube-nocookie.com` / `youtube.com` (cross-origin frame storage may only be visible by selecting the iframe context). Without a Mac: record "not observable" |
| Y20 | Control | Phone C (Build 40-compat): play YouTube questions | Unchanged, no badge |
| Y21 | Regression | A + B: lobby → game → Final Leaderboard → re-match; Hints; Spotify link | No new errors |

## SQL (STAGING, read-only)

```sql
-- 1. Clip error rows in the test window (replace the time)
select id, video_id, item_id, error_code, platform, game_mode, created_at
from public.clip_playback_errors
where created_at > '2026-12-0X 10:00+01'
order by created_at desc;

-- 2. Blocklist candidates (same logic window as check-clips: last 7 days)
select video_id, count(*) as reports, count(distinct reporter) as reporters
from public.clip_playback_errors
where cleared = false and created_at > now() - interval '7 days'
group by video_id order by reports desc;
```

## Results log (Peter, 2026-12-02, STAGING Build 44 + update 87b40db8)

| # | Result | Notes |
|---|---|---|
| Y1 | PASS | Build 1.0.1 (44); badge green "YT privacy ✓ nocookie"; app on STAGING |
| Y2 | PASS | 12 clips (incl. 1 Film), all green |
| Y3 | PASS | Autoplay and playback normal |
| Y4 | PASS | No captions seen; "Audio this device" Off by default → On gives sound → Off gives silence (verified in Y6) |
| Y5 | PASS | 1 by 1, Phone A Guest (not logged in) + Phone B user; both green, in sync |
| Y6 | PASS | All at Once, registered host; both green; countdown and timer in sync |
| Y7 | PASS | Covered by Y2 (Single Games, Music + Film) |
| Y8 | PASS | H2H, two users; both green; result correct |
| Y9 | NOT CONCLUSIVE | Film-only, era 1984–1990, 12 questions: TMNT (only known dead clip) never drawn |
| Y10/Y11 | Covered by code identity (option A, Peter) | `git diff d12318a 4b47dd6`: only YouTubeMediaPlayer.tsx + ytPrivacyEmbed.ts changed; swap/report/backup logic byte-identical to Build 45. Natural occurrences during testing get logged |
| Y12 | PASS (passive) | ~30 clips across all modes, no error 152/153 |
| Y13 | PASS | Attribution opens YouTube externally |
| Y14 | PASS | Single, long-press on Q1 → Q2 red "✗ blocked", "Video playback unavailable", no YouTube content, no popup/swap; timer + answering work |
| Y15 | PASS | STAGING `clip_playback_errors` 14:15–14:45 CET: 0 rows (no false report). Positive control (real errors still reported) not run, covered by code identity |
| Y16 | PASS (technical) | Q3–Q4 blocked immediately, no retries; after restart clips green again. Blocked questions COUNT: 0/4, enter score, HCP window and history |
| Y17 | PASS (note) | All at Once, armed on non-host A only: A blocked (confirmed Q3–Q4; Q2 uncertain), B green; sync OK, same questions, same leaderboard; STAGING DB 14:40–15:05: 0 rows |
| Y18 | Not observed | No ads in ~50 clips this run (nor in ~1,000 questions historically) |
| Y19 | Not observable | No Mac / Safari Web Inspector; storage question stays in EU legal brief |
| Y20 | Not run on device | No Phone C; Build 40 cannot receive the update (different runtime) |
| Y21 | PASS | After restart of both phones: YouTube green on both, Hints, Spotify, re-match OK |

### Findings (documented, no change proposed)
1. **Fairness after a privacy failure:** blocked questions still count (score, correct answers, HCP progression, history) for the affected device only. Confirmed on device in Y16, Y17 and Y21 (HCP progression worsened on Phone A only).
2. **Block lasts for the whole app session:** carries over into later games (seen in Y21 before restart) until the app is force-quit, with no explanation to the player beyond "Video playback unavailable".
3. **Debug hook timing:** in Y17 the simulated failure may have applied one clip later than armed (STAGING-only hook; the guard blocked every standard embed it saw).
4. **STAGING badge** covers the channel avatar/title (STAGING only).
5. **Catalogue (outside S8):** "Pitbull – Fireball (Lyrics)" from 7clouds is a lyrics re-upload (clip policy R1).

### S8 device verification: COMPLETED
PASS for privacy enforcement and fail-closed behaviour on physical devices. Limitations: Y9 not conclusive; Y10/Y11 and the Y15 positive control rely on code identity with Build 45; Y19 not observable; Y20 not run on device.

Ads: Not observed in any clip so far (also never seen in ~1,000 questions historically, per Peter).
Catalogue note (outside S8): "Pitbull – Fireball (Lyrics)" is a 7clouds lyrics re-upload, against clip policy R1.
