# G8 results — PRODUCTION Build 45 (2026-12-01)

Phones: **Phone A** = App Store 1.0.0 (Build 40), upgraded to TestFlight 1.0.1 (45). **Phone B** = TestFlight 1.0.1 (45), fresh install.
Accounts (dedicated PROD test accounts):
- **T1 = Prolow** (Phone A; Phone B for P1b);
- **T2 = Peter-100** (Phone B).

Peter-1 was not usable as T1 (no host credits left, free month used); Proflow-1 no longer exists in PROD.

| # | Result | Notes |
|---|---|---|
| Setup | **PASS** | Phone A: App Store 1.0.0 (no TestFlight dot, old design). Phone B: TestFlight 1.0.1 (45), Icon A, gold splash. Peter-100 and Prolow confirmed in PROD (read-only SQL) |
| **P1** real App Store 1.0.0 → 45 upgrade, host-only ledger fix | **PASS** | On 1.0.0, Prolow hosted lobby **MC24RU**, force-quit → PROD SQL: the only active row, `player_id 1`, `is_host true`, `has_left false`, `updated_at` 16:41:49 UTC, `expires_at` 2 Dec 16:41:48. Installed TestFlight 45 over it (no delete): **still logged in, no new login**; mature content **ON**; Start New Game → **no "Already in a game"**, new lobby **BM15SU**; SQL after: **MC24RU gone**, only BM15SU. Launch image: old blue cached image on the **first** open; after force-quit + reopen, **gold** (accepted limitation — cleared after one relaunch here) |
| **P1b** same account on two Build 45 phones (other-device protection on PROD) | **PASS** | Phone B logged in as Prolow and hosted; Phone A (Prolow) Start New Game → "Already in a game" (OK only); B's lobby untouched; after B deleted its lobby and logged out, A could host. SQL afterwards: one active Prolow host row **ZR03LV** (16:48:33 UTC) — removed in P5 cleanup |
| **P2** PROD configuration | **PASS** | `feature_gates` = `{"allAtOnce":"everyone","multiplayerV2":true}` (updated 2026-12-01 10:30 UTC, cutover); **no** `min_supported_build`; `free_premium_promo` = `{"until":"2026-12-31T22:59:59Z","enabled":true}` and `paid_subscription` = `{"enabled":false}` unchanged since August. Store for Peter-100: free month **Active**, no paid card |
| Observation during P3 setup — other-device protection | **PASS (expected behaviour)** | On fresh-installed Phone B, Peter-100 got "Already in a game": PROD had an active host lobby **FS04YZ** created by Peter-100 at 13:09 UTC on **another installation** (earlier test session, game not started). SQL confirmed FS04YZ contained only Peter-100. Documented remedy: log out → log in on Phone B (leaves all of the account's lobbies) → 0 active rows → hosting worked |
| **P3** combined multiplayer smoke (host Peter-100 on Phone B, Prolow on Phone A) | **PASS** | All at Once 2 rounds → Re-match → re-match game; 1 by 1 with a host-device guest (no re-match offered with a guest, by design); YouTube clips with sound and end logo; Icon A on both phones, gold splash on the fresh install |
| **P4** Apple review-account readiness | **PASS** | Store: Apple-1 free month **unclaimed** (Free card, not tapped); Apple-2 free month **Used**. Pre-check SQL: **0 active lobby rows** for Apple-1/Apple-2. Short All at Once game: Apple-1 hosted on Phone A, Apple-2 joined on Phone B (own device), 2 rounds, end to end. Apple-1 used 1 of 4 daily host credits (refreshes at midnight CET) |
| **P5** cleanup | **PASS** | Logged out of Apple-1/Apple-2; Prolow and Peter-100 logged in and out (leaves all of the account's lobbies, incl. ZR03LV and the P3 lobbies). PROD SQL: **0 active lobby rows** for Prolow, Peter-100, Apple-1, Apple-2. No other users' lobbies touched, no manual deletes |

**G8: PASS (2026-12-01).** P1, P1b, P2, P3, P4 passed; P5 left PROD clean. No PROD config change, no OTA, no forced update, no migration. Apple-1's free month still unclaimed, Apple-2's still used.

Accepted limitations (unchanged, see the G8 checklist): non-host Build 40 leftover → one "Already in a game" (log out/in clears it); old blue launch image may show once after updating; mature content ON by default, saved 1.0.0 choice kept.
