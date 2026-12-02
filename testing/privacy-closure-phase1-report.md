# Privacy Closure — Phase 1 report (2026-12-02)

Scope approved by Peter 2026-12-02 for this phase:
- Build 40 vs Build 45 IPA comparison;
- S8 (YouTube privacy-enhanced mode) on an isolated STAGING branch;
- design corrections for S1–S7;
- the age-rating advertising check.

Not done in this phase: PROD changes, OTA, migrations, website changes, builds, submission.

## 1. IPA comparison (Build 40 vs Build 45)

**Artifacts compared:**
- The Build 40 artifact (EAS `6ec26320`) **expired on 2026-11-13**; EAS returns `NoSuchKey`.
- Proxy used: **Build 40-compat** (EAS `9e504e22`, commit da3f18c).
  - It is b6d08cc (Build 40) plus two test-only commits that change only `app.json` (`runtimeVersion` string, `buildNumber`) and `eas.json`.
  - `package.json`, the lockfile, `patches/` and `modules/` are identical, so the native code is identical.
  - Both builds were made with SDK iphoneos26.5 / Xcode 26.6.
- Build 45: EAS `2ada6ee8`, d12318a.

**Results:**
- **Same 14 frameworks, byte-identical sizes:** ExpoFileSystem, ExpoFont, ExpoImage, ExpoModulesCore/JSI/Worklets, React, ReactNativeDependencies, SDWebImage (+AVIF/SVG/WebP coders), hermesvm, libavif.
- **Same resource bundles; no newly introduced SDK.**
- **All 14 privacy manifests identical.**
- **Required-reason API symbols per binary are identical.** Only the main executable differs in size (JS/app code).

**Gaps that exist in both builds:**

| Gap | Apple's documented requirement | Enforcement | Present in live Build 40 |
|---|---|---|---|
| ExpoFileSystem.framework uses DiskSpace (`NSFileSystemFreeSize/Size`) and FileTimestamp, but `ExpoFileSystem_privacy.bundle` has no xcprivacy | Per binary; the app-level manifest does not cover a dynamic framework | Hard rejection only for a newly added listed SDK; ExpoFileSystem is not on the list | yes |
| SDWebImage.framework (FileTimestamp) and hermesvm.framework ship no manifest; both are on Apple's commonly-used-SDK list | Listed SDKs must include a manifest (and signature) | ITMS-91061 applies when a new app includes one or an update **adds** one; neither is added | yes |
| libavif (FileTimestamp `stat`) has no manifest | Per binary | Not enforced (not listed) | yes |
| expo-updates / expo-eas-client: collected data not in any manifest | ASC App Privacy is the binding declaration | n/a | yes |

**Remaining risk:**
- **Against enforcement: low.** Build 45 adds nothing; the identical set passed processing and review as Build 40 (approved and live).
- **Against Apple's written requirements: Build 45 is not fully conformant.** It has the per-binary required-reason declarations missing for ExpoFileSystem, SDWebImage, hermes and libavif. Apple says the rules "will expand to include the entire app binary".
- Submitting Build 45 unchanged is a documented, accepted residual risk.
- **Fix needs a native build** (Expo precompiled-module manifest packaging plus app.json `ios.privacyManifests`) → Q1 2027 Xcode 27 build.

## 2. S8 — YouTube privacy-enhanced mode

**Branch and fingerprint:**
- Branch `feat/yt-privacy-enhanced` (worktree `..\qv-yt-nocookie`) from tag `v1.0.1-build45`. Commit `7159047`, local only, not pushed.
- **Fingerprint:** the artifact (`EXUpdates.bundle/fingerprint`), the EAS record and the clean worktree all give `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1`. The branch with S8 gives **the same hash**.
- `patches/` is untouched; it is part of the fingerprint.

**Enforcement before the iframe loads (two layers):**
1. **Configure.** A script injected at document start (`injectedJavaScriptBeforeContentLoaded`) pre-defines `YT` with a `Player` setter.
   - Verified against Google's live IFrame API (player 21c1f4b5):
     - iframe_api keeps an existing `window.YT`/`YTConfig`;
     - the widget API registers the player via `D("YT.Player",X)` (a plain assignment, so our setter runs);
     - it builds the iframe `src` from `Y(this,"host")` = `options.host`, then `YTConfig.host`.
   - Both are set to `https://www.youtube-nocookie.com` before the iframe exists.
2. **Enforce (authoritative).** react-native-webview iOS calls `onShouldStartLoadWithRequest` for **every frame before it loads** (`RNCWebViewImpl.m`, `isTopFrame` is reported).
   - Our handler cancels any `www.|m.|youtube.com/embed/` navigation, so a standard embed cannot load even if layer 1 fails.
   - Everything else is decided exactly like the library's own handler. Ad frames on Google ad domains are allowed. Top-level youtube.com links open externally (attribution).

**Failure handling:**
- **Fail closed:** after a block, a session-wide latch stops mounting the YouTube WebView ("Video playback unavailable"). The question continues, because timer and answer don't depend on the player.
- **A privacy block is not a clip error:** `onError` is never called. As a result there is no `reportClipError`, no blocklist row, no `failedClipVideoIds`, and no backup-clip swap. Late player errors after a block are ignored.
- **Genuine clip errors and backup clips are unchanged:** pre-game liveness, in-game swap and error reporting all behave as before.
- **No interference with YouTube:** no ad blocking, no player modification or overlay in PROD. The STAGING-only debug badge is keyed on the STAGING Supabase ref / `__DEV__`.

**Tests:**
- `backend/content/test/ytPrivacyEmbed.test.ts`: 32 tests, including a mirror of Google's D()/Y() mechanics.
- Full suite: 38 files, 765 passed, 3 skipped.
- `tsc`: 99 errors, identical to baseline; none in changed files.
- ESLint: one pre-existing error in YouTubeMediaPlayer (`set-state-in-effect`), same as baseline.

**Device checklist:** `testing/s8-yt-privacy-staging-checklist.md`. Device testing needs the separate preview-OTA approval.

**YouTube Developer Policy:**
- Privacy-enhanced mode is a Google-provided option.
- The player is not modified, attribution is intact, ads are not blocked (III.I.5), there are no overlays, and the RMF Referer/origin is unchanged.
- The privacy policy must still disclose YouTube API use, cookies or device storage, and possible ads (III.A.2).

**Ads and tracking:**
- Ads can still appear in privacy-enhanced mode. Google says that if they do, "those ads will likewise be non-personalized". Views are not used to personalise ads outside the app.
- That makes ASC **Tracking = No** supportable on Google's stated terms.

**Remaining uncertainties:**
- Google does not state what cookies or local storage the nocookie player writes. Third-party reports say `yt-remote-device-id` is written to localStorage even in nocookie mode.
- With autoplay, "playback data collection and sharing will … occur upon page load" (Google).
- Google's server-side use of IP and device data can't be verified by us.
- Google's player parameters page notes that EEA users fall under the **EU User Consent Policy**. Whether device storage by the embedded player needs a consent mechanism (ePrivacy art. 5(3)) is a **legal question for counsel**.
- The optional `incognito` WebView (non-persistent store) would limit persistence across sessions. It is kept as a separate change.

## 3. Age rating — Advertising
- Apple's questionnaire has an "Advertising" capability (API `advertising`), defined as "Paid promotion of products or services within the app" (banner, video, playable, rich-media and native ads).
- Apple does not address ads served inside third-party embedded content.
- Advertising is permitted at 4+, so selecting it does not appear to raise the rating, though Apple does not say so explicitly. It is disclosed to parents.
- **Recommendation:** answer **Yes**. YouTube in-stream ads can play inside QuizVibe's player, so "No" risks a mismatch with what reviewers or users see. Peter decides.

## 4. Revised design for S1–S7 (not implemented)

1. **External deletion ledger.**
   - The delete transaction writes a ledger row (pseudonymous `HMAC(uid)`, timestamp, job id) **and** an outbox row in the same transaction.
   - A worker copies each entry to an off-database store (Supabase Storage object per entry, not part of `pg_dump`) with retry and backoff.
   - An entry is marked `exported` only after it is read back.
   - **Daily reconciliation:**
     - every DB ledger row must have an exported object, and every object a row;
     - any gap older than 1 h raises an alert (operator query plus an email to info@);
     - **no deletion can be silently absent from the external ledger.**
   - The HMAC pepper is stored in Vault and in Peter's password manager.
2. **Ledger retention** = until older than the **oldest retained backup** in the backup registry, plus a margin.
   - An incident or legal hold on any backup pauses purging.
   - A missing or unreadable registry means no purge.
   - The registry is updated by the backup procedure (create / delete / hold / release).
3. **Scoped pseudonyms** (approved): one random ID per (deleted user, H2H match) and per (deleted user, marathon), used consistently inside that scope.
   - Survivors see separate "Deleted player" groups.
   - Pseudonymised marathon participants are `dismissed`.
4. **Pseudonym registry:** `pseudonym_registry(id, scope_type, scope_id, created_at)` holds no user data and is cascade-deleted with its scope.
   - Integrity report: any `user_id` that is in neither `auth.users` nor the registry is an orphan. Orphans are alerted, never auto-fixed.
5. **RevenueCat separation.**
   - Separate RC projects and secret keys for STAGING and PROD; the STAGING Supabase never holds a PROD key.
   - The worker uses API v2 with an explicit `project_id`.
   - At startup it checks the pair (Supabase ref, RC project) and refuses and alerts on a mismatch.
   - Success is 2xx or 404; otherwise backoff, a terminal `failed` state and an alert.
6. **Irreversible vs reversible.**
   - Reversible: code, schema, cron definitions, edge-function versions, OTA.
   - Irreversible: row deletion, pseudonymisation, nulling IDs, HMAC replacement / dropping plain-text columns, guest deletion.
   - Every irreversible step goes through: STAGING dry run → PROD report-only counts → Peter's go citing the counts → encrypted dump plus registry entry → run → post-run reconciliation.
   - New retention crons soak in report-only mode before switching to delete mode.

## 5. Decisions and approvals requested
- **Preview OTA** of `7159047` to STAGING Build 44, so the device checklist can run.
- **Age rating Advertising:** Yes (recommended) or No.
- **Residual manifest risk:** accept it for Build 45 and fix in Q1 2027.
- **EU consent / device storage by the YouTube player:** legal review; decide on `incognito`.
- **Next gate:** S1–S7 implementation per the revised design (STAGING first).
