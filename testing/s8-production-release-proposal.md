# S8 — Production release proposal (for the Final Release Gate)

**Status:** proposal only. No production OTA is published until Peter's go at the Final Release Gate.
**Unchanged open items:** EU consent (`eu-consent-youtube-brief.md`) and the native privacy-manifest gaps (`privacy-closure-phase1-report.md` §1) stay open for the Final Release Gate.

## 1. Source commit and diff

- **Branch:** `feat/yt-privacy-enhanced` (local, not pushed).
- **Base:** tag `v1.0.1-build45` = `d12318a`, the exact source of Build 45.
- **Candidate:** `d498fe9`. Its app code is **byte-identical to `4b47dd6`, the commit device-tested on STAGING**: `git diff 4b47dd6 d498fe9` touches only `testing/*.md`.
- **Production candidate diff vs Build 45** (`git diff d12318a d498fe9 -- . ':!testing'`):

| File | Change |
|---|---|
| `src/utils/ytPrivacyEmbed.ts` | new, +245 lines: injected host script, navigation policy, session latch, STAGING simulation |
| `src/components/MediaPlayer/YouTubeMediaPlayer.tsx` | +136 / −1: webViewProps wiring, fail-closed render, privacy-block ≠ clip error, STAGING badge |
| `backend/content/test/ytPrivacyEmbed.test.ts` | new, 35 tests (not part of the app bundle) |

No other app, catalogue, server, native or patch file differs.
- **Recommendation:** publish exactly this code. Do not strip the STAGING hook for production: that would ship untested code, and the hook is proven inert in PROD (section 2).

## 2. STAGING-only features cannot activate in PROD

The debug badge, failure simulation and Web Inspector are all gated on one flag:
```ts
const SHOW_PRIVACY_DEBUG_BADGE =
  __DEV__ || (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').includes('tottbiuikbdarsjlpxwn');
```

**Why the flag is false in PROD:**
- **`__DEV__`** is `false` in every release export (`eas update` / `expo export`).
- **`EXPO_PUBLIC_SUPABASE_URL`** is inlined at bundle time. The EAS `production` environment has `https://pyndqehlebtxochwpwex.supabase.co`, verified 2026-12-02 with `eas env:list --environment production`.

**What depends on the flag:**
- **Badge:** rendered only when the flag is true.
- **Failure simulation:** can only be armed by long-pressing the badge. `privacyScriptForMount(false)` always returns the privacy script, even if armed (unit-tested).
- **Web Inspector:** `webviewDebuggingEnabled` is the same flag.

**Evidence from a local production export (2026-12-02, not published):**
- Command: `eas env:exec production "npx expo export --platform ios --clear"`.
- Bundle contains `pyndqehlebtxochwpwex.supabase.co` ✓.
- Bundle contains **no** `tottbiuikbdarsjlpxwn.supabase.co` ✓. The bare ref string occurs once, as the literal inside the flag check.
- `youtube-nocookie.com` and the navigation guard are present ✓.
- The badge texts ("YT privacy", "sim armed") are absent ✓.

### ⚠ Release-procedure finding: stale Metro cache
- The **same** export **without `--clear`** produced a bundle containing the **STAGING** URL and no PROD URL. Metro had reused its transform cache from the earlier `preview` export, where `EXPO_PUBLIC_*` values are inlined.
- An `eas update` run after a STAGING export could therefore ship a PROD update pointing at the STAGING database.
- **Mandatory for this and every production OTA:** export with `--clear`, verify the bundle, then publish that exact export (section 4).

## 3. Runtime fingerprint

| Source | Value |
|---|---|
| Build 45 IPA (`EXUpdates.bundle/fingerprint`) | `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1` |
| EAS build `2ada6ee8` record | `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1` |
| Clean worktree at `d12318a` | `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1` |
| Candidate `d498fe9` (`npx expo-updates fingerprint:generate --platform ios`) | `ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1` |

`patches/` is untouched; it is part of the fingerprint.

## 4. Production target and publication steps

**Target (verified 2026-12-02):**
- Channel `production` → branch `production` (single mapping).
- The branch's only update is `e80008e0`, which is for **Build 40's runtime `4b73aa7…`**. There is **no** production update for `ed3a9cbe`, so Build 45 runs its built-in bundle.
- A production update for `ed3a9cbe` reaches **Build 45 only**: TestFlight 45, App Review and, after release, 1.0.1 users. Build 40 (`4b73aa7`) and Build 42 (`32682a4`) are unaffected.

**Steps, each with Peter's go:**
1. In a clean worktree at `d498fe9` (`git status` empty, no local `.env`), confirm the fingerprint is `ed3a9cbe…`.
2. Run:
   ```
   npx eas env:exec production "npx expo export --platform ios --output-dir dist-prod --clear" --non-interactive
   ```
3. **Verify the bundle** in `dist-prod/_expo/static/js/ios/*.hbc`:
   - contains `pyndqehlebtxochwpwex.supabase.co`;
   - does **not** contain `tottbiuikbdarsjlpxwn.supabase.co`;
   - contains `youtube-nocookie.com`;
   - does not contain "YT privacy".

   Stop on any mismatch.
4. Record the production state: `eas update:list --branch production` shows no update for `ed3a9cbe` (that is the rollback baseline).
5. Publish the verified export:
   ```
   npx eas update --branch production --environment production --platform ios --skip-bundler --input-dir dist-prod --message "1.0.1: YouTube privacy-enhanced mode (S8, d498fe9)"
   ```
6. **Verify after publishing:**
   - `eas update:view <group>`: runtime `ed3a9cbe…`, commit `d498fe9`, platform ios;
   - `eas channel:view production`: `e80008e0` still present for `4b73aa7`.
7. **PROD smoke test** (TestFlight Build 45, a PROD test account):
   - cold start twice;
   - play ≥ 10 YouTube clips across Single, All at Once and H2H;
   - playback normal, **no badge**, no "Video playback unavailable".

   The privacy host can't be seen in PROD (no badge by design). That proof comes from the identical code verified on STAGING plus the bundle check in step 3.

**Timing options for the Final Release Gate:**
- **(a) Before App Review submission (recommended):** the shipped JS matches the ASC answers (Tracking = No). Note that a reviewer's very first launch runs the built-in bundle; the update applies from the next cold start.
- **(b) After approval, before manual release:** App Review sees only the built-in standard embed.

## 5. Rollback

- **Back to the Build 45 built-in bundle (standard embed):**
  ```
  npx eas update:roll-back-to-embedded --branch production --platform ios --runtime-version ed3a9cbe8c5433370b6ae755ac27ba6f99f01ca1 --message "Rollback S8"
  ```
- **Effect:** devices fetch the rollback on the next launch and apply it on the following cold start. Devices that never launched in between keep whatever they had.
- **Consequence:** rolling back restores the **standard** `youtube.com` embed, so the "Tracking = No" rationale and the privacy-policy wording for YouTube would need re-checking. Use it only for a playback regression, not as a routine step.
- **Alternative:** publish a corrected update (same procedure as section 4).

## 6. Test limitations, and are targeted tests needed before production?

| Limitation | Needed before production? |
|---|---|
| Y9 (pre-game swap) not conclusive | **No.** The swap code is byte-identical to Build 45 (section 7) |
| Y10/Y11 (backup clip, in-game error) not run on a device | **No** (same reason). Optional: a STAGING-only forced error with a temporary STAGING blocklist row, needs approval |
| Y15 positive control (real errors still reported) | **No** (same reason) |
| Y19 cookies/storage not observable (no Mac) | **No** for S8 itself. It stays open in the EU consent item |
| Y20 Build 40 not tested on device | **No.** The update targets runtime `ed3a9cbe` only |
| PROD environment | **Yes.** The PROD smoke test in section 4 step 7, after publication |

## 7. Clip-error reporting and backup videos unchanged

- `git diff d12318a d498fe9` touches **no** file outside the player and the new module. `app/quiz.tsx` is unchanged: the pre-game liveness check (`validateSequenceClips`), `handleClipUnavailable`, `reportClipError`, `failedClipVideoIds`, the backup-clip selection and the H2H skip.
- In the player, `handleError` gained a single early return that applies **only** after a privacy block (`isYoutubePrivacyBlocked()`). Without a privacy block, every YouTube error reaches `onError` exactly as in Build 45.
- **Device evidence:** STAGING Y14/Y17 + database checks show **0** false reports when a privacy block occurs.

## 8. Monitoring and rollback criteria in production

**Monitoring gap:** a privacy block is logged only on the device (`console.warn`). There is **no** server telemetry, by design, so it never touches `clip_playback_errors`. A production privacy failure would only surface through:
- user reports ("Video playback unavailable" on every YouTube question);
- the STAGING canary below.

**Monitoring, with no new development:**
1. **STAGING canary.** Keep update `87b40db8` on STAGING Build 44. Weekly, and after any YouTube API news, play 3–5 YouTube clips on Build 44. The badge must be green.
2. **Support signal.** Any report mentioning "Video playback unavailable" is treated as a privacy-failure incident.
3. **Nightly** `youtube-validate` stays as is. It doesn't detect privacy failures.

**Incident criteria and response:**

| Signal | Interpretation | Response |
|---|---|---|
| Canary red on fresh clips, or ≥ 1 credible user report of "Video playback unavailable" on all YouTube questions | Systemic: YouTube API / host change | Fail-closed is protecting privacy, and YouTube questions are unplayable. Peter decides within 24 h: **(i)** keep fail-closed and ship a fixed update, or **(ii)** roll back to embedded (standard embed; re-check the ASC tracking answer and the policy) |
| Single-device report that clears after a restart | Not systemic | Collect device and iOS details; no action |
| Playback broken but no "Video playback unavailable" (black player, endless spinner) | Not a privacy block, possibly a regression | Investigate; roll back to embedded if confirmed widespread |

**Future improvement (not now):** an opt-in, privacy-safe counter of privacy blocks. Also the fairness fix (exclude privacy-blocked questions from score/HCP), already on the backlog.

## 9. Combine with the account-deletion wording correction?

**Today's in-app text overstates deletion:**
- Profile: "Permanently deletes your QuizVibe account and all associated data."
- FAQ: "Everything is permanently deleted …"

**Assessment:**
- The wording must match **server behaviour at the moment it ships** and the **published Privacy Policy** (Text A).
- S1–S3 do not change what deletion removes; only S4 does.
- **Recommendation:**
  - Combine the two into one production update **only if** the corrected wording **and** Privacy Policy Text A are approved at the same Final Release Gate. The wording is text-only, a low-risk add-on to an already verified update, and one update means one rollout and one smoke test.
  - Otherwise ship S8 alone, and ship the wording together with the policy publication later.
- If combined:
  - the wording change goes in a **separate commit** on top of `d498fe9`;
  - the fingerprint is re-verified;
  - a short STAGING check covers the two texts;
  - the same section 4 procedure applies.
