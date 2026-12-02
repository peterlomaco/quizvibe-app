# S8 — Fresh installs run the embedded (standard-embed) bundle first

## Verified behaviour

The Build 45 IPA `Expo.plist` contains:
- `EXUpdatesCheckOnLaunch = ALWAYS`
- `EXUpdatesLaunchWaitMs = 0`
- `EXUpdatesEnabled = true`
- channel `production`

What follows from these settings:
- **Every launch starts immediately** with the newest bundle already on the device. It does not wait for the network (`LaunchWaitMs 0`).
- **A new update is downloaded in the background** during that session. It is **applied on the next cold start**.
- **A fresh App Store install** (also a reinstall, a new phone, or "Offload App" + reinstall) therefore runs the **embedded Build 45 bundle** for its whole first session. That bundle uses the **standard `www.youtube.com` embed**.
  - S8 takes effect only from the first cold start after the download has completed.
- **Delays before S8 takes effect:**
  - offline or failed downloads keep the device on the embedded bundle;
  - iOS keeping the app suspended (no cold start) delays S8 further;
  - an `update:roll-back-to-embedded` puts every device back on the standard embed.
- **No telemetry shows the share** of sessions that run the embedded vs the S8 bundle. It can't be measured with the current design.

**Conclusion: S8 delivered by OTA cannot give privacy-enhanced playback from the first launch.** Only a native build that embeds S8 can.

## Implications

| Area | Implication |
|---|---|
| **Privacy-enhanced coverage** | Not 100 %. Each install's first session (often its first game) uses the standard embed. Coverage after that depends on cold starts and network. |
| **ASC "Tracking = No"** | Must hold for the binary as submitted, whose embedded bundle uses the **standard** embed. For that embed, "No tracking" stays *defensible but unverified* (audit, phase 1): Google may personalise ads, while we send Google no identifiers and the WKWebView store is app-isolated. S8 strengthens the position for most later sessions; it does not remove the first-session exposure. |
| **EU consent** | The open legal question (device storage and data sharing on player load, autoplay, pre-warming) applies to **both** embeds, so the first-session standard embed doesn't change the question. It does mean any consent solution must also cover the embedded bundle, which is only possible by native build or by gating YouTube in a later OTA (that also doesn't cover the first session). |
| **App Review** | The reviewer's first launch runs the embedded bundle: standard embed, no S8. They see S8 only after a cold restart once the OTA has downloaded. Nothing in S8 changes declared functionality. Advertising = Yes and the policy text should describe YouTube **without** claiming privacy-enhanced mode for all playback. |
| **Rollback to embedded** | Restores the standard embed for **all** devices. Use it only for a confirmed playback regression, and then re-check the policy text. |

## Options for the Final Release Gate

| Option | Coverage | Cost / risk |
|---|---|---|
| **A. Build 45 + S8 OTA** (current plan) | All sessions after the first cold start following the download | First-session exposure documented; policy wording must not over-claim |
| **B. Build 46 with S8 embedded** before public release | 100 % from the first launch | New native build, new review, new fingerprint (S8 becomes part of it), full regression. Conflicts with "Build 45 remains the release candidate" |
| **C. A + S8 embedded in the next planned native build** (Q1 2027 Xcode 27 build) | As A until then, then 100 % | Exposure window limited to the time until the next native release |

**Recommendation:** C. Keep Build 45 as the release candidate, ship S8 by OTA, and make S8-embedded a requirement of the next native build. Document the first-session exposure in the release log.

**Privacy Policy wording (Text A):**
- Describe the player as "YouTube's embedded player"; say Google may collect data and use cookies and may show ads.
- Add "where available, the privacy-enhanced (youtube-nocookie) mode is used".
- Never say that all playback uses privacy-enhanced mode.

## Not changed
- Advertising = Yes in ASC.
- No timer or scoring change.
- No native build.
