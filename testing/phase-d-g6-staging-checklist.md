# G6 — STAGING TestFlight Build 44 device checklist (1.0.1 final RC)

Build under test: **1.0.1 (44)**, profile `staging-testflight`, STAGING Supabase (`tottbiuikbdarsjlpxwn`), channel `preview`, runtime recorded at G3b/G5b, source tag `rc/1.0.1-build44-staging` (commit recorded at G5b). Build details: see "G5b result" in `phase-d-final-rc-plan.md`.

⚠ **STAGING ONLY. Never select build 44 (or the superseded 43) in App Store Connect.**

Results from Build 41/42/43 do **not** carry over; every row below is run on 44.

## 0. Before you start

**Freeze for the whole round:**
- Don't merge `bot/clip-fix` PRs.
- Don't publish any update to `preview`, because #44 would pick it up and change what's under test.

**STAGING config (read-only check, SQL Editor on `quizvibe-staging`):**
```sql
select key, value from public.app_config where key in ('feature_gates','min_supported_build');
```
Expected: `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`, and no `min_supported_build` row.

**Devices:**

| Device | Use |
|---|---|
| Phone A | Upgrade tests (needs the Build 40-compat ad-hoc build first), then general tests |
| Phone B | Second player / host for all two-device tests |
| Phone C (or an iOS simulator dev build against STAGING) | Only for U1c (takeover). If not available, U1c stays covered by the automated regression test; mark it "N/A — automated only" |
| Small screen | One phone on iPhone SE size, or with Display Zoom ON, for the Focused Input + slider rows |

**Accounts (STAGING, dedicated test accounts only):**
- S1 = main test account (used on two devices in U1c / U3);
- S2 = second account;
- plus Guest flows (no account).

⚠ **Keep the phone reserved for the PROD upgrade test (G8, P1) away from #44.** #44 deletes the old Build 40 ledger in the shared app container. Before P1 that phone gets a clean App Store 1.0.0 install anyway.

**Useful read-only SQL** (STAGING) to see an account's lobby rows:
```sql
select lp.room_code, lp.player_id, lp.is_host, lp.has_left, lp.updated_at, r.expires_at, r.game_started
from public.lobby_players lp join public.rooms r on r.code = lp.room_code
where lp.user_id = (select id from auth.users where email = '<test account email>')
order by lp.updated_at desc;
```

## 1. Recommended order

1. **Upgrade scenarios U1–U7 + U1c first.** Each consumes the Build 40-compat install on that phone.
2. **Install + identity check (I1–I4)**, on the phone that ends up on #44.
3. **New in this build:** era slider (S), Generic Filter (F), Focused Input (FI).
4. **Regression R1–R11** (STAGING versions).
5. **Auth/session, Guest Host, multiplayer v2, legacy compatibility.**

## 2. Upgrade scenarios (Build 40-compat → #44)

How each run starts:
1. Delete QuizVibe from Phone A.
2. Install the Build 40-compat ad-hoc build (`test/build40-compat`, STAGING).
3. Log in with the account named in the row.
4. Do the "Before" step.
5. **Force-quit** (swipe away; no Leave/Home).
6. Install TestFlight #44 over it **without deleting the app**.

| # | Before (on compat build) | After installing #44 | Expected |
|---|---|---|---|
| U1 | S1 hosts a multiplayer lobby (leave it in the lobby or mid-game), force-quit | Open #44 → still logged in as S1 → Start New Game (Multiplayer) | **No "Already in a game"**; new lobby opens; the old room is gone (SQL: old host row/room deleted) |
| U1b | Phone B (S2, any build) hosts; Phone A (S1) joins as non-host, force-quit A | A: Start New Game | **"Already in a game"** (expected, known limitation). Then Profile → Log out → log in as S1 → Start New Game works |
| U1c | Phone B (S2) hosts; Phone A (S1) joins as non-host, force-quit A. Phone C logs in as **S1** and joins the **same lobby by code** (reuses A's row) | A: Start New Game | A gets **"Already in a game"**; on Phone C the game/lobby continues **untouched** (no removal, no "lobby deleted") |
| U2 | S1 plays a game normally and taps Home (no leftovers) | Open #44, Start New Game | No popup; normal |
| U3 | (no compat needed) Phone B on #44 as S1 creates a lobby **after** A's upgrade | A (#44, S1): Start New Game | A gets **"Already in a game"**; B's lobby untouched |
| U4 | After U1 | Log out → log in as S2 → host → log out → log in as S1 → host | No popup at any step; no S1 data visible to S2 |
| U5 | Delete app, install #44 fresh (no compat) | Register/log in, host | No popup; normal |
| U6 | Phone that already ran STAGING #41 (or any 1.0.1 STAGING build) → install #44 over it | Host + join | Behaviour as before; no popup |
| U7 | After U1 | Kill and relaunch #44 three times, host each time | Same result every time; nothing re-runs |

Also check after U1: logged in, Parent Control as accepted (mature content ON if no saved choice), history/HCP reset (accepted).

## 3. Install + identity

| # | Check | Expected |
|---|---|---|
| I1 | Home screen icon, Spotlight, Settings → QuizVibe, App Switcher | **Icon A** (gold v2 mark on navy), sharp at all sizes, no white corners/edges |
| I2 | TestFlight → QuizVibe | Shows **OPEN** for 1.0.1 (44); no UPDATE offered. (iOS Settings shows only "1.0.1", not the build number.) |
| I5 | Launch sequence: cold-start 3× in **light mode** and 3× in **dark mode** (Control Centre → Appearance) | New gold v2 mark on navy during launch (no old blue mark); **navy all the way into Home**, no white/black flash; Home shows the v2 logo |
| I3 | Log in to a STAGING account | Works (STAGING data, not PROD) |
| I4 | Background music + audio | Nothing plays in the background (no background mode) |

## 4. New in this build

**Era slider (S)** — Lobby (host) and Profile → Host default settings; include the small screen.

| # | Check | Expected |
|---|---|---|
| S1 | Drag each thumb slowly and quickly | Thumb follows; the page does **not** scroll while dragging |
| S2 | Start the drag slightly above/below a thumb | The taller touch area still grabs the thumb |
| S3 | Release in odd ways (drag off the slider, lift outside) | Page scrolling works again immediately |
| S4 | Try to go below 10 years | Not possible; values save (Profile) / sync to Phone B (Lobby) |

**Generic Filter (F)**

| # | Check | Expected |
|---|---|---|
| F1 | Lobby (host): tap Generic → filter view expands/collapses | "Generic Filter" with Mature content + Theme-specific switches |
| F2 | Activate a package, then open the view | Heading "Filter"; theme switch locked with "Not used with a package"; mature switch still works; "Switch to Generic" deactivates the package |
| F3 | Phone B (non-host) | Read-only Generic row showing the host's values |
| F4 | Profile → Host default settings | Same Generic Filter; Save keeps the values after app restart |

**Focused Input View (FI)** — every form; check on the small screen too. For each one: field visible above the keyboard, validation messages, Cancel/Back, no layout jump.

| # | Form | Extra checks |
|---|---|---|
| FI1 | Start Game as Guest — name | Auto-generate, Remove, Check, letters/digits rows, "1–10 letters" hint |
| FI2 | Login (registered) | Name or email; **Forgot password reachable before entering a name/email** (`5f329a0`) |
| FI3 | Join with Room Code — guest player | Name + birth year flow (no assistance selector: guests always play on Full, Peter 2026-10-16) |
| FI4 | Room Code entry | Letter/digit cells, blocked pairs, paste-free entry |
| FI5 | Create Account | All fields, Check name, password rules |
| FI6 | Lobby → + Add Guest | Name entry, Check, duplicate name in lobby rejected |
| FI7 | Lobby → Share invite → add by name | Add, invite sent |
| FI8 | Profile → Friends → Add Friend | Add, duplicates rejected |

## 5. Regression R1–R11 (STAGING)

Run as written in `build41-release-checklists.md` Part A, with these changes:
- **R6:** not on STAGING. The upgrade is covered by U1–U7 here and by P1 on PROD #45.
- **R11b–R11e** use the new build number:
  - R11b: set `min_supported_build = {"ios": 46}` → #44 shows "Update required";
  - R11d: delete the row while blocked → unblocks;
  - R11e: set `{"ios": 44}` → #44 **not** blocked;
  - then delete the row again.
  
  Each STAGING SQL change is done by Peter, and the row must be gone at the end.
- **R8** (legacy room across a flag flip): only if Peter approves the temporary STAGING flag change again. Otherwise "not repeated, server unchanged".

## 6. Auth, Guest, multiplayer, legacy

| # | Check | Expected |
|---|---|---|
| A1 | Log out → log in by player name; then by email | Works; no other account's data |
| A2 | Offline start (airplane mode) with a saved session | Offline banner, no profile save, no crash |
| A3 | Delete a dedicated STAGING test account | Account gone; re-register with same email/name blocked |
| G1 | Start Game as Guest: Single + Multiplayer | Stripped-down guest lobby, YouTube-only, 30 s, 2/4 rounds |
| G2 | Registered user hosts as Guest | Guest identity in the lobby; no history saved |
| V1 | 1 by 1: Phone A hosts, Phone B joins "On my own device", plus a "+ Add Guest" | Hybrid turns end-to-end; Final Leaderboard; HCP saved |
| V2 | All at Once: two own-device players | Flow end-to-end |
| V3 | Re-match after V1/V2 | Same line-up; Marathon table updates once |
| V4 | Join device step: "On the host's device" with Spotify on / with 4+ players | Rejected with the right message |
| L1 | Build 40-compat joins a v2 room | Can't join (stays in own lobby view, host never sees it) |
| L2 | Build 40-compat hosts (legacy room), #44 joins | Works end-to-end |

## 7. Recording

Record per row: PASS / FAIL / N/A + note + screenshot for any FAIL. Add a "Round 1" table to `phase-d-final-rc-plan.md` (G6 result).

**G6 is accepted when:**
- U1, U1b, U3, U4, U7 pass, and U1c passes or is accepted as automated-only;
- I1–I4 pass;
- all S, F and FI rows pass;
- R1–R11 (as adapted) pass;
- A, G, V and L rows pass.

Any FAIL that needs a code change means a new STAGING build (#45 or later) and a new staging tag before G7.
