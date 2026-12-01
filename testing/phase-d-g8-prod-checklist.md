# G8 — PRODUCTION Build 45 acceptance (reduced, risk-based)

Build under test: **1.0.1 (45)**, profile `production`, PROD Supabase (`pyndqehlebtxochwpwex`), channel `production`, runtime `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`, tag `v1.0.1-build45` = `d12318a` (same app code as STAGING Build 44). Build details: "G7 result" in `phase-d-final-rc-plan.md`.

**Why reduced:**
- Build 45 is the same commit as Build 44, which passed G6 in full on STAGING.
- The server side is unchanged since the PROD cutover (Phases A–C) and Build 42's P1–P8.
- G8 therefore only covers what depends on **the PROD environment or the PROD binary**, plus the one scenario STAGING couldn't reproduce exactly: the **real App Store 1.0.0** upgrade.

**Rules:**
- Destructive steps use **dedicated PROD test accounts**, never real users.
- **Apple-1's free month stays unclaimed.**
- No PROD config change, no OTA, no forced update.
- Freeze unchanged: no `bot/clip-fix` merges, no updates to `preview` or `production`.

## Setup

| Phone | Build | Account |
|---|---|---|
| Phone A | **App Store 1.0.0 (Build 40)**, then TestFlight **1.0.1 (45)** over it | PROD test account **T1** (e.g. Peter-100 or Proflow-1 — not an Apple review account) |
| Phone B | TestFlight **1.0.1 (45)** (fresh install) | T1 for P1b, then T2 / Apple-2 as noted |

Read-only PROD SQL used below (SQL Editor on **QuizVibe** = PROD):
```sql
-- leftover rows of one account
select lp.room_code, lp.player_id, lp.is_host, lp.has_left, lp.updated_at, r.expires_at
from public.lobby_players lp join public.rooms r on r.code = lp.room_code
where lp.user_id = (select id from public.profiles where player_name ilike '<T1 player name>')
order by lp.updated_at desc;

-- PROD config (must be unchanged)
select key, value from public.app_config order by key;
```

## Tests, in order

| # | Risk covered | Steps | Expected |
|---|---|---|---|
| **P1** | Real Build 40 → 45 upgrade + host-only ledger fix + session kept | Phone A: delete QuizVibe → **App Store** → install QuizVibe **1.0.0** → log in as T1 → Start New Game → Multiplayer (host) → force-quit. SQL: T1 host row (`is_host true`, `has_left false`). TestFlight → **INSTALL 1.0.1 (45)** over it → open → Start New Game → Multiplayer | Still logged in as T1. Old blue launch image may show (accepted). **No "Already in a game"**; new lobby; SQL: the old room is gone. Mature content ON (Profile → Generic Filter) |
| **P1b** | Other-device protection on PROD | Phone B: fresh TestFlight 45 → log in as **T1** → host a lobby. Phone A (45, T1): Start New Game | Phone A: **"Already in a game"** (OK only); Phone B's lobby untouched. Then B deletes its lobby, A can host |
| **P2** | PROD configuration | SQL `app_config` (read-only). On Phone B: Store screen | `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}`; **no** `min_supported_build`; `free_premium_promo` and `paid_subscription` unchanged. Store shows the free-month card (or "Used"/active per account) as before; no paid card |
| **P3** | Combined multiplayer smoke + YouTube + branding on PROD | Phone A (T1) hosts, Phone B (T2 or Apple-2) joins **"On my own device"**. Game 1: **+ Add Guest** → **1 by 1**, 2 rounds. Final LB → **Re-match → Yes**, B accepts → Game 2: remove guest → **All at Once**, 2 rounds | Both games end-to-end on both phones; YouTube clips play with sound (own wrapper), end logo shown; Re-match lobby with same line-up; Icon A on both home screens, gold splash on fresh install (Phone B) |
| **P4** | Apple review-account readiness (state only, no claims) | Phone A: log in as **Apple-1** → Store; log out. Phone B: log in as **Apple-2** → Store. One short All at Once game: Apple-1 hosts (Phone A), Apple-2 joins (Phone B), 2 rounds | Apple-1: free month **unclaimed** (Free card visible) — **do not tap it**. Apple-2: free month **used**. The game works end to end. Note: Apple-1 used 1 of 4 daily host credits (refreshes at midnight CET) |
| **P5** | Cleanup | Delete open lobbies; log both phones out of the Apple accounts | PROD SQL: no active lobby rows for T1/T2/Apple-1/Apple-2 |

## Not repeated (with reason)

| Test | Reason |
|---|---|
| Registration + confirmation emails (P8) and account deletion (P7) | Server, emails and `delete-account` unchanged since Build 42 (PASS). The Create Account form itself passed FI5 on Build 44 |
| Ghost-player regression in legacy rooms (P2 on #42) | Code unchanged; L2 passed on Build 44 |
| Hints reveal (P4 on #42) | Unchanged |
| Build 40 joining a v2 room (P6 on #42) | Server rule 0070 unchanged; L1 passed on Build 44 |
| Era slider, Generic Filter, Focused Input | Same app code as Build 44 (passed G6); environment-independent |
| Forced update | Passed R11 on Build 44; activation in PROD is step 19 (`{"ios": 45}`), after release |

## Accepted limitations (carry into release notes for support)

- Non-host leftover lobby from 1.0.0 → "Already in a game" once after updating; log out and back in clears it.
- After updating, iOS may briefly show the old blue launch image until it refreshes its snapshot.
- Parent Control: mature content ON by default; an explicitly saved 1.0.0 choice is kept.

**G8 PASS** when P1, P1b, P2, P3 and P4 pass and P5 leaves PROD clean.
