# Handoff — 1.0.1 PROD cutover, Phase D (written 2026-12-01)

Start here in the next session. The source of truth is
[build41-release-readiness.md](build41-release-readiness.md), section 8 (step table and per-step results) and section 10 (submission checklist).

## Where we are

Phases A, B and C are **done and accepted by Peter** (2026-11-30 → 2026-12-01).

| Step | What | Result |
|---|---|---|
| 3–4 | Backup + 0060 (tombstones) + `delete-account` | PASS |
| 4a | master → `v1.0.1` (+ website link-fix cherry-pick, master `e4525a1`) | PASS |
| 5 | 0061 (Hints off for new profiles) | PASS |
| 6, 9 | Build 40 smoke tests | PASS (one UX issue backlogged: rejoin shows the join popup again) |
| 7 | 0062–0067 (multiplayer v2 server side) | PASS |
| 8 | 0069 (Filter sync) + 0070 (Build 40 kept out of v2 rooms) | PASS |
| 10 | PROD emails (confirm, reset, welcome) | PASS; resend test NOT RUN (accepted) |
| 12 | P1–P5, P7 (+ P8 via step 10) | PASS with deviations (below) |
| 13 | `feature_gates.multiplayerV2 = true` (10:30:28 UTC) | PASS |
| 14 | P6 + final smoke | PASS |

## Current PROD state

| Item | State |
|---|---|
| Migrations | Through 0070, except 0013, 0016 and 0017 (intentionally never applied) and 0068 (step 20, after release) |
| Feature gates | `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": true}` |
| Promo config | `free_premium_promo` and `paid_subscription` unchanged |
| OTA | Production OTA is still `e80008e0` |
| Builds | Build 42 (EAS `638dc7a6`, runtime `32682a4`) is in App Store Connect, **not submitted**. 1.0.0 (Build 40) is live |
| Git | Release branch `fix/auth-session-integrity`, all committed and **pushed 2026-12-01** as a backup. Tag `v1.0.1` = `9bcbd1b`. master = `e4525a1` (rule: `git diff --stat v1.0.1 master -- . ':!docs'` stays empty). Every other local branch matches origin (including `feat/focused-input` `ab58c4e`) |
| ⚠ Branch HEAD ≠ build 42 | The branch has **7 app-code commits after the `v1.0.1` tag**, not in build 42: era-slider touch/scroll lock (`7e8d95f`…`ef271f6`) and Generic Filter (`03d714f`, `a4d6ab9`). A build #43 made from this branch includes them, so they must be part of the #43 decision and its tests |
| Rollbacks | `supabase/rollback/0060_revert.sql`, `0061_revert.sql`, `0062_0067_revert.sql`, `0069_0070_revert.sql` |
| Backups (outside the repo) | `C:\Users\46725\QuizVibe-Backups\2026-11-30-pre-0060{,-final}`, `2026-12-01-pre-0062`, `2026-12-01-pre-emails` |

To roll back the gate, run this (it takes effect at each phone's next app start):
```sql
update public.app_config set value = jsonb_set(value, '{multiplayerV2}', 'false'::jsonb), updated_at = now() where key = 'feature_gates';
```

## Accepted deviations and open items

1. **Parent Control not carried over from Build 40.** After the upgrade, mature content is ON. Accepted; no work planned.
2. **"Already in a game" right after upgrading 1.0.0 → 1.0.1.**
   - Cause: the storage transition deletes `@quizvibe/ownLobbyLedger/v1`.
   - Workaround: log out and back in.
   - **Step 16a cleanup SQL must NOT be run yet.** "Started more than 1 h ago" doesn't prove a game has finished, so a safer finished-game check has to be found and approved first.
   - The permanent fix (preserving the legacy ledger, keeping account isolation, session integrity and STAGING/PROD separation) belongs to the **Build #43 decision**.
3. **Rejoin shows the join popup again** (Build 42 host). Backlog, JS-only, not a release blocker. No fix during the cutover.
4. **Review accounts.**
   - Apple-1 has an **unused** free month; Apple-2 has used it. Peter has already told Apple this.
   - Keep Apple-1's month unclaimed.
   - Apple-2 runs out of its 4 daily host credits quickly, so the review notes should suggest hosting with Apple-1.
5. The resend-confirmation test is NOT RUN (accepted, non-blocking).
6. **Apple ITMS-90725:** iOS 27 SDK / Xcode 27 is required from April 2027. A Q1 2027 upgrade is planned (CLAUDE.md). Nothing is done now.

## Next steps (Phase D) — each needs Peter's explicit go

1. **Decide on Build #43.** It is needed for:
   - the new app icon (part of the binary);
   - Focused Input View in the submitted binary (`feat/focused-input`, OTA-compatible with 42);
   - the permanent "Already in a game" upgrade fix.

   No #43 means submitting Build 42 as it is.
2. **Step 14a:** new App Store Connect screenshots (no build needed), matching the build that gets submitted.
3. **Before submitting** (readiness section 10):
   - What's New text;
   - review notes: Apple-1/Apple-2, host with Apple-1, 1 by 1 vs All at Once, the two-device test;
   - privacy declarations and age rating reviewed for 1.0.1;
   - **no IAP attached**;
   - build #42 (or #43) selected, **never #41**.
4. **Step 15:** submit for review.
5. **Step 16:** manual release, Phased Release OFF.
6. **Step 16a:** only once a safe finished-game cleanup has been designed and approved.
7. **Steps 17–22:**
   - Build 40 gate OTA;
   - physical iPhone check;
   - `min_supported_build = {"ios": 42}` (or 43);
   - 0068 + `check-clips`;
   - 48 h monitoring.

## Standing restrictions

No migrations, production OTA, new build, App Store submission, master merge, push or PROD data change without Peter's explicit go per step. Never run `batch1-staging-tests.sql` or `0070-staging-tests.sql` in PROD. Credentials never go into chat or repo files. Backups stay outside the repo and OneDrive.
