# Handoff: QuizVibe 1.0.1 release (updated 2026-12-01, after G8)

**The release scope is FROZEN.** Allowed: App Store preparation (screenshots, texts, review notes, declarations).

Not allowed without Peter's explicit go per step:
- functional testing, code changes or new builds;
- migrations or feature-gate changes;
- OTA publication or master merge;
- App Review submission.

Detailed records:
- Plan and gate results: [phase-d-final-rc-plan.md](phase-d-final-rc-plan.md)
- G6 STAGING checklist: [phase-d-g6-staging-checklist.md](phase-d-g6-staging-checklist.md)
- G8 PROD checklist: [phase-d-g8-prod-checklist.md](phase-d-g8-prod-checklist.md)
- G8 results: [phase-d-g8-results.md](phase-d-g8-results.md)
- Cutover step history: [build41-release-readiness.md](build41-release-readiness.md), section 8

## ▶ Next session: start here (Step 14a, App Store screenshots from Build 45)

> Continue the QuizVibe 1.0.1 release with **Step 14a: App Store screenshots from Build 45**. Read `testing/phase-d-handoff.md` first.
>
> Scope is frozen: no code changes, builds, migrations, gate changes, OTA, master merge or submission.
>
> 1. Capture the screenshots on a phone running **TestFlight 1.0.1 (45)** (PROD), logged in as a dedicated test account. Never use Apple-1 or Apple-2, and keep Apple-1's free month unclaimed.
> 2. Produce the sizes App Store Connect requires. At minimum that's 6.9", plus 6.5" if ASC still asks for it.
> 3. Suggested set (confirm with Peter):
>    - Home;
>    - Lobby (multiplayer, Game Mode 1 by 1 / All at Once);
>    - a YouTube question;
>    - a Hints question;
>    - Get Ready / countdown;
>    - Final Leaderboard;
>    - Game Summary.
> 4. No real user names or data in the shots.
>
> Steps 14b–15 follow only with Peter's go.

## Final release candidate (baseline)

| Item | Value |
|---|---|
| Version | **1.0.1 (45)** |
| Source commit | **`d12318a`** (the same commit as STAGING Build 44, which passed G6) |
| Tag | **`v1.0.1-build45`** → `d12318a` |
| EAS build | `2ada6ee8`, profile `production`, channel `production`, PROD Supabase only |
| Runtime fingerprint | **`ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`** |
| App Store Connect | Uploaded (EAS submission `f1b29ad1`), **not submitted** |
| G8 results commit | **`dd1b9e8`** |
| Existing production OTA | **`e80008e0`** (Build 40 runtime), unchanged |
| Other refs (unchanged) | master `e4525a1`; tag `v1.0.1` → `9bcbd1b`; preview OTA `5b056fd2`; release branch `fix/auth-session-integrity` |

⚠ **Select Build 45 in App Store Connect.**
- **Never select 41, 43 or 44** (STAGING builds).
- Build 42 is superseded (fallback only).
- 1.0.0 (40) stays live until release.

## Gate status

| Gate | Result |
|---|---|
| G1–G4 | Plan, icon, merge, ledger fix + Icon A + splash, review + push: PASS |
| G5 / G6 | STAGING Build 44, full device test: PASS (43 superseded by 44) |
| G7 | PRODUCTION Build 45 built and verified (IPA checked), uploaded: PASS |
| **G8** | **PROD acceptance P1, P1b, P2, P3, P4, P5: PASS** (2026-12-01) |

**PROD state:**
- Migrations through 0070, except 0013/0016/0017 (never) and 0068 (step 20).
- `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`.
- `free_premium_promo` (until 2026-12-31) and `paid_subscription` (`enabled: false`) unchanged.
- No `min_supported_build`.
- No active lobby rows for the test accounts Prolow, Peter-100, Apple-1, Apple-2.

## Accepted deviations and known limitations

1. **Non-host leftover lobby from 1.0.0.** After updating, the user sees "Already in a game" once. Log out and back in clears it.
   - Leftover **host** rows are fixed by the host-only legacy rule (verified in P1 on the real App Store upgrade).
2. **Old blue launch image.** iOS may show it briefly after updating, until it refreshes its snapshot. In PROD P1 it cleared after one relaunch. Cosmetic.
3. **Parent Control.** Mature content is ON by default. An explicitly saved 1.0.0 choice is kept.
4. **Review accounts.**
   - Apple-1's free month is **unclaimed**; keep it that way.
   - Apple-2's free month is used.
   - Host with Apple-1. Apple-1 has 4 daily host credits, refreshed at midnight CET.
5. **Resend-confirmation email test** was not run (accepted, non-blocking).
6. **Backlog, not in 1.0.1:**
   - rejoin shows the join popup again;
   - guest "waiting for approval" step;
   - TypeScript baseline (56 errors; separate the app and Deno typechecks).
7. **Apple ITMS-90725.** iOS 27 SDK is required from April 2027. A Q1 2027 upgrade is planned; nothing is done now.

## Open items

1. **Failed YouTube clip check (OPEN, do not fix now).**
   - The nightly `youtube-validate` run on 2026-11-30 (Actions run `46479673585`) reported 1 DEAD item: `teenage-mutant-ninja-turtles-1987` (`series.yaml`), clip `MapBJJvjhoI` blocked in SE. There are 1091 playable items.
   - The bot opened PR #47 (`bot/clip-fix`, "1 dead clip(s) replaced").
   - **Not merged, not reviewed, no OTA.** The freeze holds.
   - The app already swaps dead clips before Play, so players aren't affected.
   - Handle it after the release with Peter's go: review the replacement clip (no year in the title, official source), merge, then OTA.
2. **Build 40 OTA comparison is still outstanding before Step 17.**
   - Before publishing the Build 40 update-gate OTA (`release/build40-update-gate`, `a75b457`), compare it exactly with the current production update group `e80008e0`. For example, the StoreScreen text "Redeem a voucher code above" must be kept.
   - This comparison has **not** been verified yet.
3. **Step 16a: no longer required. Must NOT be executed.**
   - Step 16a was the previously proposed manual cleanup SQL for leftover lobbies.
   - Build 45's host-only legacy-ledger fix replaces it (verified in G8 P1).
   - "Started more than 1 h ago" never proved a game had finished.

## Remaining release sequence (each step needs Peter's explicit go)

| Step | What | Gate / note |
|---|---|---|
| **14a** | App Store screenshots from Build 45 | Next session |
| 14b | App Store Connect, version 1.0.1: What's New (draft in plan section 7), review notes (Apple-1 / Apple-2 with credentials in ASC only; host with Apple-1; 1 by 1 vs All at Once; two-device test; no IAP), privacy declarations, age rating | Peter reviews the texts |
| 14c | Select **Build 45**; attach **no IAP**; **manual release**, Phased Release **OFF** | Peter |
| **15** | Submit for App Review | Separate go |
| **16** | Manual release after approval | Separate go |
| ~~16a~~ | ~~Manual lobby cleanup SQL~~ | **Removed; never run** |
| **17** | Publish the Build 40 update-gate OTA (inactive gate), **after** the exact comparison with `e80008e0` | Separate go; comparison first |
| **18** | Physical iPhone: 1.0.1 shows as an update in the Swedish App Store | Check only |
| **19** | `min_supported_build = {"ios": 45}` in PROD | Separate go; only after 18 |
| **20** | 0068: read-only precheck (`batch1-precheck.sql`) → Peter approves → fresh backup → rollback reviewed → apply → `check-migrations.sql` → smoke | Separate go |
| **21** | Deploy `check-clips` (Verify JWT OFF, check the Code tab) + verify | Separate go |
| **22** | 48 h monitoring: Supabase/Edge Function logs, `qv_*_rejected`, "Already in a game" reports, ASC crashes and reviews | — |
| **23** | Merge `v1.0.1-build45` into master (non-fast-forward; publishes the website) | Separate go |

Fallback, if 45 is rejected for a binary problem that can't be fixed quickly: submit Build 42 (it lacks the permanent upgrade fix).

## Standing restrictions

- No PROD change, OTA, build, submission, master merge or force-push without Peter's explicit go.
- Never run `batch1-staging-tests.sql` or `0070-staging-tests.sql` in PROD.
- Never run the old Step 16a SQL.
- Credentials never in chat or repo files.
- Backups stay outside the repo (`C:\Users\46725\QuizVibe-Backups\`).
- Keep the freeze on `bot/clip-fix` merges and on `preview`/`production` OTA until Peter lifts it.
