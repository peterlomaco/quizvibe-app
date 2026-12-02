# S1–S3 — Detailed implementation proposal (data retention and minimisation)

**Status:** proposal only. Nothing is implemented, migrated or scheduled.
**Scope:** server-side only. No app code, OTA or native change. Build 40 and Build 45 keep working, because no RPC, edge-function response or table the clients read changes shape.

## Principles applied to every step
- **STAGING first.** Each step runs on `quizvibe-staging` with the tests listed, then waits for Peter's review.
- **PROD report-only first.** A read-only count query (or the cron in report-only mode) shows the exact affected rows. **Peter approves those counts** before anything destructive.
- **Encrypted backup before every irreversible PROD step.**
  - `pg_dump` into an AES-256 7-Zip archive (or a BitLocker volume).
  - The pepper (S3) and passwords stay in Peter's password manager.
  - Each backup gets an entry in the backup registry (date, purpose, planned deletion date, hold flag).
- **Post-run reconciliation.** Counts before and after must match the approved numbers.
- **Code and schema are reversible; data operations are not.** Each step below lists both parts separately.
- **Migration rules:**
  - explicit `grant` / `revoke` (0058/0059);
  - idempotent `cron.unschedule` / `cron.schedule` (0006 pattern);
  - **no dependency on 0068**, which is in STAGING only.
- **`supabase/check-migrations.sql`** gets one row per new migration.
- **Proposed numbering:** `0071` (S1), `0072` (S2), `0073` (S3a), `0074` (S3b cleanup).

## Retention job pattern
- **Report-only phase.** The job writes counts to a new `retention_audit (job, run_at, eligible_rows, deleted_rows, mode)` table, with grants to service_role only.
- **Delete phase.** After a soak (STAGING 2 days; PROD ≥ 3 days, ≥ 7 for S2) and Peter's approval of the observed numbers, the same job is rescheduled in delete mode.
- **Batching.** Deletes run in batches (e.g. 5,000 rows per run) to avoid long locks.

---

## S1 — Guest-signup IPs and expired re-match requests (`0071`)

### Affected data
- **`public.anon_signup_attempts` (ip, created_at).** Plain-text IP addresses. Today a row is only removed when the same IP signs up again; IPs that never return are kept forever.
- **`public.competition_rematch_requests`.** `host_user_id`, `accepted_user_ids` (real uids), room code. Their `expires_at` (5 minutes) is only a read filter; nothing deletes the rows.

### Change
| Job | Schedule | Delete mode |
|---|---|---|
| `retention-anon-signup-ip` | hourly, `5 * * * *` | `delete from anon_signup_attempts where created_at < now() - interval '24 hours'` |
| `retention-rematch-requests` | hourly, `10 * * * *` | `delete from competition_rematch_requests where expires_at < now() - interval '24 hours'` |

### Dependencies and compatibility
- **anon-signup** (rate limit 5 per IP per hour) only reads the last hour, so the 24 h purge has no effect on it.
- **Re-match requests** are in the Realtime publication. A DELETE event makes clients re-fetch (`subscribeToRematchRequests`, `event: '*'` → `onChange()`), identically in Build 40 and Build 45. Only rows expired for more than 24 h are touched, so active requests (the partial unique index on `status = 'active'`) are unaffected.
- **Privacy Policy:** the IP line becomes "deleted after 24 hours" once S1 is live in PROD.

### STAGING tests
1. **Rate limit:** 6 guest sign-ups from one IP within 1 h. The 6th is refused, the first 5 succeed.
2. **Guest flow:** Build 44 guest host plus guest join still work.
3. **Backdated rows:** insert test rows aged 25 h and 23 h. Report-only counts only the 25 h row; delete mode removes only it.
4. **Re-match:** a full Marathon re-match (request → accept → start) works. A request expired 25 h ago is deleted. One that expired 1 h ago is kept. A client with the Marathon screen open doesn't break when the DELETE event arrives.

### PROD report-only query (Peter runs it, read-only)
```sql
select (select count(*) from public.anon_signup_attempts where created_at < now() - interval '24 hours') as ip_rows_eligible,
       (select count(*) from public.competition_rematch_requests where expires_at < now() - interval '24 hours') as rematch_rows_eligible;
```

### Rollback
- **Reversible:** unschedule both jobs; drop `retention_audit` if it's unused.
- **Irreversible:** deleted IP rows and expired requests can't be restored. Both are low value: rate-limit history and ephemeral invitations.

### Approval gates
G-S1a STAGING apply → G-S1b STAGING tests reviewed → G-S1c PROD counts approved → G-S1d PROD apply (report-only) → G-S1e switch to delete mode.

---

## S2 — Question statistics and clip-report minimisation (`0072`)

### Affected data
- **`public.question_answers`.** One row per answer: `user_id` (registered users and guests), `question_id`, `is_correct`, `created_at`. Kept forever.
  - No client reads it: SELECT `using (false)`.
  - The `question_difficulty` view has **no consumer** in the app, backend or edge functions, and grants are revoked.
- **`public.clip_playback_errors`.** `reporter` uid (no FK) plus video, platform, game mode and time. Kept forever.

### Question answers: how long is `user_id` needed?
**0 days.** Nothing reads it; it is only part of the insert policy.

### Don't assume nulling makes it anonymous
- A raw row still has an exact `created_at`, the `question_id` and `is_correct`.
- H2H keeps `remote_match_answers` (with uid) and the match's `question_ids` for up to 24 months (S7). Matching on question and timestamp could therefore re-link a raw row to a person.
- **So raw rows are also aggregated per day, and raw rows older than 30 days are deleted.** Only the daily aggregates are kept indefinitely.

### Change
1. `BEFORE INSERT` trigger on `question_answers`: `new.user_id := null`.
   - The insert policy (`user_id = auth.uid() or user_id is null`) is checked after BEFORE triggers, so inserts from Build 40 and Build 45 (which still send `auth.uid()`) succeed.
2. **One-time backfill:** `update question_answers set user_id = null where user_id is not null`. Irreversible; needs a report-only count first.
3. **Aggregate table:**
   - `question_stats_daily (question_id text, day date, answers int, correct int, primary key (question_id, day))`;
   - grants to service_role only.
4. **Daily job `retention-question-stats`:**
   - upserts the aggregates for full days older than 1 day;
   - then deletes raw rows older than 30 days whose day is already aggregated.
5. **`question_difficulty` view** recreated over `question_stats_daily` plus the raw rows of the last 30 days. Same columns; grants stay revoked.

### Clip reports
- **Daily job `retention-clip-reporter`:** `update clip_playback_errors set reporter = null where reporter is not null and created_at < now() - interval '30 days'`.
- **Monthly job `retention-clip-rows`:** `delete from clip_playback_errors where created_at < now() - interval '24 months'`.
- **No effect on the clip checks:**
  - The rate limit uses the last hour (PROD, 0056) or the last 24 h (STAGING, 0068).
  - The PROD check-clips blocklist reads `video_id` / `error_code` / `cleared` within **30 days** and **never uses `reporter`** (`dc9ed26`).
  - STAGING `clip_blocklist` uses 7 days.

### Dependencies and compatibility
- No client reads either table.
- `reportClipError` and the question-answer inserts keep working unchanged in Build 40 and Build 45.
- The S4 trigger (later) will null `reporter` immediately on account deletion; S2 doesn't depend on it.

### STAGING tests
1. Play a game on Build 44: answers are inserted with `user_id` null; no client error.
2. Backfill: report-only count, then apply. No `user_id` remains.
3. Aggregates from backdated raw rows (aged 2 and 31 days):
   - aggregate counts are correct;
   - only already-aggregated rows older than 30 days are deleted;
   - running the job twice gives no double counting (idempotent upsert).
4. Clip reports:
   - a new report still inserts (reporter set);
   - a backdated row aged 31 days has its reporter nulled;
   - one aged 25 months is deleted;
   - the pre-game check still swaps a reported dead clip (STAGING blocklist).

### PROD report-only query
```sql
select (select count(*) from public.question_answers where user_id is not null) as qa_with_user,
       (select count(*) from public.question_answers) as qa_total,
       (select count(*) from public.question_answers where created_at < now() - interval '30 days') as qa_raw_older_30d,
       (select count(*) from public.clip_playback_errors where reporter is not null and created_at < now() - interval '30 days') as clip_reporter_eligible,
       (select count(*) from public.clip_playback_errors where created_at < now() - interval '24 months') as clip_rows_eligible;
```

### Rollback
- **Reversible:** drop the trigger, unschedule the jobs, recreate the original `question_difficulty` view (0021 definition).
- **Irreversible:** nulled `user_id`/`reporter` values and raw rows deleted after aggregation can't be restored. The aggregates keep the statistical value.

### Approval gates
G-S2a STAGING apply → G-S2b tests reviewed → G-S2c PROD counts approved → G-S2d PROD: trigger + aggregate table + jobs in report-only → G-S2e backfill + switch to delete mode (encrypted backup first).

---

## S3 — HMAC-protected deleted-account tombstones (`0073` transition, `0074` cleanup)

### Affected data
- `public.deleted_account_tombstones`: `email_hash` = unsalted `sha256(lower(trim(email)))` (dictionary-attackable), and `player_name` in **plain text**.
- Retention: 365 days (cron `deleted-tombstone-purge`, unchanged). Tombstones are treated as personal data.

### Design
1. **Pepper.** A random 32-byte secret, **separate for STAGING and PROD**.
   - Generated by Peter (e.g. `openssl rand -hex 32`) and stored in his password manager.
   - Stored in Supabase Vault as `tombstone_pepper` (`vault.create_secret`, run by Peter in the SQL Editor; never in the repo).
   - **Losing the pepper makes every tombstone useless.** Rotation requires a re-hash plan and is out of scope.
2. **New columns** `email_hmac`, `name_hmac` (nullable during the transition), with indexes.
   - `email_hmac = hmac(email_hash, pepper, 'sha256')`, i.e. HMAC over the existing sha256 hex, so old rows can be backfilled without the email.
   - `name_hmac = hmac(lower(trim(player_name)), pepper, 'sha256')`.
3. **`record_tombstone(p_email text, p_name text)`.** SECURITY DEFINER, execute for service_role only. Computes and inserts **only** the HMACs, never plain text. **Raises if the pepper is missing**, so the deletion fails visibly and can be retried rather than silently losing the block.
4. **`_is_tombstoned` during the transition:** matches either (old `email_hash`/`player_name`) **or** (new HMACs).
   - `email_exists`, `player_name_exists` and `handle_new_user` keep their signatures, results and error string (`registration_blocked_deleted_account`).
   - Build 40 and Build 45 sign-up behave identically.
5. **delete-account edge function.** Redeployed to call `record_tombstone` instead of computing `sha256Hex` and inserting plain text.
   - Response contract unchanged (`200 {ok:true}`; failure non-2xx), which is what both builds read.
   - Verify JWT stays **off**; check the Code tab after deploy.
6. **Backfill.** Compute the HMACs for all existing rows.
7. **`0074` cleanup**, after verification and Peter's approval:
   - `_is_tombstoned` checks HMACs only;
   - make the HMAC columns NOT NULL;
   - **drop `email_hash` and the plain-text `player_name`**;
   - update the support snippet (release by name: `where name_hmac = encode(hmac(lower('Anna-42'), <pepper>, 'sha256'), 'hex')`, run as postgres).

### Pepper-missing behaviour (decision for Peter)

| Path | Proposed |
|---|---|
| `record_tombstone` (deletion) | **Fail closed:** raise. The account isn't deleted and the user sees the existing "Could not delete account" error with retry. |
| `_is_tombstoned` (sign-up checks) | **During the transition:** the old columns still match, so no gap. **After `0074`:** raise in `handle_new_user` (blocks all sign-ups) or fail open (allows blocked users to re-register). Recommendation: fail open plus a mandatory pre-cleanup check that the pepper exists, because blocking every sign-up is the larger harm. |

### Dependencies
- pgcrypto (`extensions.hmac`) already exists (0060).
- Supabase Vault.
- The edge-function redeploy must follow `0073` (the RPC must exist first).
- `0074` must wait until the backfill is complete and all new tombstones carry HMACs.

### STAGING tests
1. **Pepper present.** Delete a STAGING test account (Build 44):
   - the tombstone row has HMACs only (no plain text, no sha256);
   - `200 {ok:true}`;
   - the client signs out.
2. **Re-registration with the same email or the same Player Name is blocked**, with the existing message. Also with different letter case and surrounding spaces.
3. **Backfilled old rows still block** (email and name).
4. **Free names and emails are unaffected:** `email_exists` / `player_name_exists` give identical results before and after for a fixture set.
5. **Pepper removed temporarily (STAGING only):** deletion fails visibly (non-2xx, client error message), nothing is deleted, and it succeeds after the pepper is restored.
6. **After `0074` on STAGING:** tests 2–4 again, the support release snippet works, and the 365-day purge cron still runs.
7. Build 40 compatibility: no Build 40 device is available. It is covered by the unchanged RPC signatures and edge-function response contract. Optional if Phone C becomes available.

### PROD report-only query
```sql
select count(*) as tombstones_total,
       count(*) filter (where deleted_at > now() - interval '365 days') as active
from public.deleted_account_tombstones;
```

### Rollback
- **`0073` (reversible):**
  - restore the 0060 function bodies;
  - redeploy the previous delete-account (`supabase/rollback/` copy saved before the deploy);
  - the HMAC columns can stay unused.
  - New tombstones written in the meantime have **no** sha256/plain-text value. Before rolling back they must be re-checked: they keep blocking only via HMAC. Accepted limitation: roll back within hours, not weeks.
- **`0074` (irreversible):** the plain-text names and sha256 values are dropped and can't be restored. From then on the pepper is required for every check.

### Approval gates
G-S3a pepper created in STAGING Vault (Peter) → G-S3b `0073` + edge function on STAGING → G-S3c tests 1–5 reviewed → G-S3d PROD pepper + `0073` + backfill + edge function (encrypted backup first) → G-S3e soak ≥ 7 days → G-S3f `0074` STAGING → test 6 → G-S3g `0074` PROD (backup first; irreversible).

---

## Recommended order
1. **S1** first: lowest risk, and it makes the "24 h IP" policy line true early.
2. **S2.**
3. **S3** last: highest risk, because of the edge-function redeploy and the pepper.

None depends on another, so they can be gated independently.
