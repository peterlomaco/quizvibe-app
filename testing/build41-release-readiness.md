# QuizVibe 1.0.1 — Final Release Readiness Review

Prepared 2026-11-27, accepted by Peter 2026-11-27 with corrections (rev 3, this version: build from a tag on the release branch, master merge deferred until 0060 is live in PROD, email branding + screenshots added). Nothing in this document has been executed against PROD Supabase, production EAS (build/OTA) or App Store Connect. Every step marked **GO** needs Peter's separate approval.

## 1. Verdict

**Ready for the cutover. No open blockers.**

| # | Blocker | Status |
|---|---|---|
| B1 | `EXPO_PUBLIC_YT_OWN_WRAPPER=1` was set in EAS **preview** (what #41 was tested with) but missing in EAS **production**, so #42 would have shipped the untested old YouTube player path. | **Resolved 2026-11-27** (Peter's go): variable created in EAS `production` only (plaintext, value `1`). Verified: production env lists it; preview unchanged; no build or OTA triggered (latest iOS build still the 2026-11-26 `build40-compat`, build counter still 41, channel heads `production` `e80008e0`, `preview` `5b056fd2`, `build40-compat-test` `fe4319dd`); PROD Supabase not contacted. |

No other open defects. No feature work is pending for 1.0.1.

### B1 and the Build 40 gate OTA
The gate OTA is published with `--environment production`, so it now gets `EXPO_PUBLIC_YT_OWN_WRAPPER=1` in its build environment. **No effect:** the gate branch `release/build40-update-gate` (`a75b457`) and the Build 40 source (`b6d08cc`) never reference the variable — the own wrapper only exists in 1.0.1 code. Metro inlines only `process.env.EXPO_PUBLIC_*` names the code reads, so the Build 40 bundle is unchanged. The only variables the gate code reads are the Supabase URL/key, RevenueCat keys and the Spotify client id, which are unchanged. No change to the publish command is needed.

## 2. Source

| Item | Value |
|---|---|
| Release branch | `fix/auth-session-integrity` |
| Last code commit | `ec13101` (branch HEAD carries only documentation after it) |
| Release candidate tag | `rc/1.0.1-build41-staging` → `4b113e7` (what TestFlight #41 was built from) |
| Code commits after #41 | `e909500` (non-host legacy roster excludes players who left — ghost players), `ec13101` (Hints category-complete reveal) |
| Other commits after #41 | documentation and tests only |
| App files changed since #41 | `LobbyScreen.tsx`, `nonHostRoster.ts`, `hintsGenerator.ts`, `HintsQuizCard.tsx` (+ 3 test files) |
| master | origin `0c5c667`, local `5b74b64` (0059 record). Both are ancestors of HEAD → **fast-forward merge, no conflicts** |
| Included branches | `logo-gold-home` (`32f8e61`) and `feat/name-reveal-colors` (`6f24e0b`) are fully in HEAD |
| Kept apart (never merged) | `test/build40-compat`, `test/build40-compat-gate`; `release/build40-update-gate` (`a75b457`) is published separately as an OTA, not merged |
| Deferred to 2.0.0 / later | `feat/welcome-free-credits`, `fix/double-tap-single-flight` (rest), `remove-dormant-features` |

## 3. Automated checks (run 2026-11-27 on HEAD)

| Check | Result |
|---|---|
| Backend vitest | **700 passed, 3 skipped**, 36 files |
| TypeScript, app | 50 errors — identical to #41 (`4b113e7`), none new |
| TypeScript, full project | 51 — all present at #41 (known baseline: `parentControlled` type, StatusBar prop, `Generation` export, duplicate keys in `hintsData`) |
| iOS fingerprint at HEAD | `32682a4…` = #41 runtime (JS-only changes since #41) |
| `UIBackgroundModes` (Apple 2.5.4) | absent ✅ |
| App version / next build | `1.0.1` / remote counter at 41 → production build will be **#42** |

## 4. Physical tests

| Area | Status |
|---|---|
| Part B — Build 40 compatibility | C1–C11, C14, G1–G5 **PASS**. C12, C13, C15 optional, **not executed** |
| Part A — #41 on STAGING | R1a–e, R2a, R2b (automated + manual), R2c, R3a–c, R4, R5, R7a–e, R8, R9a–b, R10a–c, R11a–e **PASS** |
| STAGING OTA `5b056fd2` on #41 | Hints reveal + ghost players (B1/B2) **PASS** on both iPhones |
| R9c clip swap | **N/A** — no dead clip occurred; covered by unchanged code from 1.0.0 and unit tests |
| R6 upgrade 1.0.0 (Build 40) → 1.0.1 (expected Build 42) | **Deferred** to the production TestFlight build (section 9, P1) |
| Ghost-player regression | **Repeat** on #42 (section 9, P2) |
| Final STAGING config | `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`, no `min_supported_build` row |

## 5. Known limitations and accepted risks

| Item | Accepted by / note |
|---|---|
| Local history, HCP (→ 99), friends, ledgers and saved lobbies reset on first 1.0.1 start | Peter 2026-11-26 |
| Saved Parent Control choices are kept; accounts without a saved value get mature content ON | Peter 2026-11-26 |
| Build 40 joining a v2 room is silently refused (logged only); player stays in their own lobby view and can Leave | 0070 design |
| Build 40 rejoin of a row that already has a device from a Build 41 join is let through | very rare (same account, two devices) |
| Build 40 keeps the ghost-player display bug | fixed in 1.0.1 only |
| Build 40 OTA gate only reaches devices that open the app (applies on the next cold start) | expo-updates default |
| One game per account: a device closed mid-game without Leave locks the account on other devices up to 24 h | Peter 2026-11-26 |
| `check-clips` has no caller auth (read-only, max 60 ids, quota risk) | Build 42 backlog |
| `lobby_players.account_player_name` / hcp columns are client-writable server-side | Build 41 client stops it; server trigger in backlog |
| RevenueCat account-switch race can only write `false` while no paid IAP is live | must be fixed before 2.0.0 |
| `QuizVibeAlertHost` can draw above `UpdateRequiredScreen` | cosmetic, backlog |
| Athletes keep the old Hints grouping (no athlete questions in the playable pool today) | Peter 2026-11-27 |
| `docs/legal/terms.md` §7.1 still mentions images | legal text, Peter's decision |
| Reset password: reusing the old password gives 422, the form stays on the code step, and re-submitting the same (now consumed) code shows a misleading "Invalid code" (seen in STAGING E4). Existing in Build 40 | Build 42 backlog; testers use a different new password |
| Gate OTA vs published `e80008e0` cannot be compared exactly (section 8, step 17) | open; not marked as passed |

## 6. Tagging, build source and deferred master merge

**Decision (Peter 2026-11-27, option 2):** Production Build #42 is built from the release branch via an annotated `v1.0.1` tag. **master stays unchanged** until migration 0060 and the updated `delete-account` Edge Function are deployed and verified in PROD (section 8, step 4). Only then is master fast-forwarded, which also publishes the new quizvibe.se site and the updated Privacy Policy (section 11).

### 6.1 Tag `v1.0.1` (GO)
Preconditions (stop if any fails): clean working tree; local = remote `fix/auth-session-integrity`; `git diff --stat ec13101 <tag-commit> -- . ':!*.md' ':!testing'` empty (no app code change since the approved RC); automated results (700 passed, 3 skipped) still applicable; tag doesn't exist locally or on origin.
```powershell
git switch fix/auth-session-integrity
git pull --ff-only origin fix/auth-session-integrity
git tag -a v1.0.1 -m "QuizVibe 1.0.1 (production build source)"
git push origin v1.0.1
git rev-parse v1.0.1^{commit}
```
- **Pushing the tag triggers nothing** (verified 2026-11-27): no workflow has a `push`/`tags` trigger (`ota-on-clip-fix-merge.yml` = closed PR into master + manual dispatch; `youtube-validate-nightly.yml` = schedule + manual dispatch), and GitHub Pages builds only from the `master` branch. EAS builds/OTAs only start from explicit CLI commands. One thing the repo can't show: check the Expo project's GitHub integration (expo.dev → project → GitHub) has no "build on push" trigger configured.
- The tag commit is the branch HEAD at the moment of tagging (documentation-only on top of `ec13101`).

### 6.2 Build #42 from the tag
Build from a checkout where `HEAD` = `v1.0.1^{commit}` (on the branch while it hasn't moved, or `git switch --detach v1.0.1`), clean tree. After the build, the EAS build's git commit must equal `v1.0.1^{commit}` — record both in the release notes. Section 7 has the command.

**Build #42 (2026-11-27):** EAS build `638dc7a6-ef9b-49f4-bbbc-bc3db4ef9970`, profile `production`, channel `production`, version 1.0.1 build **42**, commit `9bcbd1b` = tag `v1.0.1`, runtime `32682a4fbe103e5a00a729c3a53f0b033a4d225f`. Build log: project env vars incl. `EXPO_PUBLIC_YT_OWN_WRAPPER=1` and PROD Supabase; IPA: bundle `se.quizvibe.app` 1.0.1 (42), no `UIBackgroundModes`, JS bundle contains only the PROD Supabase host (STAGING ref absent). Auto-submit `d3e8afaf-7d00-4b23-8399-ffde7b4f2545` uploaded the binary to App Store Connect (TestFlight processing by Apple); **not** submitted for App Review.

### 6.3 Master merge after 0060 is verified (GO, section 8 step 4a)
```powershell
git switch master
git pull --ff-only origin master
git merge --ff-only v1.0.1
git push origin master
```
- Merge **exactly the tag first**, so master's head = the build source = the tag.
- Documentation-only commits made on the branch after the tag may be fast-forwarded afterwards (`git merge --ff-only fix/auth-session-integrity`), after checking `git diff --stat v1.0.1 fix/auth-session-integrity -- . ':!*.md' ':!testing' ':!docs'` is empty and reviewing any `docs/` change (it publishes to quizvibe.se).
- Traceability: `v1.0.1` = Build #42's EAS git commit = the commit master first fast-forwards to.
- Do not merge or push `test/*` or `release/build40-update-gate`. No force-push, no branch deletion.

**Approved website-only deviation (Peter 2026-11-30):** master is no longer exactly `v1.0.1`.
- `master` = **`e4525a1`**, which is a cherry-pick (`-x`) of the branch commit `e8d0f4c` on top of `9bcbd1b` (= `v1.0.1`).
- It changes only `docs/about.md`, `docs/contact.md` and `docs/support.md`: root-relative links, 11 lines. No app code, no other commits.
- The tag `v1.0.1` is unchanged (tag object `1f1f6ad`, commit `9bcbd1b`, the same locally and on origin). It remains the build #42 source.
- Pages: `built e4525a1`, 18:40:57 UTC.
- Crawl of `/`, `/about/`, `/contact/`, `/support/`, `/legal/`, `/legal/privacy/`, `/legal/terms/` and `/email-confirmed.html`: 61 links, 0 broken. Every "Back to QuizVibe homepage" link goes to `/`.
- Traceability rule from here on: build source = `v1.0.1^{commit}`; master = `v1.0.1` + website-only commits. `git diff --stat v1.0.1 master -- . ':!docs'` must stay empty until a new release tag.

## 7. Production build configuration

| Setting | Value |
|---|---|
| Profile | `production` (channel `production`, `autoIncrement`, EAS environment `production`) |
| Supabase | `pyndqehlebtxochwpwex` (PROD) — verified in EAS production env |
| Env vars | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_YT_OWN_WRAPPER=1` (B1) in EAS production; `EXPO_PUBLIC_SPOTIFY_CLIENT_ID` from the profile — all present |
| Build number | #42 (verify with `npx eas build:version:get -p ios` right before) |
| Version | 1.0.1 |

Before building (read-only):
```powershell
npx eas env:list --environment production
npx expo config --type introspect
npx eas build:version:get -p ios
```
Build (GO, from a clean checkout of `v1.0.1`, section 6.2):
```powershell
npx eas build --profile production --platform ios --auto-submit
```
- `--auto-submit` **only uploads** the build to App Store Connect / TestFlight. It does **not** submit it for App Review; that is a separate manual action in App Store Connect (section 10).
- After the build: the build log must show env loaded from **production**; note the build number (expected 42) and runtime version (expected `32682a4…`; any production OTA must target it).
- ⚠ Never select #41 (or any `staging-testflight` build) in App Store Connect.

## 8. PROD cutover sequence (GO for each step)

Migration dependencies verified against the files:
- `0060` creates `deleted_account_tombstones` → must run **before** redeploying `delete-account` (otherwise deletes fail with `tombstone_failed`).
- `0061` standalone (profiles default; not tracked in `check-migrations.sql` — verify with the column-default query).
- `0062 → 0063 → 0064 → 0065 → 0066 → 0067 → 0070` in order: 0063 adds `device_mode`, 0064 the join trigger + `start_lobby_game` + `game_config`, 0065 `lobby_removed_players`, 0066 `lobby_turn_results`, 0067 rewrites the join trigger, 0070 adds `enforce_v2_join_client` reading `rooms.multiplayer_v2` and `device_mode`.
- `0068` independent (mentions of v2 objects are comments only); its Build 40 compatibility is already verified (C2, C5, C6, C7, C11), so it does **not** wait for Build 40 adoption to become negligible.
- `0069` standalone (`lobby_settings` filter columns).
- New `check-clips` needs 0068's `clip_blocklist`; it fails open without it.
- **Excluded from PROD on purpose:** `0013` (sketch_enabled, dead), `0016` (game_sessions, open `with check(true)` — never apply as written), `0017` (user_friends, unused). They exist on STAGING only; `check-migrations.sql` shows them as MISSING on PROD, which is correct.

Test accounts: every destructive test (deletes, the R6 upgrade, re-registration) uses a **dedicated PROD test account**, never a real user or the App Review accounts.

### Phase A — read-only pre-checks
| Step | Action | Verify |
|---|---|---|
| 1 | `check-migrations.sql` on PROD | 0001–0057 ✅ except 0013/0016/0017 (MISSING, correct); 0060 and 0062–0070 MISSING |
| 1b | Untracked migrations: 0059 (`lookup_email_by_player_name` dropped, internal helpers not executable by anon/authenticated), 0061 (`profiles.images_enabled_categories` default), 0058 (grants, no-op on PROD) | 0059 applied (manually 2026-10-15); 0061 **not** applied (default still Music/Film/Sport) |
| 2 | `select key, value, updated_at from public.app_config order by key;` | **No `feature_gates` row** (0062 inserts it with `{"multiplayerV2": false, "allAtOnce": "everyone"}` and `on conflict do nothing`; if a row already exists it must equal those values, otherwise stop); `free_premium_promo.until` is the intended campaign end (Peter confirms the date; kept at 2026-12-31 — see section 14); `paid_subscription` absent or `enabled: false`; no `min_supported_build` row |

**Phase A result (2026-11-27, PROD `QuizVibe`, read-only): PASS.**
- **Step 1:** MISSING were exactly 0013, 0016, 0017, 0060, 0062–0067, 0068 ×2, 0069 ×2 and 0070; every other row ✅.
- **Step 1b:** 0059 applied; 0058 grants OK; 0061 not applied (default `['Music','Film','Sport']`).
- **STAGING-only objects:** `game_sessions` and `user_friends` don't exist, and there is no `sketch_enabled` column.
- **Step 2, `app_config`:** two rows only.
  - `free_premium_promo` = `{"until":"2026-12-31T22:59:59Z","enabled":true}`.
  - `paid_subscription` = `{"enabled":false}`.
  - There is no `feature_gates` row and no `min_supported_build` row.
- **Cron jobs:** `cleanup-expired-rooms`, `remote-1v1-deadline-sweep` and `remote-1v1-guest-cleanup` are active; `deleted-tombstone-purge` is absent.

### Phase B — migrations (multiplayerV2 stays OFF)
| Step | Action | Verify |
|---|---|---|
| 3 | Fresh PROD backup / PITR checkpoint, per section 8.1 | PITR status + recovery window recorded, checkpoint timestamp recorded, pre-0060 function definitions + `delete-account` code captured, `supabase/rollback/0060_revert.sql` reviewed |
| 4 | `0060` → redeploy `delete-account` (Verify JWT OFF, check the Code tab) | `check-migrations.sql` 0060 ✅; deleting a **dedicated test account** adds one row to `deleted_account_tombstones` — **DONE 2026-11-30, all PASS**, see "Step 4 result" below |
| 4a | Fast-forward master to `v1.0.1` and push (section 6.3) | GitHub Pages deployment succeeds (Actions → "pages build and deployment" green, or `gh api repos/:owner/:repo/pages/builds/latest` = `built`); section 11 checks pass — **DONE 2026-11-30**: `origin/master` `0c5c667..9bcbd1b` (fast-forward, exactly `v1.0.1^{commit}`), Pages `built 9bcbd1b` 18:22:50 UTC; section 11 results below (iPhone Safari + new-signup landing still to be checked by Peter) |
| 5 | `0061` | `select column_default from information_schema.columns where table_name='profiles' and column_name='images_enabled_categories';` → `'{}'::text[]` — **DONE 2026-11-30/12-01, all PASS**, see "Step 5 result" below |
| 6 | **Build 40 smoke test** (public App Store 1.0.0): log in, host + join a game on two phones, play to Final Leaderboard, Re-match; plus a Build 40 registration (lands on the new `email-confirmed.html`, new profile has `images_enabled_categories = {}`) | works as before — **DONE 2026-12-01, PASS**, see "Step 6 result" below |
| 7 | `0062` (main SQL only, never the commented snippets), `0063`, `0064`, `0065`, `0066`, `0067` | `check-migrations.sql` all ✅; `feature_gates.multiplayerV2` still `false` — **DONE 2026-12-01, all PASS**, see "Step 7 result" below |
| 8 | `0069`, then `0070` | `check-migrations.sql` 0069 + 0070 ✅. Never run `0070-staging-tests.sql` in PROD — **DONE 2026-12-01, all PASS**, see "Step 8 result" below |
| 9 | **Build 40 smoke test** again (same as step 6, plus Pass-the-Phone and a guest join) | works as before (legacy rooms are untouched by the v2 migrations) — **DONE 2026-12-01, PASS** (one known UX issue, backlogged), see "Step 9 result" below |
| 10 | PROD email update, sections 13.6 steps E-P1 → E-P7 (separate approval); requires step 4a (hosted logo) | per 13.6; done before P8 — **DONE 2026-12-01, PASS**, see "Step 10 result" below |

### Phase C — production TestFlight #42 (section 9)
| Step | Action | Verify |
|---|---|---|
| 11 | Build #42 (section 7) — **DONE 2026-11-27**, see 6.2 | build log env = production, build 42 |
| 12 | Run **P1–P5, P7, P8** with `multiplayerV2` **OFF** | all pass — **DONE 2026-12-01**: P2/P3/P4/P5/P7 PASS, P8 via step 10, P1 PASS with two deviations (Parent Control not carried over — accepted; "Already in a game" after the upgrade — known issue + release-day cleanup), see "Step 12 result" below |
| 13 | `feature_gates.multiplayerV2 = true` | `select value from public.app_config where key='feature_gates';` → `{"allAtOnce":"everyone","multiplayerV2":true}` (**allAtOnce must be `everyone`**) — **DONE 2026-12-01 10:30:28 UTC, PASS**, see "Step 13 result" below |
| 14 | Run **P6** and the final smoke (P3 again) with this release configuration | all pass — **DONE 2026-12-01, PASS**, see "Step 14 result" below |

### Phase D — submission and release
| Step | Action | Verify |
|---|---|---|
| 14a | New 1.0.1 screenshots uploaded to App Store Connect (section 12.2), after separate approval | screenshots verified against #42 |
| 15 | Submit 1.0.1 build #42 for App Review in App Store Connect (section 10) | status "Waiting for Review" |
| 16 | After approval: manual release (Phased Release OFF) | status "Ready for Distribution" |
| 16a | Right after the release (separate go): the "Already in a game" cleanup from the step 12 result; repeat once 1–2 days later. ⚠ **Not ready to run** (Peter 2026-12-01). "Started more than 1 h ago" does not prove that a game has finished. Before 16a, find a safer way to identify genuinely completed games without affecting active players, and get it approved | the preview count drops to 0; no live game affected |
| 17 | Publish the Build 40 **gate-only** OTA from `release/build40-update-gate` (`a75b457`) — see "Gate OTA" below | runtime `4b73aa7…`; gate stays **inactive** (no `min_supported_build` row) |
| 18 | **Physical iPhone check:** on an iPhone with App Store 1.0.0 (Build 40), signed in to the **Swedish** App Store, open the App Store page / Updates → 1.0.1 is offered and installs | confirmed with screenshot/date |
| 19 | Activate Forced Update with the actual public build number, expected `{"ios": 42}`: `insert into public.app_config (key, value) values ('min_supported_build','{"ios": 42}'::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now();` | Build 40 phone: "Update required" after the gate OTA is applied (2nd cold start); 1.0.1 phone: not blocked |
| 20 | `0068`, only after step 18 + 19: run `batch1-precheck.sql` (read-only) → show the result to Peter → explicit approval → fresh backup/PITR checkpoint → `supabase/rollback/0068_revert.sql` reviewed and at hand → apply `0068_security_guards.sql` → `check-migrations.sql` (0068 ✅) → smoke test on 1.0.1 (lobby, join, approve, game, Final Leaderboard re-match, Marathon re-match, delete a dedicated test account). Never run `batch1-staging-tests.sql` in PROD | all ✅ |
| 21 | Deploy the new `check-clips` (Verify JWT OFF, check the Code tab), then verify it: invoke with one live and one known-dead video id (or check Edge Function logs after a game) | live id reported alive, dead id reported dead; no errors in logs; a game still plays YouTube clips |
| 22 | 48 h monitoring | errors, joins, deletes, credits, Edge Function logs |

### Gate OTA (step 17) — requirements
- It must **preserve the Store text and all functionality of the currently published OTA** `e80008e0` (published 2026-10-29 with message "Store: expired free month copy (no voucher reference)"). The gate branch is `b6d08cc` + `e72e442` (Store copy, reconstructed 2026-11-26) + the gate.
- **Exact comparison is not possible from git:** EAS records `e80008e0`'s commit as `b6d08cc`, but the published bundle contained an uncommitted Store copy change (the working-tree flag is not recorded), and `e72e442` was committed afterwards from the message. **This comparison is unverified and must not be marked as passed.** Before publishing: download the `e80008e0` iOS bundle (from its manifest) and a local `npx expo export --platform ios` of `a75b457`, and diff the user-visible strings (at least `StoreScreen` around line ~1054, "Redeem a voucher code above"). Record the result; any difference other than the gate must be resolved first.
- LF-normalise `patches/*.patch`, then: `npx eas update --branch production --platform ios --environment production --message "Build 40: update-required gate"`.
- The gate stays inactive until step 18 confirms 1.0.1 is publicly available.

Not part of 1.0.1: `0046` server-premium cutover, `paid_subscription.enabled`, `pkg_sub_monthly`.

### 8.1 Step 3 — backup, recovery checkpoint and 0060 rollback

Read-only, no PROD change. Done in the `QuizVibe` (`pyndqehlebtxochwpwex`) dashboard.

1. **PITR status:** Project Settings → Add-ons → Point in Time Recovery (on/off, retention 7/14/28 days); Database → Backups → *Point in time* tab (earliest and latest recovery point); *Scheduled backups* tab (daily backups and their dates).
2. **Checkpoint:** in SQL Editor `select now() as checkpoint_utc, pg_current_wal_lsn() as wal_lsn, (select count(*) from auth.users) as users, (select count(*) from public.profiles) as profiles;` — record the output. Apply 0060 within minutes after it.
3. **Rollback sources:**
   - `pg_get_functiondef` for `email_exists`, `player_name_exists` and `handle_new_user` (exported as CSV).
   - The currently deployed `delete-account` code (Code tab → copy into a local file, not committed).
   - The cron job list from Phase A.
4. **Rollback script:** `supabase/rollback/0060_revert.sql` is built from the captured definitions and reviewed before 0060 is applied. It must:
   - unschedule `deleted-tombstone-purge`;
   - restore the three functions exactly as captured;
   - drop `_is_tombstoned` and `_tombstone_email_hash` (Section A); dropping `deleted_account_tombstones` is a separate, optional decision (Section B, export the rows first);
   - leave the `pgcrypto`/`citext` extensions untouched.

**Status 2026-11-30 (Phase B step 3): PASS except the 3b checkpoint, which is taken immediately before 0060.** Nothing in PROD was changed apart from the database password (see below).

- **PITR: not available.** The PROD project is on the Supabase FREE plan. Peter approved a full logical dump as the secondary safety net; the targeted `0060_revert.sql` is the primary rollback.
- **Database password reset** 2026-11-30 by Peter (needed for the dump; the old one was unknown). Nothing in the app, Edge Functions or GitHub workflows uses it. New password is in Peter's password manager only.
- **Backup folder:** `C:\Users\46725\QuizVibe-Backups\2026-11-30-pre-0060\` — outside the repo and OneDrive, ACL = Peter's user only (`icacls /inheritance:r`). Taken 2026-11-30 15:34–15:35 (local time) via the session pooler `aws-0-eu-west-1.pooler.supabase.com:5432`, Supabase CLI 3.4.0 (pg_dump in `supabase/postgres:17.12.0.002`):

  | File | Size | Content |
  |---|---|---|
  | `roles.sql` | 297 B | role settings (statement timeouts) |
  | `schema.sql` | 117 111 B | 19 tables, 36 functions, 33 policies, 8 triggers |
  | `data.sql` | 421 619 B | 54 tables incl. `auth` (56 users) and `public` (17 profiles), 3 060 rows |
  | `3c-functions.csv.csv`, `3c-2-details.csv.csv` | 1 832 / 1 167 B | pre-0060 definitions, owner, ACL, config, md5 |
  | `3c-cron.csv.csv` | 538 B | jobs 2, 3, 4 |
  | `delete-account-PROD-before-0060.ts.zip` | 1 059 B | deployed `delete-account` (also in `supabase/rollback/delete-account-pre-0060.index.ts`) |

  `supabase_migrations` does not exist in PROD (migrations are applied by hand), so there is no migration history to dump.
- **Test restore: PASS** into a fresh LOCAL Supabase (same Postgres 17.12, no link to PROD), one transaction, all 52 restorable tables match the dump's row counts exactly. The local stack and its data volume were deleted afterwards (`supabase stop --no-backup`).
- **Restore procedure — the dump does NOT restore as-is.** Learned from the test:
  1. Load `schema.sql` **without** its four `NOT VALID` constraints (`lobby_players_name_format`, `profiles_birth_year_range`, `profiles_email_format`, `profiles_player_name_format`); existing PROD rows violate them. Add them back **after** the data.
  2. Leave out the empty `storage.buckets_vectors` / `storage.vector_indexes` COPY blocks (the `postgres` role may not write them).
  3. Order: `roles.sql` → schema (minus NOT VALID) → `SET session_replication_role = replica` → `data.sql` → `SET session_replication_role = origin` → the NOT VALID constraints, all with `--single-transaction -v ON_ERROR_STOP=1`.
  4. **Not in the dump, recreate by hand:**
     - the `auth.users` triggers `on_auth_user_created` (0048) and `on_auth_user_confirmed` (0049);
     - the three cron jobs (`3c-cron.csv.csv`);
     - Vault secrets `welcome_email_url` / `welcome_email_secret`, Edge Functions and their secrets, auth/SMTP settings.
  5. A local GoTrue older than PROD's may lack the columns `client_auth_method` and `client_assertion_audience` on `auth.custom_oauth_providers` (0 rows in PROD). A Supabase-hosted project has the current version.
- **Rollback `supabase/rollback/0060_revert.sql`: reviewed + PASS on the local restore.** Applying 0060 and then Section A returned all three functions to PROD's exact `md5(pg_get_functiondef)` (`6b4d0219…`, `8865a778…`, `09154d5b…`), ACL in the same order, owner `postgres`, SECURITY DEFINER. Both helpers and the purge job were removed; the table was kept.
  - The script is self-checking: a pre-flight (A0) refuses to run while anything else references the helpers, and a post-check (A6) rolls the whole section back on any mismatch. During the test A6 caught an ACL-order difference and a missing trigger, and both were then fixed.
  - The file **must keep CRLF** (PROD stores the bodies with CRLF), which `supabase/rollback/.gitattributes` enforces.
  - Order: old `delete-account` first, then Section A.
- **Fresh dump before 0060 (Peter 2026-11-30):** immediately before 0060, a new `roles`/`schema`/`data` dump goes into a separate folder `…\QuizVibe-Backups\<date>-pre-0060-final\`. The verified 15:34 dump is kept untouched. The new dump is verified:
  - roles and schema are byte-identical to the verified ones, or every difference is explained;
  - the `data.sql` table set and COPY column lists are identical;
  - row counts match the 3b checkpoint.
- **3b checkpoint: DONE 2026-11-30 17:27:41 UTC.**
  - Counts: `users` 56, `profiles` 17, `question_answers` 2 666.
  - `deleted_account_tombstones` does not exist; purge job 0; WAL LSN `55/42000…` (truncated in the UI).
  - `app_config` holds only `free_premium_promo` and `paid_subscription`, with unchanged `updated_at`.
  - All cron runs since 15:00 UTC are `succeeded`, so pg_cron is unaffected by the password reset.
  - Re-run the counts query just before 0060 if step 4 does not start on 2026-11-30.
- **Fresh dump: DONE + VERIFIED.** `…\QuizVibe-Backups\2026-11-30-pre-0060-final\` holds `roles.sql` 297 B, `schema.sql` 117 111 B and `data.sql` 422 854 B, taken 17:55–17:56 UTC.
  - `roles.sql` and `schema.sql` are byte-identical to the verified 15:34 dump.
  - `data.sql` has the same 54 tables and column lists. Its row counts equal the checkpoint (+4 answers, +1 room/lobby, +1 refresh token since 15:34).
  - Test-restored locally with the procedure above: 52 tables, 3 068 rows, 0 mismatches. The local copy was deleted.
  - The 15:34 dump is kept unchanged.
- **App Store Connect (2026-11-30):**
  - 1.0.0 (build 40) is "Ready for Distribution".
  - No 1.0.1 version exists and nothing is submitted.
  - TestFlight builds 42 and 41 (1.0.1) are both "Ready to Submit". ⚠ 41 is STAGING: never select it.
  - A new app icon would need a new build: the icon ships inside the binary, so it cannot be changed in App Store Connect. Screenshots can be changed without a build (step 14a).

**Step 4 result (2026-11-30, PROD): ALL PASS.**
1. **Pre-checkpoint (18:00:13 UTC):**
   - 56 users, 17 profiles, 2 666 answers, 3 cron jobs, no tombstone table.
   - The md5 of all three functions was unchanged since the capture, so the rollback still matched PROD.
2. **0060 applied:** no error; `cron.schedule` returned job **5**.
3. **Database checks (13 rows), all as expected:**
   - cron: jobs 2/3/4 unchanged, plus `deleted-tombstone-purge` `45 3 * * *` active;
   - helpers executable only by postgres + service_role;
   - all three main functions contain the tombstone check, with their ACL unchanged;
   - unknown email/name → `false / false`;
   - table RLS on, 0 rows;
   - triggers `on_auth_user_created` + `on_auth_user_confirmed` enabled.
4. **`delete-account` redeployed** from `supabase/functions/delete-account/index.ts`:
   - after a reload, the Code tab contains the `deleted_account_tombstones` insert (line 103);
   - Verify JWT is **OFF**.
5. **Smoke test (build 42 / TestFlight):**
   - Test account `Proflow`: registered, then deleted (tombstone at 18:10:35 UTC).
   - Test account `Pappa`: registered (57/18, profile created by `handle_new_user` after 0060), confirmed on the phone, logged in, then deleted (tombstone at 18:14:11 UTC, hash length 64; back to 56/17).
   - Re-registration: the name `Pappa` shows "already taken"; Pappa's email shows "already registered"; the count stays at 56 users / 17 profiles / 2 tombstones.
   - An existing account logs in and works normally.
   - Both test accounts are blocked for 365 days; release them with the SUPPORT snippet in 0060 if needed.
6. **Not a regression:** build 42 shows the pre-"Focused Input View" form design, because `feat/focused-input` is not merged and not in `v1.0.1`.

**Rollback procedure (step 4):**

| Failure | Action |
|---|---|
| 0060 errors while running | The SQL Editor runs the script as one transaction, so nothing is applied; investigate, fix, re-run |
| 0060 applied, registration or login broken (e.g. `handle_new_user` raises) | If the new `delete-account` is already deployed: redeploy the OLD one first (`supabase/rollback/delete-account-pre-0060.index.ts`, Verify JWT OFF). Then run `0060_revert.sql` **Section A only**; verify with a new test registration |
| `delete-account` deploy fails or test delete returns non-200 / `tombstone_failed` | Redeploy the OLD code (Verify JWT OFF); deletion works again, without tombstones. 0060 may stay |
| 0060 must be reverted after the new `delete-account` is live | **1.** Redeploy the OLD `delete-account` (Code tab shows no `deleted_account_tombstones`). **2.** Run `0060_revert.sql` Section A. **3.** The tombstone table is **kept**; Section B (drop) runs only on Peter's explicit approval |
| Data loss or corruption (not expected: 0060 modifies no existing rows) | Last resort: restore the 2026-11-30 dump (PITR is unavailable on FREE) using the restore procedure above. It discards every write after the dump (new accounts, games, grants) |

**Step 5 result (0061, PROD): ALL PASS.**
1. **Compatibility analysis (before applying), Build 40 (`b6d08cc`) and Build 42 (`v1.0.1`):**
   - `handle_new_user` does not insert `images_enabled_categories`, so a new profile gets the column default.
   - Both builds read the column with `Array.isArray(value) ? value : cache`, so `[]` is kept as an explicit "Hints off" and never replaced by the default on load. Profile's augment step keeps `[]` too.
   - The client only writes the column on an explicit Save (`profileToRow`). Backfill only runs when no profile row exists.
   - Existing rows are untouched: 0061 changes the default only.
2. **Capture (5a):**
   - The default was `ARRAY['Music'::text, 'Film'::text, 'Sport'::text]`.
   - 18 profiles: `{Music,Film}` × 15, `{Music,Film,Sport}` × 3.
   - Checksum `md5(string_agg(id || ':' || images_enabled_categories, ',' order by id))` = `77f0d48ba1d1bc30231472c9e2a0db87`.
   - Rollback: `supabase/rollback/0061_revert.sql` restores the old default and nothing else.
3. **0061 applied (5b)** 2026-11-30: "Success. No rows returned".
4. **Verification (5c):**
   - The default is `'{}'::text[]`.
   - The checksum is unchanged (`77f0d48b…`) with the same distribution, so no existing profile changed.
5. **New profile (5d, build 42 / TestFlight):** test account `Proflow-1`, registered 2026-12-01 06:36:55 UTC, has `images_enabled_categories = {}` (Hints off), not overwritten by the client on login. The account is kept, not deleted.
6. **Registration checks by Peter:** registration and confirmation tested in the DEV build and in TestFlight Build 42, both landing on the new `email-confirmed.html`. The live App Store Build 40 registration is checked in step 6.

**Step 6 result (2026-12-01): PASS.**
- **First attempt doesn't count.** The phones ran TestFlight 1.0.1 (build 42) and the "QuizVibe dev" build. The dev build talks to STAGING, so it showed "1 by 1 / All at Once". Build 40 cannot show those labels: they aren't in `b6d08cc`.
- **Re-run on the right build.** The App Store app was reinstalled on the phones, and Settings shows version 1.0.0 (Build 40). Steps 1–6 were repeated there, all PASS:
  - login;
  - lobby with Pass-the-Phone / Individual device;
  - join and approve;
  - Individual device game to the Final Leaderboard;
  - Re-match;
  - registration and email confirmation, landing on the new `email-confirmed.html`.
- **Database check.** The Build 40 account `Prolow` (2026-12-01 07:09:46 UTC) has `images_enabled_categories = {}`, so 0061 also applies to Build 40 signups.
- **`Proflow-1`** (the step 5d account, build 42) was deleted on purpose by Peter with Delete Account. It is tombstoned, which is expected.
- **For P1:** keep one phone on 1.0.0. P1 needs it to test installing TestFlight 42 over Build 40.

**Step 7 result (0062–0067, PROD, 2026-12-01): ALL PASS. multiplayerV2 stays OFF.**
1. **Review before running.** Every migration is a no-op for rooms with `multiplayer_v2 = false`, which covers all existing rooms and every room Build 40 creates.
   - Build 40 has no v2 code.
   - Build 42 reads `multiplayerV2: false`, the same as its built-in default. It writes `multiplayer_v2 = false` and only writes `device_mode` in v2 rooms.
   - The only part that is active at runtime is the trigger `enforce_lobby_join_eligibility`. For legacy rooms it returns immediately.
2. **Fresh backup** `…\QuizVibe-Backups\2026-12-01-pre-0062\`, taken 08:21–08:22 local time:
   - `roles.sql` 297 B, byte-identical to before;
   - `schema.sql` 119 651 B;
   - `data.sql` 431 712 B, 55 tables. That is one more than before, the 0060 tombstone table, and the dump includes 0060 + 0061.
3. **Capture at 07:23:09 UTC:**
   - 59 users, 19 profiles;
   - 1 active legacy room with a game in progress and 1 lobby player;
   - `app_config` = `free_premium_promo,paid_subscription`; `is_lobby_member` exists;
   - no v2 columns, functions or tables; `lobby_players` triggers = `lobby_players_updated_at`.
4. **Applied one at a time, each verified straight afterwards:**
   - **0062:** `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": false}`. `rooms.multiplayer_v2` is boolean, not null, default false, with 0 v2 rooms.
   - **0063:** `lobby_players.device_mode` is a nullable text column with no default. The check constraint allows only null, `host` or `own`. 0 rows have a value.
   - **0064:** `rooms.game_config` is jsonb with 0 frozen configs; the trigger is enabled.
     - `enforce_lobby_join_eligibility` and `qv_is_registered_user` are security definer, callable by postgres + service_role only.
     - `set_lobby_spotify` and `start_lobby_game` are security definer, callable by `authenticated` and not by anon.
     - `qv_effective_device` keeps the default grants: it is a pure helper with no data access, same as STAGING.
   - **0065:** `lobby_removed_players` has RLS on, no client grants and 0 rows. The trigger function and `set_lobby_spotify` are updated, with the ACL unchanged.
   - **0066:** `lobby_turn_results` has RLS on, no client grants and 0 rows. `record_turn_result` and `get_turn_results` are security definer, callable by `authenticated` and not by anon.
   - **0067:** the trigger function has the Step 6 body (`has_step6` = true), is security definer and is callable by postgres + service_role only.
5. **`check-migrations.sql`:** 0062–0067 ✅. Still missing, as expected: 0013, 0016 and 0017 (intentionally), 0068 (after Apple), 0069 and 0070 (step 8).
6. **Final state:** `feature_gates` is unchanged (`multiplayerV2: false`). 0 v2 rooms, 0 frozen configs, 0 `device_mode` rows. 59 users and 19 profiles, unchanged.
7. **Short Build 40 check (App Store 1.0.0, two phones):** all PASS.
   - The lobby shows Pass-the-Phone / Individual device.
   - Join and approve work.
   - Leaving and rejoining with the same code works.
   - A game plays to the end, then Home.
   - The full smoke test (including Pass-the-Phone and a guest join) is step 9.
8. **Rollback:** `supabase/rollback/0062_0067_revert.sql`.
   - Level 1 drops only the trigger (no data loss).
   - Level 2 is a full revert in one transaction.
   - Its pre-check must show no v2 usage first.
9. **Ledger fix:** `check-migrations.sql` shows 0046 applied in PROD (2026-09-23, inert). `MIGRATIONS.md` said "held" and is now corrected.

**Step 8 result (0069 + 0070, PROD, 2026-12-01): ALL PASS. multiplayerV2 stays OFF.**
1. **Review.**
   - 0069 adds two nullable columns to `lobby_settings`, with no default. Clients write them in a separate targeted UPDATE, and a `null` value falls back to "mature content on, theme questions off". Build 40 never touches the columns.
   - 0070 adds a trigger that only rejects a join in `multiplayer_v2` rooms, and only when the joiner's own row has no `device_mode`.
   - 0068 is skipped on purpose: it belongs to step 20 (after the release and `min_supported_build`), and 0070 does not depend on it.
   - No new dump was taken. Neither migration modifies existing rows, the pre-0062 dump is verified and about 1 h old, and both rollbacks are lossless apart from per-lobby Filter values.
2. **Capture (07:59:32 UTC).**
   - `multiplayerV2` false, 1 room, 0 v2 rooms, 1 `lobby_settings` row.
   - 59 users, 19 profiles, profiles checksum `cf24880c649b8c4a1c6407db04835537`.
   - No Filter columns, no `enforce_v2_join_client`.
3. **0069.**
   - Both columns exist as boolean, nullable, with no default. Older lobbies stay `NULL`.
   - **Sync test (TestFlight Build 42 host, lobby `XT50AX`):**
     - "Include mature content" OFF + theme ON → `true / true`;
     - both switched back → `false / false`.
4. **0070.**
   - Triggers: `enforce_lobby_join_eligibility`, `enforce_v2_join_client` and `lobby_players_updated_at` are all enabled.
   - The function is SECURITY DEFINER, and its body blocks only in v2 rooms when `device_mode` is null.
   - Its ACL is the default, which is harmless: a function returning `trigger` cannot be called directly.
   - The v2-only logic is the same function that passed 19/19 in `0070-staging-tests.sql` on STAGING. That script is never run in PROD.
5. **Build 40 checks after 0070, two runs, all 6 steps PASS:** lobby, join + approve, leave + rejoin, Individual device game to the Final Leaderboard, Re-match, delete.
   - Run 1: Build 40 host, Build 42 joiner.
   - Run 2: Build 42 host, **Build 40 joiner** (the case 0070 checks).
6. **Final state.**
   - `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": false}`.
   - 0 v2 rooms, 0 frozen configs, 0 `device_mode` rows.
   - 59 users, 19 profiles, **profiles checksum unchanged**.
   - `app_config` = `feature_gates,free_premium_promo,paid_subscription`.
   - `check-migrations.sql`: 0069 and 0070 ✅; only 0013, 0016, 0017 and 0068 remain MISSING.
7. **Rollback:** `supabase/rollback/0069_0070_revert.sql`. Revert 0070 first.

**Step 9 result (2026-12-01): PASS.** Phone A ran App Store 1.0.0 (Build 40); phone B ran TestFlight Build 42.

**Build 40 as host — all PASS.**
- Individual device: join, approve, 2 rounds to the Final Leaderboard, Re-match.
- Pass-the-Phone with a `+ Add Guest` player, and B following the leaderboard.
- Single player.

**Build 40 as joiner (B hosts) — all PASS.**
- Join, approve, leave and rejoin, 2 rounds, Re-match.
- Guest join through "Join with Room Code — guest".
- Lobby deleted by the host shows "Lobby deleted", then Home.
- Logging back in works.

**Database:**
- `multiplayerV2` false;
- 0 v2 rooms;
- 0 `device_mode` rows.

**Known issue (not a failure, not migration-related, in the backlog):**
- **What happened:** on the rejoin in test 6, host B (Build 42) showed the join popup again instead of silently re-approving A. A had already been added as a friend on the first join, and the popup again offered "Approve + Add to Friend list".
- **Result was still correct:** A rejoined and was approved. Adding a friend twice does nothing.
- **Likely cause (from the code):**
  - the silent re-approve is skipped while the lobby's connection check still marks the rejoining player as `unstable` right after the leave;
  - once the player is queued for the popup, they are not re-evaluated;
  - the popup shows "Add to Friend list" even for existing friends.
- **Fix:** client side only (JS, can ship via OTA).

**Step 10 result (PROD emails, 2026-12-01): PASS.** multiplayerV2 stayed OFF throughout.

1. **E-P1:** the live `quizvibe-logo-email.png` returns 200 and is byte-identical to the repo v2 logo. The new `email-confirmed.html` and the home page both return 200.
2. **E-P2 (backup + compare):**
   - **Backup:** `…\QuizVibe-Backups\2026-12-01-pre-emails\`
     - `confirm-signup.PROD-before.txt` (subject "Confirm Your Signup");
     - `Reset Your Password.PROD-beofre.txt` (subject "Reset Your Password");
     - `send-welcome-email.PROD-before.txt`.

     The paste-ready new versions are in `PASTE-new\`.
   - **What PROD was running:** the **original pre-Brand-Master** branding in all three — light background, `quizvibe-logo.png` (still 200, so a rollback renders) and "Music. Film. Play.". The change was therefore larger than the "tagline only" that 13.6 anticipated, and the same jump STAGING made on 2026-11-27.
   - **Welcome function:** differences were HTML styling only. The secret check, `RESEND_API_KEY`, the Resend call, `from` and the subject were unchanged.
   - **Settings:**
     - secrets `WELCOME_HOOK_SECRET`, `RESEND_API_KEY` (and `YOUTUBE_API_KEY`) exist;
     - Vault `welcome_email_secret` and `welcome_email_url` exist;
     - Email OTP length 8, expiry 3600 s;
     - `send-welcome-email` Verify JWT OFF.
3. **E-P3 / E-P4 / E-P5 (all saved and verified after a reload):**
   - **E-P3, Confirm signup:** `confirm-signup.html` pasted without its comment header (the header mentions `{{ .ConfirmationURL }}`, which Supabase would render even inside a comment). Subject unchanged.
   - **E-P4, Reset password:** same treatment. Subject unchanged.
   - **E-P5, `send-welcome-email`:** the repo code pasted and deployed. The Code tab shows the v2 logo + new tagline after a reload, Overview shows "deployed a minute ago", and Verify JWT is still OFF. Secrets untouched.
4. **E-P6 (iPhone, Apple Mail; = P8):**

   | Part | Test | Result |
   |---|---|---|
   | A | Build 42 signup → confirmation mail (v2 logo, tagline, gold button) → link on the phone → new `email-confirmed.html` → login → welcome mail with the Player Name. Profile: Hints OFF, mature content ON | PASS |
   | B | Build 42 forgot password → reset mail with an 8-digit code → new password → login. The old password is rejected | PASS |
   | C | Resend confirmation (email + Player Name) | **NOT RUN** — no spare address. Accepted by Peter (2026-12-01) as a non-blocking test deviation. A uses the same Confirm signup template, and the resend logic is unchanged |
   | D | Build 40 (App Store 1.0.0) forgot password + new password + login | PASS — Build 40 is compatible with the new templates |

   - During A Peter noticed Pass-the-Phone / Individual device labels and the old register form. Both are expected: v2 is OFF, and Focused Input View is not in build 42 (open decision before 14a).
   - **Test accounts:** the A account (plus the B password change) and `Prolow` (D password change) stay in PROD.
5. **E-P7 rendering:** PASS. The logo is sharp, the tagline is readable and the layout is correct.
6. **Rollback:** paste the three `PROD-before` files back (function: paste + Deploy, Verify JWT OFF).

**Step 12 result (Phase C, 2026-12-01). multiplayerV2 stayed OFF.**

Setup:
- Phone A: App Store 1.0.0 (Build 40) until P1.
- Phone B: TestFlight **1.0.1 (42)** (checked; not #41 STAGING, not the dev build).

| # | Result | Notes |
|---|---|---|
| P2 | **PASS** | Ghost check with A (Build 40) as host and B (Build 42) as non-host / follower. B first joined as a guest, was approved, then left; B then rejoined with its own account. **Individual device:** B's live view and Final Leaderboard showed no ghost row. **Pass-the-Phone + follower:** same. Observation: a 1–2 s "network problem, reconnecting" message in the Individual device game, which cleared itself; the game continued normally |
| P3 | **PASS** (deviation) | `Apple-2` on B: lobby, join + approve, 2 rounds, Final Leaderboard, Re-match, "Lobby deleted" — all PASS. **Deviation:** Store shows "Single Month · Free month used — you continue on the free Basic plan" with a greyed-out **Used** button, not an available free month. Apple-2's free month was consumed when the account was prepared. Not blocking: 1.0.1 has no IAP attached and Store shows no dead button and no error |
| P4 | **PASS** | Hints on B: categories complete before the next starts, new clues added at the bottom, list auto-scrolls, flag reveal, 5 options with the correct one included, reveal colours |
| P5 | **PASS** | YouTube clip played; the QuizVibe end logo replaced the player after the clip; the reveal showed the correct year (Rich Girl — Gwen Stefani, 2004) |
| P7 | **PASS** | Deleted the step 10 test account. Before 2 tombstones / 63 users / 20 profiles; after 3 / 62 / 19. Re-registering with the same email + Player Name was blocked and the counts stayed the same |
| P8 | **PASS** via step 10 | New PROD account: branded mails, link → `email-confirmed.html`, welcome mail, Hints OFF, mature content ON (verified in step 10 part A) |
| P1 | **PASS with 2 deviations** | Prolow on A (1.0.0, with Marathon `P1 Test` 2 games, 7 tables in total) → TestFlight 42 installed over the App Store app. See the step table below |

P1 step by step:
- Step 7, session: PASS. Still logged in as Prolow, with no login prompt.
- Step 9, server settings: PASS. The Profile screen is unchanged.
- Step 10, Marathon: PASS. `P1 Test` still shows 2 games, and there are 7 tables before and after.
- Step 11, no other account's data: PASS.
- Step 12, a Single Game after the upgrade: PASS, after the workaround below.
- Step 13, profile row before/after: **not compared** (the before capture was not recorded). The row after the upgrade looks correct.

**P1 deviation 1 — Parent Control not carried over (accepted by Peter, no action).**
- **What happened:** after the upgrade, "Include mature content" was ON although Parent Control had been ON in Build 40.
- **Likely cause:** Build 40 shows Parent Control ON by default without storing it, and only Save stores it. Only a stored choice is carried over, so the account got the new default.
- **Decision:** Peter (2026-12-01) accepts mature content ON as the outcome given how few App Store users there are, and wants no further work on it.

**P1 deviation 2 — "Already in a game" right after the upgrade (known issue, release mitigation).**
- **Cause (confirmed in code and data):**
  - The one-time storage transition deletes Build 40's own-lobby list (`@quizvibe/ownLobbyLedger/v1` is in `LEGACY_EXACT`) without carrying it over.
  - The account's leftover row on the same phone is therefore treated as another device's. For Prolow this was `QK30LL`: host, game started, `has_left = false`, expiring 2026-12-02 10:03 UTC.
  - The result is a hard block.
- **Impact:** a 1.0.0 user who upgrades while such a row exists (less than 24 h old, e.g. the app was closed on the Final Leaderboard) cannot start or join a game for up to 24 h.
- **Workaround:** log out and back in. That clears the rows, and P1 step 12 passed after it.
- **Fix:** keeping the list in the transition needs a new build — it can't go via OTA, because the transition runs on 1.0.1's first launch. It is in the backlog.
- **Release-day mitigation (proposed by Peter, needs his go at the time):** right after the manual release, and once more 1–2 days later, mark the leftover rows of finished games as left.
  ```sql
  -- preview (read-only)
  select count(*) from public.lobby_players lp
  join public.rooms r on r.code = lp.room_code
  where not lp.has_left and lp.user_id is not null
    and r.game_started and r.created_at < now() - interval '1 hour';
  -- cleanup (after the preview + Peter's go)
  update public.lobby_players lp set has_left = true
  from public.rooms r
  where r.code = lp.room_code and not lp.has_left and lp.user_id is not null
    and r.game_started and r.created_at < now() - interval '1 hour';
  ```
  - Only target rooms that started more than 1 h ago, so live Build 40 games are not shown as "left".
  - Users who play on Build 40 after the cleanup and upgrade later can still be blocked for up to 24 h. A recurring cron would close that gap, but it is a separate decision.

**Step 13 result (2026-12-01): PASS. Multiplayer v2 is ON in PROD.**
1. **Review:**
   - Build 42 reads `feature_gates` only at app start, so phones that are already open need a full restart.
   - Each room captures the flag at creation in `rooms.multiplayer_v2` and never changes model during its lifetime.
   - Build 40 never reads the gate, so it keeps creating legacy rooms and its games are unaffected.
   - Rooms created by Build 42 are now v2. A Build 40 player entering such a code is rejected by 0070 (`update_required`), which is intended and checked in P6.
2. **Capture at 10:29:51 UTC:**
   - `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": false}` (last changed by 0062 at 07:24:39);
   - 2 active rooms, 1 game in progress, 2 active players;
   - 0 v2 rooms.
3. **Activation:** `jsonb_set(value, '{multiplayerV2}', 'true')` on the `feature_gates` row.
4. **Verification:**
   - `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": true}`;
   - `updated_at` 10:30:28 UTC;
   - 0 v2 rooms, so no existing room was converted;
   - the 2 active rooms are still legacy.
5. **Rollback** (takes effect at each phone's next app start; v2 rooms created in between expire within 24 h; no data to restore):
   ```sql
   update public.app_config
      set value = jsonb_set(value, '{multiplayerV2}', 'false'::jsonb), updated_at = now()
    where key = 'feature_gates';
   ```

**Step 14 result (2026-12-01, multiplayerV2 ON): PASS.**

Phone A was reinstalled from the App Store (1.0.0) first, so the order was changed: Part 3 → A upgraded to TestFlight 42 → Parts 1–2 → final P3.

| Part | Result |
|---|---|
| P6 Part 3 — Build 40 vs v2 | **PASS**. B (Build 42, restarted) showed 1 by 1 / All at Once. A (Build 40) could not join B's v2 room: it stayed on its own view and did not appear for the host. When A (Build 40) hosted a legacy room, B joined and played normally |
| P6 Part 1 — All at Once | **PASS**. Both Build 42 phones: device step at join ("On my own device"), approve, 2 rounds, Final Leaderboard, Re-match |
| P6 Part 2 — 1 by 1 | **PASS**. Host-device guest plus an own-device player: turns, watch view, Final Leaderboard |
| Final smoke P3 | **PASS**, run with **Apple-1** instead of Apple-2. All four of Apple-2's daily host credits had already gone on today's tests (no Premium, and its free month is used). Apple-1's Store still shows the free month unclaimed (**Free**) |
| Database | `feature_gates` = `{"allAtOnce": "everyone", "multiplayerV2": true}`. 1 v2 room and 1 `device_mode` row: lobbies deleted after the tests are gone, which is expected |

**Review-account setup (Peter, already communicated to Apple):** Apple-1 has an unused free month and Apple-2 has used it. Recommendation for the review notes: host with **Apple-1**, because a free account can host 4 games per day and Re-match also uses a credit. Keep Apple-1's free month unclaimed until submission.

If PITR is not enabled: the targeted rollback above remains the primary plan; the daily backup (up to 24 h of data loss) is the fallback; a full logical dump (`supabase db dump` / `pg_dump` with the database password, run by Peter) can be taken immediately before 0060 for an exact checkpoint.

## 9. Production TestFlight acceptance (#42 against PROD)

Run after Phase B. P1–P5, P7, P8 with `multiplayerV2` **OFF** (step 12); P6 and the final smoke after `multiplayerV2 = true` with `allAtOnce = everyone` (step 14). Destructive tests use dedicated PROD test accounts.

| # | Test | Expected |
|---|---|---|
| P1 = R6 | **Upgrade public 1.0.0 (Build 40, App Store) → production 1.0.1 (expected Build 42, TestFlight).** Phone with the App Store 1.0.0 (Build 40), logged in to a **dedicated PROD test account**, a few games played, a Parent Control choice saved. Install the production-profile TestFlight 1.0.1 (#42) over it without deleting the app. Not #41 — that build talks to STAGING | Still logged in (same account, no re-login); local history/HCP/friends/saved lobbies reset (accepted); saved Parent Control choice kept; Marathon tables + H2H intact; no other account's data |
| P2 | Ghost-player regression in **legacy** rooms (`multiplayerV2` OFF): an approved guest joins and leaves before Start; play a **legacy Individual device** game and a **legacy Pass-the-Phone** game with a follower | Non-host (Individual device) and follower (Pass-the-Phone) live + Final Leaderboard show only real participants |
| P3 | Smoke as `Apple-2` (review account): create lobby → join from second phone → approve → play → Re-match → Store shows the free month | Works end to end against PROD |
| P4 | Hints question on #42 | Category-complete reveal, clues append at the bottom |
| P5 | YouTube clip plays with own wrapper (B1) | Plays, ends with QuizVibe logo |
| P6 | After `multiplayerV2 = true` + `allAtOnce = everyone`: two-device 1 by 1 and All at Once games; a Build 40 phone tries to join a v2 room | v2 flow works; Build 40 device can't join the v2 room |
| P7 | Delete a **dedicated PROD test account** | Tombstone row; re-registration with the same email/name blocked |
| P8 | Register a new **dedicated PROD test account** (after step 10) | Confirmation mail with the new branding arrives, link confirms and lands on `email-confirmed.html`; welcome mail arrives with the new logo; Hints off by default; mature content on |

## 10. App Store submission checklist

Upload vs submission: the EAS `--auto-submit` step only uploads #42 to App Store Connect / TestFlight. Submission for App Review is the manual "Add for Review" → "Submit" in App Store Connect, after Phase C.

- [x] B1 resolved (EAS production env, 2026-11-27)
- [x] #42 built with production env (log verified) and uploaded to App Store Connect (2026-11-27; TestFlight processing by Apple)
- [ ] Phase A–C done and verified (section 8 steps 1–14)
- [ ] Section 9 P1–P8 pass
- [ ] Version 1.0.1, build **#42** selected (not #41)
- [ ] What's New text (UI + Multiplayer)
- [ ] New 1.0.1 screenshots uploaded and verified against #42 (section 12.2)
- [x] Email templates in PROD updated and verified (section 12.1) before P8 — 2026-12-01, step 10
- [ ] App Review Information: contact, `Apple-2` credentials, notes describing the two-device test (Apple-1 + Apple-2), All at Once vs 1 by 1
- [ ] **No IAP attached**, no paid features in the build (`pkg_sub_monthly` stays for 2.0.0)
- [ ] **Privacy declarations reviewed for 1.0.1** (not assumed unchanged): data types collected (incl. the deleted-account block — a one-way hash of the email + Player Name kept 12 months), purposes, linking to identity, third parties (Supabase, RevenueCat, YouTube, Spotify link-out), privacy policy URL current
- [ ] **Age rating reviewed for 1.0.1** (not assumed unchanged): theme-specific questions can be enabled by free users; mature content is ON by default for accounts without a saved choice and can be turned off; YouTube/film content; no user-generated content or chat
- [ ] Account deletion in-app ✅ (5.1.1(v))
- [ ] Manual release, Phased Release OFF
- [ ] After release: steps 17–22

## 11. GitHub Pages publication at the master merge (step 4a)

Pushing `master` triggers a GitHub Pages build (legacy, `master:/docs`, CNAME `quizvibe.se`). That is why the merge waits until 0060 is live (Peter 2026-11-27). The merge publishes:
- new site layout and CSS (`docs/_layouts/default.html`, `docs/assets/css/quizvibe.css`, brand assets incl. `quizvibe-logo-email.png`);
- redesigned `docs/email-confirmed.html` (the post-confirmation landing page);
- `docs/legal/privacy.md`: the new retention row for the **deleted-account block** (12 months), accurate once 0060 is live.

No GitHub Actions workflow runs on a push to master.

**Live today (checked 2026-11-27):** `/email-confirmed.html` 200 (old version), `/legal/privacy` 301 (redirect), `/assets/brand/quizvibe-logo-email.png` **404**, `/assets/css/quizvibe.css` **404** — the new assets only exist after the merge.

### email-confirmed.html — Build 40 / Build 42 compatibility
- Both builds send the same `emailRedirectTo: 'https://quizvibe.se/email-confirmed.html'` (verified in `b6d08cc` and HEAD), and resent links land on the Site URL homepage in both.
- The page is static (no script, no token handling): Supabase verifies the link server-side and only then redirects. Nothing on the page depends on the app build, so a page change can't break confirmation for either build.
- Still verify after publishing: confirm one signup created from Build 40 and one from Build 42 → both land on the new page, it renders on iPhone Safari, and the account can log in.

### After the Pages build (step 4a verify)
- Pages build status `built`, no errors.
- On iPhone Safari and desktop: `/`, `/legal/privacy` (shows the 12-month row), `/legal/terms`, `/legal/` index, `/email-confirmed.html`, `/assets/brand/quizvibe-logo-email.png` (200), `/assets/css/quizvibe.css` (200); CNAME still `quizvibe.se`, HTTPS valid; no broken links in the footer/legal navigation.
- The App Store "Privacy Policy URL" and the app's in-app legal links still resolve.

**Step 4a result (2026-11-30).**

The push was `git push origin 9bcbd1b…:refs/heads/master`, a fast-forward only. Before it, `origin/master` was `0c5c667` and the last Pages build was `built 0c5c667`; the new CSS and logo returned 404. Exactly the 8 expected `docs/` files were published. No workflow runs on a master push. Local master was fast-forwarded to `9bcbd1b` without a checkout switch.

Pages: `built 9bcbd1b`, 18:22:50 UTC, no error, 36 s.

| Check (desktop, curl) | Result |
|---|---|
| `/` | 200 (references the new CSS + mark) |
| `/legal/` | 200 |
| `/legal/privacy/` | 200, shows the 12-month deleted-account row |
| `/legal/terms/` | 200 |
| `/email-confirmed.html` | 200 |
| `/assets/brand/quizvibe-logo-email.png` | 200, `image/png` |
| `/assets/css/quizvibe.css` | 200, `text/css` |
| `/CNAME` | 200 |
| HTTPS | certificate valid (`ssl_verify=0`); `http://` redirects 301 to `https://` |
| Footer and legal links (`/about/`, `/contact/`, `/support/`, relative legal links) | all 200 |
| In-app URLs (`/legal/privacy/`, `/legal/terms/`, `/email-confirmed.html`) | 200 |
| `/legal/privacy` without a trailing slash (App Store Privacy URL form) | 301 to `/legal/privacy/` |

**Manual checks by Peter (2026-11-30):**
- ✅ quizvibe.se renders with the new layout.
  - Found: broken relative links on About, Contact and Support (pre-existing, not from this push). Fixed on the branch in `e8d0f4c`; it publishes only when cherry-picked onto master, on Peter's go.
- ✅ A new signup lands on the new `email-confirmed.html`.
  - Builds used: the DEV build and TestFlight Build 42 (Peter 2026-12-01). The App Store Build 40 registration is verified in step 6.

## 12. Mandatory release preparation (added 2026-11-27)

Neither activity blocks tagging or Build #42. Dependencies: 12.1 needs the master merge (step 4a) for the hosted logo and must be in PROD before P8; 12.2 must be done before App Review submission (step 15). No PROD or App Store Connect change without separate approval.

### 12.1 Email branding
Inventory (verify the dashboard list on both projects — the repo only holds some of them):

| Email | Source | Used by the app | Status |
|---|---|---|---|
| Confirm signup | Supabase dashboard template; repo `supabase/email-templates/confirm-signup.html` | Register, Resend link (email + Player Name via `resend-by-name`) | Repo version branded; **live = dashboard copy, must be pasted** |
| Reset password | Dashboard template; repo `supabase/email-templates/reset-password.html` | Forgot password (6-digit code, `verifyOtp` type `recovery`) | Repo version branded, tagline updated 2026-11-27; paste into dashboard |
| Change email address | Dashboard template only | Not triggered by the app (no `updateUser({ email })`) | Default Supabase template; brand it for consistency |
| Magic link, Invite user, Reauthentication | Dashboard templates only | Not used by the app | Default; brand or leave, but list as reviewed |
| Welcome mail | Edge Function `send-welcome-email` (HTML inline) | DB trigger 0049 after confirmation | Branded in repo, tagline updated 2026-11-27; deploy = redeploy the function (compare deployed code first) |

**Technical dependencies found:**
- All branded mails load `https://quizvibe.se/assets/brand/quizvibe-logo-email.png`, which is **404 until the master merge** (step 4a). Before that, a test mail shows a broken image.
- ✅ The PNG was re-rendered from the v2 logo (same file name, canvas 360×297, transparent) and committed in `b57fa17` before tagging; the site mark and the `email-confirmed.html` logo were also moved to v2. The merge publishes them.

Procedure:
1. ✅ Logo re-rendered and approved (`b57fa17`); taglines in reset password + welcome email set to "Play your way. Anytime. Anywhere." (text only). Remaining steps: checklist Part C (E3a–E6).
2. STAGING (any time): paste the templates into STAGING Auth → Emails → Templates; brand Change email and the unused ones; redeploy `send-welcome-email` on STAGING if changed. Check per template: the `{{ .ConfirmationURL }}` / `{{ .Token }}` / `{{ .Email }}` variables are byte-identical to the current working templates, the subject line, plain wording.
3. STAGING functional test on a phone (not desktop — link scanners consume tokens): signup → confirm link works → lands on `email-confirmed.html` → login; Resend link (email + Player Name); reset password code works; welcome mail arrives. Logo rendering can only be checked after step 4a.
4. After step 4a: re-check logo rendering in Apple Mail, Gmail (app + web) and Outlook on STAGING mails.
5. PROD (separate approval, step 10): paste the same templates into PROD; redeploy `send-welcome-email` on PROD if changed (Verify JWT OFF, check the Code tab); verify with a dedicated PROD test account. Must be done **before P8**.

### 12.2 App Store Connect screenshots
1. Shot list (6.9" required): Home with the new branding; Game Lobby (Game Mode 1 by 1 / All at Once, players with device icons); Get Ready; a question (YouTube Year and Hints with the new reveal); Final Leaderboard / Game Summary; Profile or Store. Show multiplayer with two or more players.
2. Capture on STAGING TestFlight #41 with the latest preview OTA (`5b056fd2`), using test accounts and neutral names; no STAGING-specific text visible.
3. Verify against the final production build #42: same UI, no differences in the captured screens; retake any screen that differs.
4. Upload to App Store Connect (separate approval) and replace all screenshots showing the previous UI, before step 15.

## 13. Final Email Readiness Review (2026-11-27)

Review only. Nothing below has been applied to PROD.

### 13.1 Changes made during the email work

| Area | Change | Local | Committed + pushed | STAGING | Physically verified |
|---|---|---|---|---|---|
| Email logo `docs/assets/brand/quizvibe-logo-email.png` | Re-rendered from the v2 logo, same URL, same 360×297 transparent canvas | ✅ | ✅ `b57fa17` | n/a (hosted by GitHub Pages; live only after the master merge) | Local preview only — real emails show a broken image (404) |
| Website `quizvibe-mark.svg`, `quizvibe-logo.svg` | v1 → v2 (header + favicon, `email-confirmed.html`) | ✅ | ✅ `b57fa17` | n/a | Local preview only |
| `supabase/email-templates/reset-password.html` | Tagline → "Play your way. Anytime. Anywhere." (1 line) | ✅ | ✅ `c03e069` | ✅ dashboard template, 1 line edited | ✅ Gmail iPhone |
| `supabase/email-templates/confirm-signup.html` | None in the repo (already had the new tagline since 2026-11-05) | — | — | ✅ dashboard template replaced (was the 2026-10-20 version) | ✅ Gmail iPhone, Gmail web, Outlook desktop |
| Edge Function `send-welcome-email` | Tagline line only | ✅ | ✅ `c03e069` | ✅ deployed via dashboard (1 line), Verify JWT OFF | ✅ Gmail iPhone/web, Outlook desktop |
| Other Supabase Auth settings (SMTP, OTP length, redirect URLs, rate limits) | None | — | — | none | — |
| Database / migrations | None | — | — | none | — |
| Mobile app code | None | — | — | — | — |
| Dependencies, env vars, secrets | None in this work (the only env change today was B1, EAS production `EXPO_PUBLIC_YT_OWN_WRAPPER=1`) | — | — | Edge Function secrets untouched | — |

### 13.2 Email acceptance tests (STAGING, 2026-11-27)

| Test | Result | Evidence |
|---|---|---|
| New account registration | **PASS** | Pappa-100 (Gmail), Proflow-100 (Outlook) |
| Signup confirmation email | **PASS** | New tagline, navy/gold layout; logo missing (expected) |
| Confirmation link + landing page | **PASS** | Link `…/auth/v1/verify?…&type=signup&redirect_to=https://quizvibe.se/email-confirmed.html`; lands on the **old** landing page (accepted until the merge) |
| Account activation + login | **PASS** | Logged in after confirmation |
| Welcome email | **PASS** | New tagline; renders correctly as the first mail in a thread (Gmail thread dimming noted, 13.3) |
| Correct Player Name in welcome email | **PASS** | "Hi Pappa-100,", "Hi Proflow-100," |
| Forgot password email | **PASS** | New tagline, 8-digit code |
| Reset code | **PASS** (2nd attempt) | First code was valid but the new password equalled the old one → 422; re-use → 403 (existing app behaviour, known limitation in section 5) |
| Login with the new password | **PASS** | Logged in as Pappa-100 after the reset |
| Old password rejected after reset | **NOT RUN** | |
| Resend confirmation (email) | **NOT RUN** | |
| Resend confirmation (Player Name, `resend-by-name`) | **NOT RUN** | |
| Change email / Magic link / Invite / Reauthentication templates | **N/A** | Not used by the app; dashboard templates not branded |
| Logo rendering in real emails | **DEFERRED** | Needs the master merge (E5, E5a) |
| Apple Mail rendering | **NOT RUN** | E5a |
| PROD emails | **DEFERRED** | 13.6 |

### 13.3 Branding

| Element | Real emails (STAGING) | Local preview only |
|---|---|---|
| v2 logo | ❌ not visible (404 until the master merge) | ✅ email PNG, site header, `email-confirmed.html` |
| "Play your way. Anytime. Anywhere." | ✅ confirm, welcome, reset | ✅ |
| "Music. Film/TV. Memories." | n/a in emails (by decision) | ✅ new `email-confirmed.html` (the live page is the old one until the merge) |
| Navy/gold scheme | ✅ all three | ✅ |
| Typography / layout | ✅ Gmail; ✅ Outlook with caveats | ✅ |

Observed client quirks (not template defects, no change made):
- **Gmail thread:** a second welcome mail in the same thread showed the tagline and alt text dimmed and the body behind "•••"; the first mail in the thread and fresh threads render correctly. The header HTML is identical in the confirm and welcome mails.
- **Outlook desktop:** the gold button renders as highlighted text (purple on orange) and card corners are square; the link works. Existing since 2026-10-20; optional bulletproof-button polish, needs approval.

Remaining dependencies: master merge (step 4a) → GitHub Pages → `quizvibe-logo-email.png` returns 200 → logo in all emails; the new `email-confirmed.html` and the v2 site mark go live at the same time.

### 13.4 Security and authentication integrity

| Check | Result |
|---|---|
| Auth links/tokens | ✅ `{{ .ConfirmationURL }}` ×3 in confirm, `{{ .Token }}` ×1 in reset, unchanged; confirmation link and reset code worked |
| Password recovery | ✅ unchanged: code only (no link in the reset mail), single use (a used code returns 403), verified via `verifyOtp` type `recovery` |
| Secrets in GitHub | ✅ none: lines added since `ec13101` scanned for keys/tokens/JWTs — no hits; `.env` and `.secrets/` are git-ignored and untracked |
| Edge Function auth / JWT | ✅ `send-welcome-email` Verify JWT OFF (unchanged, by design); deployed STAGING code was byte-identical to the repo apart from the tagline |
| Unauthorised sending | ✅ the function returns 401 unless `x-webhook-secret` equals `WELCOME_HOOK_SECRET`; only the DB trigger holds it (Vault `welcome_email_secret`) |
| Duplicate welcome mails | ✅ trigger 0049 fires only when `email_confirmed_at` goes NULL → set, once per account; trigger unchanged. The two welcome mails in the Gmail thread came from two different accounts (Pappa, Pappa-100) |
| STAGING / PROD separation | ✅ all dashboard work in `quizvibe-staging` (`tottbiuikbdarsjlpxwn`), checked in each screenshot |
| PROD changes | ✅ none |

Remaining concerns (not fixed, low, existing): the welcome function inserts `playerName` into HTML without escaping (input is constrained by the Player Name format at signup); the webhook secret comparison is not constant-time. Backlog.

### 13.5 Repository and release source

| Item | State |
|---|---|
| Branch / HEAD | `fix/auth-session-integrity`; HEAD = the commit that adds this section (local = remote); clean tree; no `v1.0.1` tag; master `0c5c667` |
| Changes since `c03e069` | `testing/build41-release-checklists.md`, `testing/build41-release-readiness.md`, `CLAUDE.md` only |
| Changes since `ec13101` (non-documentation) | `docs/assets/brand/*` (3 files), `supabase/email-templates/reset-password.html`, `supabase/functions/send-welcome-email/index.ts` — **no mobile app code** |
| Native fingerprint | `32682a4fbe103e5a00a729c3a53f0b033a4d225f` = TestFlight #41 runtime |
| Automated tests | 700 passed / 3 skipped still applicable — no code under test changed |
| Extra regression tests | None needed for the app; email behaviour is covered by 13.2 and the PROD steps in 13.6 |

### 13.6 PROD email activities (order; each needs approval)

Prerequisites: step 4 (0060 + `delete-account`) verified → step 4a (master merge, Pages `built`).

| Step | Action | Verify | Rollback |
|---|---|---|---|
| E-P1 | `https://quizvibe.se/assets/brand/quizvibe-logo-email.png` returns 200 and shows the v2 logo; new `email-confirmed.html` live | browser, iPhone Safari | revert the docs change on master (only if broken) |
| E-P2 | PROD (`QuizVibe`, `pyndqehlebtxochwpwex`), read-only: copy the current Confirm signup + Reset password bodies and the deployed `send-welcome-email` code into a local backup; compare the function with the repo at `v1.0.1`; check `WELCOME_HOOK_SECRET` and `RESEND_API_KEY` exist (names only) and Vault `welcome_email_url` / `welcome_email_secret` exist; note the Email OTP length | differences limited to the tagline | — |
| E-P3 | Confirm signup template: paste `confirm-signup.html` (without the comment header); subject unchanged | 3× `{{ .ConfirmationURL }}` | paste the E-P2 backup |
| E-P4 | Reset password template: tagline line only (or full paste); subject unchanged | 1× `{{ .Token }}`, no `ConfirmationURL` | paste the E-P2 backup |
| E-P5 | `send-welcome-email`: tagline line, Deploy; Verify JWT stays OFF; secrets untouched | Code tab shows the new line after reload | redeploy the E-P2 backup code |
| E-P6 | Dedicated PROD test account on a fresh address (= P8): confirmation mail, link → new `email-confirmed.html`, login, welcome mail with the Player Name, reset code (new password ≠ old), login with the new password, old password rejected; Resend link once (email and Player Name) | all PASS; logo visible | E-P3–E-P5 rollbacks |
| E-P7 | Rendering of received mails: Apple Mail (iPhone), Gmail (app + web), Outlook | logo sharp and not stretched, tagline readable | — |

Optional, separately approved: Outlook bulletproof button; branding the unused dashboard templates.

### 13.7 Verdict

- **Release tag: GO.** No app code change since `ec13101`, fingerprint = #41, clean tree, branch pushed. The email work only touched `docs/`, one template and one Edge Function, none of which are part of the app build.
- **Production Build 42: GO** (after the tag), per sections 6.2 and 7.
- **Blockers:** none.
- **Accepted limitations:** logo missing in emails until the master merge; old landing page until the merge; Gmail thread dimming; Outlook button rendering; reset-password reuse message (Build 42 backlog); dashboard-only templates unbranded; PROD templates and function still old until 13.6.
- **Deferred production verification:** 13.6 E-P1–E-P7, E5a, and the NOT RUN items in 13.2 (resend link, old password rejected, Apple Mail), run in E-P6/E-P7.
- **Recommended next step:** create the annotated `v1.0.1` tag on the release branch HEAD (the commit that adds this review), then Production Build 42 from a clean checkout of the tag with `--auto-submit` (upload only).

## 14. 2.0.0 planning — free Premium campaign expiry (verified against the code 2026-11-27)

Current PROD config (kept unchanged, Peter 2026-11-27): `free_premium_promo = {"enabled": true, "until": "2026-12-31T22:59:59Z"}` (= 23:59:59 Swedish time), `paid_subscription = {"enabled": false}`.

| Question | Answer |
|---|---|
| Active free months at expiry | **Unaffected (grandfathered).** A free month is a server row in `premium_grants` with `premium_until = claim + 1 calendar month`; the app reads only that date (`hasActiveFreePremium`), never the campaign end. A month claimed at 23:59 on 31 Dec runs until 31 Jan 2027. Store shows "Your Premium is active until …". When the month ends, Premium disappears at the next screen focus (Max 12 → 4 players, rounds → 4, packages cleared); nothing runs on the server and the rows stay as history. |
| New registrations after expiry | Registration itself is unaffected. Store shows **no Free card**; with `paid_subscription.enabled = false` and vouchers disabled (`VOUCHER_ENABLED = false`) it shows **no purchase option at all** — only the feature list and Restore Purchases. New users get the free tier (4 host games/day). |
| Users staying on 1.0.1 (or 1.0.0) | Same behaviour as above: 1.0.0 and 1.0.1 read the same `app_config` rows with the same logic. **Risk for 2.0.0:** `paid_subscription.enabled = true` is global, so 1.0.0/1.0.1 would also show the 79 kr card and could start a purchase — builds without the RevenueCat account-switch protection. Decide in 2.0.0: a new config key that only 2.0.0 reads, or a forced update (`min_supported_build` = 2.0.0's build) before enabling paid. |
| OTA needed if 2.0.0 is delayed? | **No.** Every device that has read `app_config` once (signing in requires network) uses the database `until` and ignores the baked `OFFER_BACKSTOP_UNTIL`. Extending is one approved SQL update of `free_premium_promo.until`; it takes effect at each device's next app start. The baked date only applies to a device that has never reached Supabase. (Earlier notes saying "later than 2026-12-31 requires an OTA" were wrong.) |

Additional finding: `claim_free_month` does **not** check the campaign window on the server — only the app hides the Free card. A modified client could still claim one month per account after expiry (one per account forever; delete + re-register is blocked by 0060). Low risk; add a server-side window check in 2.0.0.
