# QuizVibe 1.0.1 — Final Release Candidate plan (Phase D, rev 3, 2026-12-01)

> **Rev 3 (Peter 2026-12-01): splash screen added to scope; build numbers shifted.**
> - At G6 Step 2, Build 43 showed the **old blue mark on the launch screen** (`assets/images/splash-icon.png` was never part of the icon work). Peter approved an updated splash from Brand Master v2, matching Icon A: mark 600 px high, centred on a transparent 1024 × 1024 PNG, shown 200 pt wide on the existing navy `#0B1220`. Only the image file changes — no code, no config.
> - **Build 43** (`rc/1.0.1-build43-staging` → `8fb0ef3`, EAS `331bb83f`, runtime `1b3477aa…`) = **superseded STAGING candidate**. It stays on TestFlight but is never selected; its tag stays as history.
> - **Build 44** = new **STAGING** release candidate, tag `rc/1.0.1-build44-staging`. The runtime fingerprint changes again (the splash image is part of it) and is recorded at implementation.
> - **Build 45** = intended **PRODUCTION** release candidate, tag `v1.0.1-build45` (same commit as Build 44).
> - **G6 restarts on Build 44.** Results recorded on 43 (setup check, U6) are history only.
> - **Forced update:** `min_supported_build = {"ios": 45}`, i.e. the actual public build number (step 19). STAGING gate tests R11b/R11e use 46 (blocks 44) and 44 (not blocked).
> - Sections G2–G5 below are kept as written (history for Build 43).

**Status: G1 APPROVED (Peter 2026-12-01).** Nothing else has been executed. Every later step marked **GATE** needs Peter's explicit go.

**G1 decisions:** STAGING TestFlight = Build **43**, PRODUCTION final RC = Build **44**. In scope: the 7 slider + Generic Filter commits, Focused Input View, `5f329a0` (Forgot password reachable without first entering a name or email), the ledger fix (rev 2 rule, section 3.2), and the new app icon (confirmed; Peter approves its final look from a preview before `assets/images/icon.png` is replaced). Safeguards unchanged: Build 42 + `v1.0.1` kept as fallback, production OTA `e80008e0` untouched, no migrations, step 16a SQL never run, `multiplayerV2 = true`, `allAtOnce = everyone`.

Build 42 (`v1.0.1` = `9bcbd1b`, EAS `638dc7a6`, runtime `32682a4`) stays the verified PROD baseline and the fallback candidate until the new production build passes its acceptance tests.

## 1. Exact scope

| Included | Source |
|---|---|
| Everything in Build 42 | tag `v1.0.1` (`9bcbd1b`) |
| Era slider touch + scroll lock (5 commits) | `7e8d95f`, `40cc363`, `14dcbc6`, `c8384f8`, `ef271f6` — already on `fix/auth-session-integrity` |
| Generic Filter in Lobby + Profile (2 commits) | `03d714f`, `a4d6ab9` — already on the branch |
| Focused Input View, phases 1–4 (7 commits) | `feat/focused-input`: `273b3b3`, `defbb8e`, `5f329a0`, `2895c1d`, `acd985c`, `eade73e`, `ab58c4e` |
| Permanent "Already in a game" upgrade fix | new commit(s), section 3 |
| New app icon (confirmed in scope 2026-12-01) | new commit, `assets/images/icon.png` |

`5f329a0` ("Login: Forgot link tappable before a name/email is entered") sits inside the Focused Input branch. **Confirmed in scope at G1.**

**Excluded:** Parent Control carry-over (accepted deviation), the rejoin join-popup bug, anything payment-related, new features or unrelated UX work, the iOS 27 SDK upgrade, splash screen changes (unless Peter adds them at G1).

**Database changes: none.** The ledger fix is client-only. It reads columns the client can already read (`lobby_players.updated_at` on its own rows, `rooms.expires_at`). No migration, no Edge Function, no email change, no `app_config` change before step 19 (`min_supported_build`).

## 2. Git and release consolidation

### 2.1 Current state (verified 2026-12-01)

- Every local branch equals its `origin` branch (no ahead/behind). Tags `v1.0.1` (tag object `1f1f6ad` → `9bcbd1b`) and `rc/1.0.1-build41-staging` (→ `4b113e7`) exist on origin.
- `feat/focused-input` is branched from `a4d6ab9` (Generic Filter), so it already contains the 7 post-tag commits.
- After `a4d6ab9`, the release branch has 19 commits that touch only documentation and rollback files: `CLAUDE.md`, `docs/about|contact|support.md` (the website fix), `supabase/MIGRATIONS.md`, `supabase/rollback/*`, `testing/*`. **No app code.**
- After `a4d6ab9`, the Focused Input branch touches only app code: `app/index.tsx`, `src/components/FocusedInputView.tsx`, `src/hooks/usePlayerNameDraft.ts`, `src/hooks/useRoomCodeDraft.ts`, `src/screens/LobbyScreen.tsx`, `src/screens/ProfileScreen.tsx`.
- The two sides change disjoint files. `git merge-tree --write-tree fix/auth-session-integrity feat/focused-input` → **clean, no conflicts** (tree `2185065`).
- master = `e4525a1` = `v1.0.1` + the website cherry-pick. Its `docs/about|contact|support.md` are identical to the release branch's (0-line diff).

### 2.2 Proposed strategy (GATE G2)

1. On `fix/auth-session-integrity` (it already carries all docs and rollback history): `git merge --no-ff feat/focused-input` with message "Merge Focused Input View into 1.0.1 final RC". One merge commit, no cherry-picks, no duplicate commits, no rebase, history of both branches preserved.
2. Ledger fix as its own commit(s) with tests (section 3).
3. Icon as its own commit (only `assets/images/icon.png`; plus `splash-icon.png` only if Peter extends the scope).
4. Push the branch (backup), as before.
5. Tags (annotated, never moved, never deleted):
   - `rc/1.0.1-build44-staging` → source of the STAGING TestFlight build;
   - `v1.0.1-build45` → source of the PRODUCTION build. **The same commit as the staging tag** if no code changes after the STAGING round. If a fix is needed, a new staging build + a new staging tag come first; the production tag always points at a commit that passed STAGING.
6. `v1.0.1` stays at `9bcbd1b` = Build 42. A short note goes into the readiness doc: "`v1.0.1` = build 42 (fallback); `v1.0.1-build45` = submitted build".
7. **master after release** (separate gate, step 23 in section 6): master is not an ancestor of the branch (it holds the cherry-pick), so fast-forward is impossible. `git merge --no-ff v1.0.1-build45` into master. The docs content is identical, so the merge is conflict-free and adds no website change. Verify `git diff v1.0.1-build45 master` is empty. New traceability rule: `git diff --stat v1.0.1-build45 master -- . ':!docs'` stays empty until the next release tag. Pages rebuilds but publishes nothing new.

Alternative (not recommended): a new branch `release/1.0.1-final` from the release branch HEAD. It adds a branch name without adding safety; the release branch already is the 1.0.1 line.

Never: force-push, branch deletion, moving `v1.0.1`, merging `test/*` or `release/build40-update-gate`.

## 3. Permanent "Already in a game" upgrade fix

### 3.1 Root cause (verified in code)

- Build 40 wrote the device ledger to `@quizvibe/ownLobbyLedger/v1`, a JSON array of `"<ROOMCODE>:<playerId>"`. Same format as today (`eb819c0`, in Build 40).
- `storageTransition.ts` lists that key in `LEGACY_EXACT`, so the first 1.0.1 start deletes it.
- `checkActiveElsewhere` (activeLobbyGuard.ts) treats every active own-account row that isn't in the ledger as "another device" → hard block. The phone's own leftover Build 40 rows (has_left = false, room < 24 h old) therefore block the account until logout or room expiry.

### 3.2 Proposed fix (GATE G3)

**A. Transition: preserve, don't migrate into the trusted ledger.** In `planTransition`:
- read `@quizvibe/ownLobbyLedger/v1` (add it to the transition's source keys);
- parse defensively: array of strings, each matching `^[A-Z0-9]{6}:[^:]{1,64}$`, max 200 entries; anything else → nothing preserved;
- write `envKeyFor(ref, 'legacyOwnLobbyLedger')` = `{ "keys": [...], "migratedAt": "<ISO>" }`;
- the legacy key is still deleted afterwards (writes before deletes, marker last — unchanged order).

The entries go into a **separate, bounded** key, not into the normal ledger, because they come without project or account information (the TestFlight and App Store builds share one app container).

**B. Guard: legacy entries count as own only under strict conditions (rev 2).** In `checkActiveElsewhere`, a membership not in the normal ledger counts as own if ALL of these hold:
0. **it is a HOST row** (`is_host = true`). Non-host legacy rows always stay foreign — see 3.3a;
1. its key is in `legacyOwnLobbyLedger.keys`;
2. now < `migratedAt` + 24 h (rooms expire after 24 h; afterwards the set is dead, and it is deleted on first read after expiry);
3. the room existed before the migration: `rooms.expires_at − 24 h ≤ migratedAt`. `expires_at` is set once by the creating device in `registerActiveRoom` (its clock + 24 h, same in Build 40) and never extended, so for a Build 40 host row both sides come from the same phone's clock;
4. nothing wrote the row after the migration: `lobby_players.updated_at ≤ migratedAt` (add `updated_at` to the finder's select; the 0003 `touch_updated_at` trigger bumps it on every write).

If one condition fails → the membership stays **foreign** and the hard block applies exactly as today. Matching own rows go through the existing silent reclaim (`leaveOtherActiveMemberships`), identical to today's own-row path.

**C. Lifecycle.** `clearOwnMemberships()` (logout) also removes `legacyOwnLobbyLedger`. No other code reads it.

### 3.3 Why this meets the requirements

| Requirement | How |
|---|---|
| Account isolation | The guard only ever sees rows where `user_id = auth.uid()`. A legacy entry from account A can never match account B's rows. Logout clears the set |
| Session integrity | No session, auth or profile code changes. The transition still never touches `sb-*` keys of the current/PROD project |
| STAGING/PROD separation | Stored under the env key of the running project. A legacy entry that came from the other project can only match if the same account owns an active row with the same 6-character code and player id in this project, created before the upgrade and untouched since — practically impossible, and limited to 24 h |
| Never treat another device's lobby as own | Conditions 3 + 4: a room created after the upgrade, or any row written since the upgrade (another device joining, rejoining or playing it), stays foreign |
| Never interfere with another device's ongoing game | Same conditions; reclaim only touches rows the phone itself created on Build 40 that nobody has written to since. The Build 40 process ended at the upgrade, so those games can't continue on this phone |
| No reintroduced auth/storage bugs | The trusted ledger, the transition order, the protected-session rule and the degraded mode are unchanged; existing `storageTransition`, `authSessionIntegrity` and `activeLobbyGuard` tests must stay green |

### 3.3a Takeover before the upgrade (investigated 2026-12-01)

**Finding (Build 40 `LobbyScreen.tsx` `resolveJoinerId`, same logic on the current branch):** a code-only join looks up the room roster and **reuses the id of any existing non-host row with the same player name** (`!p.isHost && name matches`, `has_left` not checked). So another device of the same account can take over a non-host row that this phone created on Build 40. Nothing in the row (no device id; `updated_at` is also bumped by the room host's bulk writes) lets the upgraded phone tell its own abandoned row from one another device is now playing in. **Ownership of a legacy non-host row cannot be established safely.**

**Host rows can't be taken over:**
- `resolveJoinerId` skips host rows;
- joining your own hosted lobby by code is refused ("User already exists in the lobby", `isOwnLobby`);
- the host row is written only by the device that created the room (re-match lobbies create a new room with a new host row on the hosting device).

**Rule (per Peter's instruction):** legacy entries are trusted only for host rows (condition 0). Non-host legacy rows keep the existing protection: they stay foreign and give "Already in a game" as today. The guard never writes to them.

**What remains unfixed:** a phone that force-quit as a **non-host** on Build 40 within 24 h of upgrading still gets the popup (workaround: log out and back in, or wait for the room to expire / its host to end it). Leftover **host** rows (the phone's own lobbies and games, the main source of the P1 symptom) are fixed.

**Residual risk:** none known for host rows. A legacy host row matches only if the same account owns the host row of that exact room code, created before the upgrade and not written since; another device can't hold that row.

### 3.4 Automated tests (new, `backend/content/test/`)

| Case | Expected |
|---|---|
| `planTransition` with a valid legacy ledger | writes `legacyOwnLobbyLedger` {keys, migratedAt}; legacy key still in deletes |
| No legacy ledger / empty / malformed / oversize / bad entries | no legacy write (or only valid entries), no crash, transition completes |
| Marker present (Build 42 → final, repeated launches) | `skipped`; nothing written or deleted; idempotent |
| Crash between write and marker → next start | completes, same result, no duplicate effects |
| Guard: legacy match, HOST row, room before + row untouched | own → silent reclaim, no popup |
| **Guard: legacy match, NON-HOST row, all other conditions met (another device took it over before the upgrade)** | **foreign → popup; `leaveOtherActiveMemberships` / `markOwnPlayerLeft` never called for it** (explicit regression test) |
| Guard: mixed set (legacy host row + legacy non-host row) | host row reclaimed, popup still shown for the non-host row |
| Guard: legacy match but room created after migration | foreign → popup |
| Guard: legacy match but row updated after migration | foreign → popup |
| Guard: legacy match after 24 h | foreign; legacy set removed |
| Guard: genuinely active on another device (no ledger match) | popup, exactly as today |
| Account switch: entries from A, B logged in | B's rows never match; logout clears the set |
| Fresh install | no legacy key → nothing preserved, guard as today |
| STAGING vs PROD ref | the set is written under the running project's env key only |

Plus: full vitest suite (baseline 700 passed / 3 skipped), app typecheck against the known baseline (50 errors at #41, no new ones), fingerprint check (section 4.3).

### 3.5 Step 16a

If the fix passes P1 on the production build: **remove step 16a entirely.** App Store users go straight from Build 40 to the new build, so the transition runs with the fix. Build 42 was never public. **The proposed cleanup SQL is never run.**

What stays covered only by the workaround ("log out and back in", or the room ending/expiring within 24 h):
- leftover **non-host** Build 40 rows (by design, 3.3a);
- internal testers who already ran Build 42 (their legacy ledger is gone).

A server-side cleanup can't tell those rows apart from live games either, so it would not be safer. 16a stays removed.

## 4. Build and runtime strategy

### 4.1 Builds (GATE G5 staging build, GATE G7 production build)

| | STAGING TestFlight | PRODUCTION |
|---|---|---|
| Profile | `staging-testflight` (extends production, EAS env `preview`, channel `preview`) | `production` (EAS env `production`, channel `production`) |
| Supabase | STAGING `tottbiuikbdarsjlpxwn` | PROD `pyndqehlebtxochwpwex` |
| Build number | **#44** (remote counter is 43 after the superseded #43; verify with `npx eas build:version:get -p ios`) | **#45** (if no rebuild was needed) |
| Version | 1.0.1 | 1.0.1 |
| Source | `rc/1.0.1-build44-staging` | `v1.0.1-build45` = the same commit |
| Command | `npx eas build --profile staging-testflight --platform ios --auto-submit-with-profile production` | `npx eas build --profile production --platform ios --auto-submit` |
| ASC | upload only, **never select for review** (talks to STAGING) | upload only; selected at submission |

Each STAGING rebuild consumes a number, so the production build may become #45 or later. Every later step (min_supported_build, review notes, ASC selection) uses the **actual** production number.

**Same code in both environments:** build both from a clean checkout of the same commit (`git switch --detach <tag>`). Afterwards check that both EAS builds record the same git commit and the same runtime version. The only differences are the EAS environment variables (Supabase URL/key, RevenueCat key) and the channel.

### 4.2 Pre-build checks (read-only)
`npx eas env:list --environment production` (and `preview`), `npx expo config --type introspect` (no `UIBackgroundModes`, icon path), `npx eas build:version:get -p ios`, check the Expo GitHub integration has no build-on-push.

### 4.3 Runtime fingerprint

- `assets/images/icon.png` is part of the iOS fingerprint → the new runtime **will differ** from `32682a4`. Focused Input, the sliders, Generic Filter and the ledger fix are JS-only.
- Compute it before building: `npx expo-updates fingerprint:generate --platform ios` on the tagged commit, record it, then confirm both #44 and #45 report exactly that value.
- Consequences:
  - Build 42 (`32682a4`) and the new builds can never receive each other's OTAs;
  - Build 40 (`4b73aa7`) and its production OTA `e80008e0` are unaffected: nothing is published to the `production` branch in this plan until step 17 (the Build 40 gate OTA, which targets `4b73aa7` only);
  - the STAGING `preview` channel has OTAs for `32682a4` (e.g. `5b056fd2`); they don't match the new runtime, so #44 runs its embedded bundle.
- Before testing each build: `npx eas update:list --branch preview` / `--branch production` → no update exists for the new runtime. **No OTA for the new runtime is published before release** without a separate gate.
- Note: `ota-on-clip-fix-merge.yml` publishes to `preview` on clip-fix merges. A merge during the STAGING round would push an OTA onto #44 and change what's under test. Don't merge `bot/clip-fix` PRs during the test window (or disable the workflow dispatch for that period).

### 4.4 App icon (investigated 2026-12-01)

**What exists:**
- `assets/images/icon.png` is still the Build 40/42 icon (`7dbf5d9`, 2026-09-24).
- Brand Master commit `49df979` (2026-10-16, on `logo-gold-home` and the release branch) contains only the mark/wordmark/logo SVGs, their variants and validation PNGs. **No app-icon PNG or SVG.** `design/brand/README.md` says: "The app icon, splash and App Store assets are a separate design track and have not been changed."
- No app-icon file anywhere in git history (all branches) or in `design/`.
- Outside the repo, `OneDrive\…\AI\Quizvibe\App store\` holds the 2026-10-15 AI concept rasters (`Q enbart HD.png`, `Q logo HD.png`, `Quizvibe HD.png`). They show the **v1** mark shape (ring with a slot, separate connector), are 877×887 with transparency, and are not geometry-exact. Not usable as the icon.
- The Brand Master mark was redrawn on 2026-11-02 (v2: thin closed ring, handle outside, arcs inside; `design/brand/build-mark.py`).

**Proposal:** generate the icon from the approved Brand Master SVG, `design/brand/quizvibe-mark.svg` (v2, metallic gold, unchanged paths), centred full-bleed on navy `#0B1220`, 1024×1024 PNG, sRGB, no alpha, mark height 600 px (~59 %). Rendered with `sharp` (already a backend dependency) by a small script committed next to the asset (`design/app-icon/`), so the icon can be rebuilt from the master. Preview shown to Peter before replacing `assets/images/icon.png` (Peter's condition). The v1 mark is rendered only as a comparison.

Final check on #44: home screen, Spotlight, Settings, and `npx expo config --type introspect`.

## 5. Verification plan

### 5.1 Automated (before the STAGING build, GATE G4 = code review)
vitest full suite, new ledger tests, app typecheck vs baseline, `expo config` introspect, fingerprint recorded. Code review of the merge + ledger fix diff.

### 5.2 STAGING TestFlight #44 (two iPhones; one small screen or Display Zoom)

| Area | Tests |
|---|---|
| Regression | R1–R11 from `testing/build41-release-checklists.md` (repeated on the new binary, not inherited from #41/#42) |
| Era slider | Lobby + Profile: drag both thumbs without the page scrolling, touch area, release paths, 10-year minimum |
| Generic Filter | Lobby (host + read-only non-host) and Profile: expand/collapse, switch to Generic with a package active, theme switch locked with a package, mature content switch |
| Focused Input View | Every form: Guest Host name, registered Login (+ Forgot link), Guest Player, Room Code, Create Account, Add Guest, Share invite, Add Friend — keyboard, validation, cancel/back, short screen |
| Auth + session | login by name/email, logout/login, account switch on one phone, offline start, delete account (dedicated test account) |
| Guest Host + registered flows | Guest Host single + multiplayer, registered host, join by code + invite |
| Multiplayer v2 | 1 by 1 (incl. hybrid own-device player) and All at Once, re-match |
| Legacy compat | Build 40-compat build (`test/build40-compat`) can't join a v2 room; legacy room still works (spot check, C2/C5) |
| **Upgrade fix** | U1–U7 below |
| Icon | new icon on home screen, Spotlight, Settings; Peter approves |

**Upgrade tests on STAGING** use the existing Build 40-compat ad-hoc build (Build 40 code against STAGING), installed over by #44:

| # | Scenario | Expected |
|---|---|---|
| U1 | Compat build: host a lobby, force-quit (leftover host row) → install #44 over it → host/join a new game | no "Already in a game"; old room removed |
| U1b | Compat build: join someone else's lobby as non-host, force-quit → install #44 → host a new game | "Already in a game" (kept on purpose, 3.3a); log out/in clears it |
| U1c | Phone A (compat build) joins as non-host and force-quits → phone B, same account, joins the same lobby by code (takes over A's row) → A upgrades to #44 and tries to host | A gets "Already in a game"; **B's row and game untouched** |
| U2 | Same without leftover rows | normal start, no popup |
| U3 | Same account active in a lobby on phone B (created after the upgrade, or written since) → phone A tries to create/join | popup, B untouched |
| U4 | After upgrade: logout → login with another account → logout → login back | no cross-account effects, no popup |
| U5 | Fresh install of #44 | no popup, no legacy key |
| U6 | Phone on an earlier 1.0.1 build (STAGING #41/#43, or PROD #42) → #44 | starts normally; STAGING login works; a PROD login is not visible to a STAGING build |
| U7 | Kill and relaunch several times after U1 | idempotent, nothing re-run |

⚠ A phone that runs a staging ≥41 build loses its legacy ledger for PROD (shared container). Keep the phone reserved for the PROD upgrade test (P1) away from #44.

### 5.3 PRODUCTION #45 (TestFlight, against PROD; multiplayerV2 stays ON)

| # | Test |
|---|---|
| P1 | **Real upgrade:** phone with **App Store 1.0.0 (Build 40)** (reinstall from the App Store if needed), dedicated PROD test account, host a lobby/game and force-quit (leftover host row) → install #45 over it → still logged in; create/join a game → **no "Already in a game"** |
| P1b | Other-device protection: same account in an active lobby on phone B → phone A blocked; B's game untouched |
| P2 | Ghost-player regression in a legacy-mode-compatible flow (spot check only: same code as #42) |
| P3 | Smoke as **Apple-1** (host) + Apple-2 (join): create → join → approve → play → re-match. Store shows Apple-1's free month **unclaimed — do not claim it** |
| P4/P5 | Hints reveal; YouTube own wrapper plays and ends with the logo |
| P6 | Two-device 1 by 1 and All at Once; a Build 40 phone can't join a v2 room |
| P7/P8 | **Not repeated** (account deletion and signup emails are server-side and unchanged); one quick signup on #45 only if Focused Input's Create Account form wasn't covered on STAGING |
| P9 | New icon visible; Focused Input forms spot check on PROD (Login, Join with Room Code) |

**Not repeated (server-side, unchanged):** Phase A–B checks, migrations 0060–0067/0069/0070, emails (step 10), `delete-account`, `feature_gates`, Build 40 legacy-room smoke tests (steps 6/9). Device results from #42 are **not** carried over to #45.

## 6. Updated Phase D sequence

| Step | Action | Gate |
|---|---|---|
| D1 | Approve this plan + scope (incl. `5f329a0`) | **G1 ✅ 2026-12-01** |
| D1b | Icon preview from Brand Master v2 → Peter approves the look | **G1b ✅ 2026-12-01 — icon A approved** (mark v2 metallic, height 600/1024, centred, flat navy `#0B1220`, no alpha) |
| D2 | Merge Focused Input into the branch (no push yet) | **G2 ✅ 2026-12-01** — merge `66f8ab5` (parents `c53d782` + `ab58c4e`), see "G2 result" below |
| D3 | Implement ledger fix (rev 2, host rows only) + tests; add the approved icon + its render script | **G3 ✅ 2026-12-01** — ledger `8f1ff6e`, icon `96dbd85`, see "G3 result" below |
| D4 | Automated checks + review of the full diff; push the branch | **G4** |
| D5 | Tag `rc/1.0.1-build43-staging`, record fingerprint, build STAGING #43 | **G5 ✅ 2026-12-01** — EAS `331bb83f`, see "G5 result" below. **Superseded** (rev 3) |
| D5a | Splash preview from Brand Master v2 → Peter approves the look | **✅ 2026-12-01 — splash approved** |
| D5b | Implement splash (`splash-icon.png` + render script), tests, typecheck, new fingerprint; push | **G3b ✅ 2026-12-01** — splash `ab68ca4`, runtime `ed3a9cbe…`, see "G3b result" below |
| D5c | Tag `rc/1.0.1-build44-staging`, build STAGING #44, post-build verification | **G5b ✅ 2026-12-01** — EAS `c7cc700a`, see "G5b result" below |
| D6 | STAGING round on **#44** (5.2), restarting from setup; icon + splash approval on device; launch sequence navy in light + dark mode | **G6 ✅ 2026-12-01 PASS** — see "G6 closed" below |
| D7 | Tag `v1.0.1-build45` (same commit), build PROD #45 | **G7 ✅ 2026-12-01** — EAS `2ada6ee8`, see "G7 result" below |
| D8 | PROD acceptance (reduced, P1–P5) | **G8 ✅ 2026-12-01** — Build 45 replaces 42 as candidate; see "G8 result" below |
| 14a | Screenshots taken from #45 (new icon not visible in screenshots, but the UI is #45's) | **G9** |
| 15 | Submit 1.0.1 build #45: What's New, review notes, privacy, age rating, no IAP | **G10** |
| 16 | After approval: manual release, Phased Release OFF | **G11** |
| ~~16a~~ | Removed if P1 passes (section 3.5) | — |
| 17 | Build 40 gate OTA (runtime `4b73aa7`, preserve `e80008e0` content — still unverified, see readiness 8 "Gate OTA") | **G12** |
| 18 | Physical iPhone: Swedish App Store offers 1.0.1 | — |
| 19 | `min_supported_build = {"ios": 45}` (the **actual** public build number) | **G13** |
| 20–21 | `0068` + `check-clips`, unchanged procedure | **G14** |
| 22 | 48 h monitoring | — |
| 23 | master ← `v1.0.1-build45` (merge, section 2.2 step 7) | **G15** |

### G2 result (2026-12-01)

- **Merge:** `git merge --no-ff feat/focused-input` → **`66f8ab5`**, clean (no conflicts), parents `c53d782` (release branch) + `ab58c4e` (Focused Input tip).
- **Commits:** all 14 are ancestors of HEAD: the 7 slider/Generic Filter commits (`7e8d95f`, `40cc363`, `14dcbc6`, `c8384f8`, `ef271f6`, `03d714f`, `a4d6ab9`) and the 7 Focused Input commits incl. `5f329a0` (`273b3b3`, `defbb8e`, `5f329a0`, `2895c1d`, `acd985c`, `eade73e`, `ab58c4e`).
- **Scope of the merge:** it changed exactly the 6 Focused Input files (`app/index.tsx`, `FocusedInputView.tsx`, `usePlayerNameDraft.ts`, `useRoomCodeDraft.ts`, `LobbyScreen.tsx`, `ProfileScreen.tsx`); those files equal the Focused Input tip; every other path is identical to the pre-merge HEAD. App code vs `v1.0.1`: only those files plus `EraSliderMarker.tsx`, `FilterGroup.tsx`, `useDragScrollLock.ts` (the 7 commits). No unrelated code.
- **Preserved:** `docs/`, `testing/`, `supabase/rollback/`, `supabase/MIGRATIONS.md`, `CLAUDE.md` unchanged (43 files).
- **Unchanged:** tag `v1.0.1` (tag object `1f1f6ad` → `9bcbd1b`), master `e4525a1` = origin/master.
- **Working tree:** clean apart from the ignored-in-practice `supabase/.temp/`. Branch is ahead of origin by the plan commits + merge; **not pushed** (push is G4).
- **Typecheck (`npx tsc --noEmit`):** 56 errors, **0 in any merged or post-tag file**.
  - App: 10, all known baseline: `parentControlled` ×3 (`app/quiz.tsx`), StatusBar prop ×1 (`app/_layout.tsx`), duplicate keys ×6 (`hintsData.ts`).
  - The rest are Deno Edge Function files (`supabase/functions/*`, not app code) and 1 in `backend/content/distractors.ts`.
  - 56 = the readiness baseline of 51 + 5 from `supabase/rollback/delete-account-pre-0060.index.ts` (a Deno file added in Phase B, `77f707f`).
- **Tests (backend vitest):** **36 files, 700 passed, 3 skipped** — identical to the release baseline.

### G3 result (2026-12-01)

**Ledger fix — `8f1ff6e`**

| File | Change |
|---|---|
| `src/utils/storageTransition.ts` | Preserves the Build 40 ledger (`@quizvibe/ownLobbyLedger/v1`) as `@quizvibe/env/<ref>/legacyOwnLobbyLedger` = `{keys, migratedAt}`. Entries must match `AB23XY:<playerId>`, are de-duplicated, capped at 200; nothing valid → no record. A crash retry keeps the first `migratedAt`. The legacy key is still deleted; writes-before-deletes and marker-last are unchanged. `runTransition` takes an injectable clock |
| `src/utils/legacyOwnLobbyLedger.ts` (new) | Pure rule `isTrustedLegacyHostRow`: host row only, key in the record, `migratedAt ≤ now < migratedAt + 24 h`, room `expires_at − 24 h ≤ migratedAt`, row `updated_at ≤ migratedAt`. Anything missing/malformed → not trusted |
| `src/utils/ownLobbyLedger.ts` | `getLegacyOwnLedger` (expired or malformed record → deleted, null); logout (`clearOwnMemberships`) also clears the record |
| `src/utils/activeLobbyGuard.ts` | Uses the rule for host rows not in the normal ledger; everything else unchanged. Reads the record only when such a host row exists |
| `src/utils/mockLobbyPlayers.ts` | Own-membership finder also selects `updated_at` (column exists since 0003 on both projects; own rows only) |
| `backend/content/test/activeLobbyGuard.test.ts` | +10 cases incl. **the same-account non-host takeover regression** (row taken over before the upgrade → popup, row untouched) |
| `backend/content/test/storageTransition.test.ts` | +9 cases: preservation, malformed/missing/empty ledgers, cap + de-dupe, idempotency, crash retry keeps first `migratedAt`, Build 42 → new (marker present), env separation, no identity in the record, fresh install |
| `backend/content/test/legacyOwnLobbyLedger.test.ts` (new) | 14 cases: every condition of the rule incl. expiry edges and clock moved back; storage expiry/corruption cleanup; logout clears both ledgers |

Normal lobby create/join/leave/Re-match/logout paths are untouched: the trusted ledger, `recordOwnMembership`/`forget*`, the transition order and the logout cleanup work as before (existing tests unchanged and green).

**Icon — `96dbd85`**
- `assets/images/icon.png` replaced with Icon A, rendered by `design/app-icon/render-app-icon.cjs` (+ `README.md`).
- Pixel-identical to the approved preview (0 differing bytes): 1024 × 1024, 3 channels, no alpha, mark 586 × 600 at (219, 212).
- `app.json` / resolved config: `icon: ./assets/images/icon.png`, no separate `ios.icon`. No other asset changed (`splash-icon.png`, Android icons and favicon untouched). `UIBackgroundModes` absent.

**Verification**
- Full suite: **37 files, 733 passed, 3 skipped** (G2: 700 + 33 new). No regressions.
- Typecheck: **56 errors, line-for-line identical to the G2 baseline** (0 new).
- iOS fingerprint at `96dbd85`: **`1b3477aa8f00bf904ad307e63307f4189eb2f894`**. With the old icon put back it is exactly Build 42's `32682a4…`, so the icon is the only native-level change; all other changes since Build 42 are JS-only.
- Consequences: #43 and #44 must both report runtime `1b3477aa…`. No update published for `32682a4` (Build 42 / STAGING #41) or `4b73aa7` (Build 40, production OTA `e80008e0`) can reach them, and vice versa.

**Remaining risks:**
- Device clock skew at the upgrade (`migratedAt` is device time, `updated_at` server time). This only affects host rows, which no other device can write, so it has no takeover consequence.
- Non-host limitation as documented below.
- Real-device proof is still pending: U1–U7 + U1c on STAGING #43, P1/P1b on PROD #44.

**Backlog (not fixed in this release):** the 56 typecheck errors, and separating the app typecheck from the Deno Edge Functions / rollback files. See CLAUDE.md "Build 42 backlog".

### G4 result (2026-12-01) — full-diff review vs `v1.0.1`, then push

**Scope:** 36 files differ from `v1.0.1`, and every one belongs to an approved item:
- **App code:**
  - the 7 slider/Generic Filter commits: `EraSliderMarker.tsx`, `FilterGroup.tsx`, `useDragScrollLock.ts`, part of `LobbyScreen.tsx`/`ProfileScreen.tsx`;
  - Focused Input incl. `5f329a0`: `app/index.tsx`, `FocusedInputView.tsx`, `usePlayerNameDraft.ts`, `useRoomCodeDraft.ts`, part of `LobbyScreen.tsx`/`ProfileScreen.tsx`;
  - the ledger fix: `storageTransition.ts`, `legacyOwnLobbyLedger.ts`, `ownLobbyLedger.ts`, `activeLobbyGuard.ts`, `mockLobbyPlayers.ts`, plus 3 test files.
- **Icon:** `assets/images/icon.png`, `design/app-icon/*`.
- **Docs and records:** `CLAUDE.md`, `docs/about|contact|support.md` (identical to master), `supabase/MIGRATIONS.md`, `supabase/rollback/*`, `testing/*`.

No changes to `package.json`, lockfiles, `app.json`, `app.config.js`, `eas.json` or `patches/`; no other asset changed.

**Hygiene:**
- No debug code: the only added `console.log` is the icon script's command-line output.
- No `.only`/`.skip`, no test-only configuration, no temporary files.
- No credentials, dumps or user data. The only secret-like matches are SQL grant statements, environment-variable reads (no values) and backup **paths** in release records. The only email added is the public `info@quizvibe.se`.

**Ledger safety review:**

| Question | Finding |
|---|---|
| Can another device take over or modify a host row? | No client path writes another device's host row (`player_id '1'`):<br>• `setLobbyPlayers` (bulk) only runs in host mode on the creating device.<br>• `upsertOwnLobbyPlayer`, `markOwnPlayerLeft` and the `publishOwn*` updates target the caller's own non-host `player_id`.<br>• `resolveJoinerId` skips host rows.<br>• Joining your own hosted lobby by code is refused (`isOwnLobby`).<br>• `claim_carry_over_row` only claims rows without a `user_id`.<br>• Re-match/Play Again lobbies are new rooms.<br>• Server RPCs (`start_lobby_game`, Spotify removals) update `rooms` or delete rows; they don't hand over host rows. |
| Any write after the upgrade | Bumps `updated_at` (trigger `lobby_players_updated_at`) → the row stays foreign |
| 24 h room lifetime | `expires_at` is set once in `registerActiveRoom` (creating phone's clock + 24 h, same in Build 40) and never updated. Corrected in 3.2 |
| Timestamp comparisons and phone clock | Condition 3 compares two readings of the same phone's clock. Condition 4 compares server `updated_at` with the phone's `migratedAt`: a phone clock that runs ahead only matters for writes to that host row after the upgrade, and only the dead Build 40 app wrote it. Clock moved back, or missing/unparseable timestamps → foreign |
| Ambiguous ownership | Non-host rows always stay foreign (takeover regression test). A trusted host-row reclaim deletes that room, exactly like today's own-room reclaim. Its host app ended at the upgrade, so no running game can depend on it. A saved "Play later" 1vs1 lobby among these rooms was already unreachable for the host, because the transition resets saved lobbies |
| Account switching / logout | Only rows with `user_id = auth.uid()` are compared; logout clears both ledgers; another account's room with the same code would be created after the upgrade → foreign |
| Idempotency | Marker unchanged; crash retry keeps the first `migratedAt`; Build 42 → new build skips |
| STAGING/PROD isolation | The record is written under the running project's env key only; `user_id`s differ between projects |
| Other-device protection | Unchanged for every row that isn't a trusted legacy host row |
| Database changes | **None needed.** `updated_at` and `expires_at` exist on both projects (0002, 0003) and are readable for own rows/rooms under current policies |

**Result: no material safety issue.** One comment in `legacyOwnLobbyLedger.ts` and the plan wording were corrected (the `expires_at` source); no behaviour change.

**Docs:**
- `CLAUDE.md` now states Expo SDK 57 / RN 0.86 / React 19.2, and the iOS 27 planning starts from SDK 57. No active release document referenced SDK 54.
- The Build 40 legacy-ledger rule and the non-host limitation with its logout/login workaround are in `CLAUDE.md` (one-game-per-account section).
- The TypeScript backlog entry is kept.

**Automated checks (on the G4 commit's content):**
- Tests: 37 files, **733 passed, 3 skipped**.
- Typecheck: 56 errors, **identical to G3**.
- iOS fingerprint: **`1b3477aa8f00bf904ad307e63307f4189eb2f894`** (unchanged).

**Push safety:** no workflow runs on a branch push:
- `ota-on-clip-fix-merge.yml` only runs on a merged `bot/clip-fix` PR into master, or a manual dispatch;
- `youtube-validate-nightly.yml` only runs on its schedule or a manual dispatch.

GitHub Pages builds only from master, and EAS builds/updates only start from the CLI.

### G5 result (2026-12-01) — STAGING TestFlight Build 43

**Pre-build:**
- Branch local = remote = `8fb0ef3`; master `e4525a1`; `v1.0.1` → `9bcbd1b`.
- EAS iOS build number was **42**.
- `preview` environment: `EXPO_PUBLIC_SUPABASE_URL` = STAGING `tottbiuikbdarsjlpxwn`, `EXPO_PUBLIC_YT_OWN_WRAPPER=1`.
- Fingerprint `1b3477aa…`.
- No update on any channel targeted `1b3477aa`. Latest updates: `preview` = `5b056fd2` (rt `32682a4`), `production` = `e80008e0` (rt `4b73aa7`).
- The `production` submit profile has App Store Connect IDs and an API key only (no TestFlight groups), so it uploads, nothing more.

**Tag:** `rc/1.0.1-build43-staging` (annotated, tag object `3354765`) → `8fb0ef3`, pushed. The build ran from a detached checkout of that tag:
`npx eas build --profile staging-testflight --platform ios --auto-submit-with-profile production --non-interactive`

**Build:** EAS build **`331bb83f-3f16-49f7-bb2b-164c0512c361`**, FINISHED 2026-12-01 12:05 UTC.

| Check | Result |
|---|---|
| Version / build number | **1.0.1 (43)** (EAS incremented 42 → 43; `CFBundleVersion 43`) |
| Profile / channel | `staging-testflight` / **`preview`** (`Expo.plist` `expo-channel-name: preview`) |
| Source commit | **`8fb0ef3`** |
| Runtime | **`1b3477aa8f00bf904ad307e63307f4189eb2f894`** |
| Env | loaded from EAS **`preview`** (+ profile `EXPO_PUBLIC_SPOTIFY_CLIENT_ID`) |
| Supabase in the JS bundle | URL = **STAGING `tottbiuikbdarsjlpxwn.supabase.co`** (1×), no PROD URL. The PROD ref appears once as the `PROTECTED_SESSION_REFS` constant (by design, also in #42) |
| `UIBackgroundModes` | **absent** (IPA `Info.plist`) |
| Icon | `CFBundlePrimaryIcon` = `AppIcon`; decoded `AppIcon60x60@2x.png` from the IPA shows **Icon A** |
| Upload | EAS submission **`9b7a8253-822b-4204-a5e4-c08c5dc40e16`**: "Your binary has been successfully uploaded to App Store Connect". **No App Review submission, no external TestFlight group** |
| OTA / PROD after the build | `production` still `e80008e0`, `preview` still `5b056fd2` (neither targets `1b3477aa`); no PROD change |

⚠ **Build 43 is STAGING only — never select it in App Store Connect.** During G6, don't merge `bot/clip-fix` PRs and don't publish any update to `preview`.

G6 device checklist: [phase-d-g6-staging-checklist.md](phase-d-g6-staging-checklist.md).

### G3b result (2026-12-01) — splash screen (plan rev 3)

- **Commit `ab68ca4`:** `assets/images/splash-icon.png` replaced, plus `design/app-icon/render-app-icon.cjs` and `README.md`.
- **The splash image:** pixel-identical to the approved preview (0 differing bytes). 1024 × 1024 with alpha; Brand Master v2 metallic mark 586 × 600 at (219, 212).
- **Icon A:** the extended script re-renders `icon.png` byte-identical (checksum `7DE8716E85F1` before and after).
- **No other change:** no code, configuration (`app.json` splash settings: `imageWidth` 200, `contain`, navy `#0B1220` light + dark), dependency or other asset change.
- **Against the Build 43 source `8fb0ef3`:** the only non-documentation differences are `splash-icon.png` and the render script, which isn't part of the app.
- **Tests:** 37 files, **733 passed, 3 skipped**.
- **Typecheck:** **56 errors, identical to the G4 baseline**.
- **Runtime fingerprint:** **`ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`**. With the old splash put back temporarily it is exactly Build 43's `1b3477aa…`, so the splash image is the **only** runtime-affecting change since Build 43.
- **Consequences:** Build 44 and Build 45 must both report `ed3a9cbe…`. Nothing published for `1b3477aa` (Build 43), `32682a4` (Build 42/41) or `4b73aa7` (Build 40, `e80008e0`) can reach them, and vice versa.

### G5b result (2026-12-01) — STAGING TestFlight Build 44 (current release candidate)

**Pre-build:**
- Branch local = remote = `d12318a`, tree clean.
- EAS iOS build number was 43.
- `preview` environment: STAGING Supabase `tottbiuikbdarsjlpxwn`, `EXPO_PUBLIC_YT_OWN_WRAPPER=1`.
- Fingerprint `ed3a9cbe…`.
- 0 updates on `production` or `preview` target `ed3a9cbe`.

**Tag:** `rc/1.0.1-build44-staging` (annotated, tag object `6f0ad4d`) → **`d12318a`**, pushed. The build ran from a detached checkout of that tag with the same command as #43.

**Build:** EAS **`c7cc700a-e7dc-42d9-a883-50e0142f4951`**, FINISHED 2026-12-01 12:54 UTC.

| Check | Result |
|---|---|
| Version / build number | **1.0.1 (44)** (EAS 43 → 44; IPA `CFBundleVersion 44`) |
| Source commit | **`d12318a`** |
| Runtime | **`ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`** |
| Profile / channel / env | `staging-testflight` / **`preview`** (`Expo.plist` `expo-channel-name: preview`) / env from EAS **`preview`** |
| Supabase in the JS bundle | **STAGING URL only** (`tottbiuikbdarsjlpxwn.supabase.co` ×1, PROD URL ×0). The PROD ref appears only as the `PROTECTED_SESSION_REFS` constant |
| `UIBackgroundModes` | **absent** |
| Icon A | `AppIcon60x60@2x.png` / `AppIcon76x76@2x~ipad.png` byte-identical to Build 43 (Icon A, decoded and viewed at G5) |
| New splash | `SplashScreenLogo` present in `Assets.car`. `Assets.car` changed vs #43 (111 288 → 142 872 bytes, consistent with the larger new splash PNG); asset names unchanged. Splash storyboard (layout, navy background) byte-identical to #43. The compiled image is LZFSE-compressed and was not decoded locally. Source `splash-icon.png` at `d12318a` = approved preview (G3b). **Visual confirmation on device = G6 check I5** |
| Upload | EAS submission **`f0e3e167-00e3-4130-ad73-340a6b6d725a`**: "successfully uploaded to App Store Connect". **No App Review submission, no external TestFlight group** |
| Preserved | Production `e80008e0`, preview `5b056fd2` (latest updates, unchanged); master `e4525a1`; `v1.0.1` → `9bcbd1b`; `rc/1.0.1-build43-staging` → `8fb0ef3`; no PROD change |

⚠ **Build 44 is STAGING only — never select it in App Store Connect.** The freeze stays during G6 (no `bot/clip-fix` merges, no `preview` updates).

**G6 on Build 44:** not started. Previous results on Build 43 (setup check, U6) are history only.

### G6 results — Build 44 (in progress)

| # | Result | Notes |
|---|---|---|
| Step 0 STAGING config | **PASS** | only `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`; no `min_supported_build` |
| U6 (STAGING 43 → 44 in place, Phone B) | **PASS** | still logged in as Peter-1, starts normally |
| I1 icon | **PASS** | Icon A on the home screen |
| U5 fresh install (Phone B) | **PASS** | delete → restart → install #44 → login Peter-1 works |
| I5 launch sequence | **PASS (fresh install)** / accepted limitation (update in place) | Fresh install: gold v2 mark on navy, navy into Home, gold logo. After an in-place update (43 → 44) iOS kept showing its **cached old blue launch image** before the gold splash, even after a restart, until the app was reinstalled. The Build 44 binary is correct. **Peter 2026-12-01: accepted as a known cosmetic limitation for 1.0.1** (upgrading users may briefly see the old mark at launch until iOS refreshes its snapshot); observe again in the PROD upgrade test P1 |

| U1 leftover HOST row, Build 40-compat → #44 (Phone A, Lomaco-1) | **PASS** | Compat (1.0.0 (40), STAGING) hosted lobby **YX30SJ**, force-quit → SQL before: `player_id 1`, `is_host true`, `has_left false`, `updated_at` 13:23:40 UTC, `expires_at` 2 Dec 13:23:38. Installed TestFlight #44 over it: still logged in as Lomaco-1, cached old launch image shown (accepted limitation). Start New Game → **no "Already in a game"**, new lobby **YF01AC**. SQL after: **YX30SJ gone**, only YF01AC (`is_host true`, `has_left false`) |

| U7 repeated launches (Phone A, #44) | **PASS** | 3 × force-quit → relaunch → Start New Game: never "Already in a game"; SQL shows only the newest lobby **SA91WG** |
| U4 account switching (Phone A, #44) | **PASS** | Lomaco-1 → logout → Peter-1 → host → logout → Lomaco-1 → host: no popup, no cross-account data |
| U1b leftover NON-HOST row, Build 40-compat → #44 (Phone A) | **PASS** (known limitation confirmed) | Phone B on Build 40-compat (Peter-1) hosted legacy lobby **QL06FH**; Phone A (compat, Lomaco-1) joined, was approved, force-quit → SQL: non-host row `joiner-1796133464340-0kky27`, `has_left false`, `updated_at` 13:57:47 UTC. After installing #44: **"Already in a game"** (expected), QL06FH row untouched, Phone B's lobby unchanged. Workaround **log out → log in** → Start New Game works; QL06FH row `has_left true`, Lomaco-1 gone from B's lobby (Peter's report: "all ok") |
| U1c takeover by a second device of the same account | **NOT RUN** (device test) | Needs three devices (host + two devices of the same account); only two available. **Automated regression test PASS** (`activeLobbyGuard.test.ts`: "REGRESSION: non-host-rad som en annan enhet … tagit över" — popup, row untouched) |

| L2 Build 40-compat hosts legacy lobby, #44 joins (Individual devices) | **PASS** | Phone B compat (Peter-1) host, Phone A #44 (Lomaco-1) joined without device step, approved, 2 rounds to Final Leaderboard on both |
| L1 Build 40-compat tries to join a #44 v2 lobby | **PASS** | Phone A #44 hosted v2 lobby **JA94XG**; Phone B compat joined by code → stayed in its own lobby view, never shown to the host, left normally; SQL: only Lomaco-1's host row (0070 by design) |
| U2 upgrade without leftovers, Build 40-compat → #44 (Phone A) | **PASS** | Compat: hosted and properly deleted a lobby (no active rows) → installed #44 over it → still Lomaco-1 → Start New Game, no popup |

| U3 same account active on two #44 phones | **PASS** | Phone B fresh-installed #44 (gold splash only), logged in as Lomaco-1, hosted a lobby; Phone A (Lomaco-1) Start New Game → "Already in a game" (OK only); B's lobby untouched; after B deleted its lobby, A could host. B back to Peter-1 |
| I2 build shown in TestFlight | **PASS** | both phones on 1.0.1 (44) (OPEN) |
| I3 STAGING login | **PASS** | Lomaco-1 and Peter-1 (STAGING accounts) log in on #44; PROD-only Peter-100 does not exist in STAGING |

| S1–S4 Game Era slider (Lobby host, non-host sync, Profile save) | **PASS** | drag without page scroll, enlarged touch area, release paths, 10-year minimum; values sync to Phone B; Profile values kept after restart |

| F1–F4 Generic Filter (Lobby host, package active, non-host read-only, Profile save) | **PASS** | |

| FI6 Add Guest, FI7 Share invite (add by name + invite received on B), FI8 Add Friend | **PASS** | |

| FI1 Guest Host name, FI2 Login (incl. Forgot password before input, `5f329a0`), FI3 guest join (no assistance selector — guests always Full, by design since 2026-10-16), FI4 room code, FI5 Create Account validation | **PASS** | Observation (not a regression, existing behaviour): a joining guest lands in the lobby as "To be Approved by Host" without a waiting step → backlog ("Vänteläge för joinande gäst", CLAUDE.md) |

| R1a saved Parent Control choice survives the upgrade | **NOT RUN** (Peter's decision) | Peter 2026-12-01: the carry-over is not important (very few users, none believed to have saved Parent Control); what matters is mature content ON by default. Build 44 kept as is: mature ON for new accounts and upgraders without a saved choice; an explicitly saved 1.0.0 choice would be kept (decision 2026-11-26, unchanged). R1b covered by automated tests |

| R1c default mature ON / theme OFF, R1d choice sticks after restart, R1e Guest Host shows no Filter | **PASS** | |

| R2a mature OFF blocks Hip Hop & RnB ("Parent controlled" dialog) | **PASS** | |
| R2b theme-specific questions ON in a Generic game | **PASS** (manual: 1 game × 4 rounds) | statistical part covered by `filterThemeQuestions.test.ts` (12/12, in the passing suite) |
| R2c filter sync to non-host | **PASS** (covered by F3) | |

| V2 All at Once (2 own-device players, 2 rounds) + R4 Re-match fly-in + V3 Re-match lobby + Marathon updates once per game | **PASS** | |
| R3a host leaves Final LB (no popup, "The Host has left the game", Start New Game + Home, no Accept/Re-match), R3c no forced exit after 2+ min, R3b Start New Game works | **PASS** | |

| V4 / R7e join device step enforced (4 players on host device → "Own Device Required" / own device "Lobby is full"; Spotify on → "Own Device Required") | **PASS** | |
| V1 / R7a 1 by 1 hybrid (host + host-device guest + own-device Phone B), R5 countdown next-player box | **PASS** | |

| G1 Guest Host not logged in (Single: stripped-down lobby, 4 rounds by default as intended, 30 s, YouTube only, Home only at the end) | **PASS** | |
| R7c Guest Host Multiplayer with Phone B (v2 rules, no re-match, "No re-match possible for Guest Host") | **PASS** | |
| G2 logged-in user hosting as Guest ("QuizVibe: Lomaco-1" alias, Start New Game at the end, not in Player history) | **PASS** | |

| R9a YouTube clips (Single game, autoplay with sound, no "Video unavailable", end logo) | **PASS** | only YouTube clips, 4 rounds max as expected without Premium |

| R10c / I4 music stops when the app goes to the background | **PASS** | |
| R10b another app's audio keeps playing, QuizVibe music silent | **PASS** | |
| I5 dark-mode launch | **PASS** | |
| R11 forced update (reduced): STAGING `min_supported_build = {"ios": 46}` → #44 "Update required"; row deleted → unblocked | **PASS** | temporary STAGING change run by Peter; final check: only `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`, no `min_supported_build` row |

**Reduced remaining sequence (Peter 2026-12-01):** after the main tests, Peter approved finishing G6 with only the release-critical items above. Not repeated on Build 44, because the functionality is unchanged since its last verification (Build 41 STAGING / Build 42 PROD; audio, YouTube, gate, session and server code untouched in Build 44): R9b muted non-host, R10a music per phase, A2 offline start, A3/P7 account deletion, R8 legacy room across a flag flip, R11c/R11e, R9c (no dead clip). Covered by other Build 44 tests: A1 (FI2 + U4), R7b (V2), R7d (V3), R2c (F3).

### G6 closed — PASS (Peter 2026-12-01)

| Area | Result on Build 44 |
|---|---|
| Ledger upgrade fix | U1, U2, U5, U6, U7 PASS; U1b PASS with the accepted non-host limitation; U1c NOT RUN as a device test (3 devices needed), automated regression PASS |
| Account isolation / session | U3, U4 PASS; FI2 login paths PASS; `authSessionIntegrity` automated (36) PASS |
| Other-device protection | U3, U1b, L1 PASS |
| Build 40 compatibility | L1, L2 PASS (plus all U tests via Build 40-compat) |
| Icon + splash | I1, I5 (fresh install, dark mode) PASS; cached old launch image after an in-place update = accepted cosmetic limitation |
| New features | S1–S4, F1–F4, FI1–FI8 PASS |
| Multiplayer / regression | V1–V4, R1c–e, R2a–c, R3a–c, R4, R5, R7a–e, G1, G2, Marathon PASS |
| YouTube / audio | R9a, R10b, R10c, I4 PASS |
| Forced update | R11 (reduced) PASS |
| Accepted / NOT RUN | non-host upgrade limitation; cached launch image; R1a (Peter's decision); U1c device test |

STAGING left clean (no `min_supported_build`, `multiplayerV2 = true`, `allAtOnce = everyone`). Freeze on `bot/clip-fix` merges and `preview` updates can end when the production build is out of the test window (G8).

**Ready for G7:** production tag `v1.0.1-build45` on **`d12318a`** (the commit verified as STAGING #44), production Build 45 with the `production` profile, expected runtime `ed3a9cbe…`.

Accounts: S1 = **Lomaco-1** (Phone A; Peter-100 turned out to be a PROD-only account), S2 = **Peter-1** (Phone B).

### G7 result (2026-12-01) — PRODUCTION Build 45 (final release candidate)

**Pre-build:**
- Branch local = remote = `a78d3af`, tree clean.
- **0 app-code files changed since `d12318a`** (= STAGING Build 44 source).
- EAS iOS build number 44.
- `production` env: PROD Supabase `pyndqehlebtxochwpwex`, `EXPO_PUBLIC_YT_OWN_WRAPPER=1`.
- Fingerprint `ed3a9cbe…`; no `UIBackgroundModes` in the resolved config.
- 0 updates target `ed3a9cbe` (production latest `e80008e0`, preview latest `5b056fd2`).

**Tag:** `v1.0.1-build45` (annotated, tag object `40f76ab`) → **`d12318a`**, pushed. The build ran from a detached checkout of that tag:
`npx eas build --profile production --platform ios --auto-submit --non-interactive`

**Build:** EAS **`2ada6ee8-5e2f-43eb-934e-46ce616091c9`**, FINISHED 2026-12-01 15:49 UTC.

| Check | Result |
|---|---|
| Version / build number | **1.0.1 (45)** (EAS 44 → 45; IPA `CFBundleVersion 45`) |
| Source commit / app code | **`d12318a`** — identical to STAGING Build 44 |
| Runtime | **`ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`** (same as #44) |
| Profile / channel / env | `production` / **`production`** (`Expo.plist` `expo-channel-name: production`) / env from EAS **`production`** |
| Supabase in the JS bundle | **PROD URL only** (`pyndqehlebtxochwpwex.supabase.co` ×1); STAGING ref **absent** (0) |
| Own YouTube wrapper | `EXPO_PUBLIC_YT_OWN_WRAPPER=1` loaded from `production` |
| `UIBackgroundModes` | **absent** |
| Icon A | `AppIcon60x60@2x.png` + `AppIcon76x76@2x~ipad.png` **byte-identical to Build 44** |
| Splash | `SplashScreenLogo` in `Assets.car`; same size as #44 (142 872 bytes), **all 7 LZFSE image blocks identical**; the only 16 differing bytes are the catalog's index-table order (build-time). Splash storyboard nibs byte-identical to #44 |
| Upload | EAS submission **`f1b29ad1-7b75-4588-aa1c-a6a2a860a90a`**: "successfully uploaded to App Store Connect". **No App Review submission** |
| Preserved | Production OTA **`e80008e0`** (Build 40 runtime) unchanged; preview `5b056fd2` unchanged; master `e4525a1`; `v1.0.1` → `9bcbd1b`; staging tags unchanged; no PROD data or config change |

Build 45 = the intended **final release candidate**. G8 (reduced PROD acceptance) checklist: [phase-d-g8-prod-checklist.md](phase-d-g8-prod-checklist.md).

### G8 result (2026-12-01) — PRODUCTION Build 45 acceptance: PASS

Full record: [phase-d-g8-results.md](phase-d-g8-results.md). Test accounts: Prolow (T1), Peter-100 (T2), Apple-1, Apple-2.

| # | Result |
|---|---|
| P1 real App Store 1.0.0 → 45 upgrade | **PASS** — session kept, no "Already in a game", old host lobby MC24RU removed, mature content ON; old blue launch image once, gold after one relaunch |
| P1b other-device protection | **PASS** |
| P2 PROD configuration | **PASS** — unchanged since the cutover; no `min_supported_build` |
| P3 multiplayer + YouTube + branding smoke | **PASS** (plus FS04YZ: protection against another installation's lobby worked; logout/login remedy) |
| P4 Apple review accounts | **PASS** — Apple-1 free month unclaimed, Apple-2 used, two-device game works |
| P5 cleanup | **PASS** — 0 active lobby rows for all four accounts |

**Build 45 (1.0.1, EAS `2ada6ee8`, tag `v1.0.1-build45` = `d12318a`) is the release candidate for App Review.** Nothing in PROD changed during G8.

## Known limitation (accepted by Peter 2026-12-01)

**Non-host legacy rows after the Build 40 → 1.0.1 upgrade.** If a phone force-quit while it was a **non-host** in someone else's lobby on Build 40 and upgrades within 24 h, it shows "Already in a game" when it next hosts or joins.
- **Why:** another device of the same account may have taken that row over by joining the same lobby (section 3.3a), so the app can't tell whether the row is abandoned. Account and device protection takes priority over resolving this automatically.
- **Workaround:** log out and log back in (logout leaves all of the account's lobbies). Otherwise the row clears when that room's host ends the lobby or after the 24 h room expiry.
- **Not affected:** leftover **host** rows are fixed by the host-only legacy rule. Another device's ongoing game is never touched.
- G3 includes the explicit takeover regression test (section 3.4) and device test U1c.

**Fallback:** if #45 fails P1/P8 and can't be fixed quickly, Peter can submit Build 42 as planned before (step 16a then needs its own safe design again).

## 7. App Store preparation

- **What's New (draft):** "New multiplayer: play 1 by 1 on one phone or All at Once on everyone's own phone. Redesigned screens, easier text entry, smoother Game Era slider, new Generic Filter, new app icon, and many fixes."
- **Review notes (draft):** two accounts Apple-1 / Apple-2 (credentials in ASC only). Host with **Apple-1** (Apple-2 uses its 4 daily host credits fast). Two-device test: Apple-1 hosts → Multiplayer Game → Apple-2 joins with the room code on a second device → host approves → Start. 1 by 1 = players share the host's phone in turns (max 4); All at Once = everyone answers on their own phone. Apple-1's free month is unclaimed, Apple-2's is used. No in-app purchase in this version.
- **Privacy:** review against readiness section 10 (incl. the deleted-account hash kept 12 months). No new data types in this release.
- **Age rating:** review per readiness section 10; unchanged content types.
- **No IAP attached**; build **#45** selected, never #41 or #44.
- **Manual release**, Phased Release OFF.
- **Forced Update:** `min_supported_build` = the actual production build number, only after step 18.
- **Post-release:** 0068 + `check-clips` (steps 20–21) at their existing position.
- **48 h monitoring:** Supabase logs (auth errors, `qv_*_rejected` rates, `lobby_players` join/leave anomalies), Edge Function logs (`delete-account`, `login-by-name`, `send-welcome-email`, `check-clips`), "Already in a game" reports, credit/promo grants, App Store Connect crashes, TestFlight/App Store reviews.

## 8. Dependencies and risks

| Risk | Mitigation |
|---|---|
| Ledger fix wrong → false blocks or reclaiming someone else's row | strict 4-condition rule, unit tests U-cases, STAGING U1–U7, PROD P1/P1b; failure → popup (today's behaviour), never silent loss |
| Icon change shifts the runtime | expected; recorded; no OTA crosses runtimes |
| Focused Input touches `app/index.tsx` heavily (1280 lines changed) | full form coverage on STAGING + PROD spot check |
| Clip-fix workflow pushes a `preview` OTA during testing | hold `bot/clip-fix` merges during the window |
| Test phone already ran a ≥41 build | reinstall App Store 1.0.0 first; keep one phone reserved |
| Extra STAGING rebuilds change the production number | always use the actual number |
| Apple rejects | Build 42 / 45 resubmission path unchanged; no server dependency on the binary |
| Gate OTA vs `e80008e0` comparison still unverified | stays open; step 17 not marked passed until diffed |

## 9. Standing restrictions (unchanged)

No migrations, PROD data change, production OTA, build, tag, merge, push, icon change or App Store action without Peter's go per gate. `multiplayerV2` stays `true`, `allAtOnce` stays `everyone`. Never run `batch1-staging-tests.sql` / `0070-staging-tests.sql` in PROD. The step 16a cleanup SQL is never run. Credentials never in chat or repo files.
