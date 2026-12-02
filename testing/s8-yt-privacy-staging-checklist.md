# S8 — YouTube privacy-enhanced mode: STAGING device checklist

**Branch:** `feat/yt-privacy-enhanced`, commit `7159047`, based on `v1.0.1-build45` (d12318a).
**Runtime fingerprint:** `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`. It matches the Build 45 artifact (`EXUpdates.bundle/fingerprint`) and the EAS build record. The branch re-check also gives the same hash.

**Delivery (needs Peter's separate go):** a `preview`-channel OTA to STAGING TestFlight Build 44 (same runtime). It never touches `production`.
- **Before publishing,** record the current `preview` update group ID. That ID is the rollback target.
- **Rollback:** `eas update:republish --group <previous group id>` on the `preview` branch.

**Devices:**
- Phone A and Phone B: Build 44 with the S8 OTA.
- Phone C: Build 40-compat as a control. It never receives this OTA.

The debug badge (STAGING only) sits in the player's top-left corner:
- **"YT privacy ✓ nocookie"**: the WKWebView navigation guard saw the iframe navigate to `https://www.youtube-nocookie.com/embed/…`.
- **"YT privacy …"**: no embed navigation seen yet.
- **"YT privacy ✗ blocked"**: a standard youtube.com embed was cancelled before it loaded (fail-closed).

## Tests

| # | Test | Steps | Pass |
|---|---|---|---|
| Y0 | OTA received | Kill and start the app twice, then open any YouTube question | Badge visible = new JS is running |
| Y1 | Host enforced | Play ≥10 YouTube clips (Music + Film/TV) | Every clip shows ✓ nocookie. Never "…" while the video plays. Never ✗ |
| Y2 | Playback | Same clips | Starts at `startSec`, plays inline, controls hidden, plays to the end, end-of-clip Q-logo overlay appears |
| Y3 | Autoplay | IndDev non-host (no gesture), and host | Autoplays (muted where the role is muted). The "Tap the play button" hint only appears where it did before |
| Y4 | Mute/unmute | "Audio this device" toggle; host IndDev | Audio follows the toggle mid-clip |
| Y5 | Captions | Clip with a caption track (e.g. Ylvis) | No captions shown |
| Y6 | 1 by 1 | Phone A host + Phone B own-device player | Clips play on the turn owner's and the watcher's devices |
| Y7 | All at Once | A + B | Both play. Countdown and timer in sync |
| Y8 | Single player | A | Music and Film/TV YouTube questions |
| Y9 | H2H | A vs B | Both sides play their clips |
| Y10 | Backup clip | Put a known-dead clip into a test game (STAGING blocklist row or a dead ID) | The pre-game check swaps it before Play. Badge ✓ on the replacement |
| Y11 | In-game clip error | Force an unavailable clip (blocked/removed ID) | "Clip unavailable" popup, question swapped, `clip_playback_errors` row in STAGING. **Badge stays ✓** (a clip error is not a privacy error) |
| Y12 | Referer/origin | All of the above | No error 152/153 ("Video unavailable" without reason) on clips that played on Build 45 |
| Y13 | Attribution | Tap the YouTube logo / title in the player | Opens YouTube externally (app or Safari), as on Build 45 |
| Y14 | Ads | Play ≥10 monetised official music videos | Record whether an ad appears (pre-roll, skippable?) and whether it plays. Ads must not be blocked |
| Y15 | No standard embed | (Desk check) the vitest suite covers the guard; there is no device step to force it | — |
| Y16 | Build 40 control (Phone C) | Join a legacy room / play | Unchanged; no badge |
| Y17 | Regression | Lobby → game → Final Leaderboard → re-match; Hints; Spotify link | No new errors |

## Record per test
Device model / iOS version, pass/fail, screenshot of the badge, and ad observations (Y14).
