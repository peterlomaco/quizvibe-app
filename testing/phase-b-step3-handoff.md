# Handoff — PROD cutover Phase B Step 3 (backup before migration 0060)

Written 2026-11-30. This handoff continues the 1.0.1 PROD cutover in a new session. The source of truth is
[build41-release-readiness.md](build41-release-readiness.md), sections 8–8.1.

## Status update 2026-11-30 (end of the step-3 session)

Steps 1–6 are **done and approved by Peter**:
- the backup is taken, test-restored locally and verified;
- `supabase/rollback/0060_revert.sql` is reviewed and proven locally (0060 → revert);
- the PROD database password has been reset.

Results and the full restore procedure are in readiness 8.1. What remains is the 3b checkpoint and the App Store Connect check, both right before step 4. Step 4 needs Peter's explicit go.

## Where we are (as written at the start of the session)

- **Nothing in PROD has changed.**
  - master is untouched (`0c5c667`).
  - The production OTA channel still points to `e80008e0`.
  - Build 42 is in App Store Connect (EAS `638dc7a6`, runtime `32682a4`) and has **not** been submitted for review.
- **Release branch:** `fix/auth-session-integrity`, HEAD `a4d6ab9`. The tag `v1.0.1` points to `9bcbd1b`.
- **Separate work:** `feat/focused-input` (head `ab58c4e`) is pushed but not merged. It is not part of the cutover.
  ⚠ The working copy is currently checked out on `feat/focused-input`. Run `git switch fix/auth-session-integrity`
  before any cutover work.
- **Phase A (read-only checks): PASS.**
  - Missing migrations are exactly 0013, 0016, 0017, 0060 and 0062–0070.
  - 0061 is not applied.
  - `app_config` holds only `free_premium_promo` and `paid_subscription`.
- **Backup decision:**
  - The PROD project is on the **Supabase FREE plan**, so PITR is **not available**.
  - Peter chose a **full database dump** (roles, schema, data, including auth) as the secondary safety net.
  - The **primary rollback** is a targeted `supabase/rollback/0060_revert.sql`, which is not written yet.
- **Tools:**
  - Supabase CLI 3.4.0 is available via `npx supabase`.
  - Docker Desktop is installed **per user**: `C:\Users\46725\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`. It is not on PATH in older shells.
  - **The engine was not running** when this was written. Start Docker Desktop and wait for "Engine running".

## Standing constraints (unchanged)

- No PROD changes, no restore, no migration, no production OTA, no build, no submission and no master merge without Peter's explicit go for each step.
- Do not run 0060 until Peter has approved the backup and its verification.
- Credentials and user data must never be committed, logged or pasted into chat. Peter types the database password himself in his own terminal.
- Backup files are stored **outside the repo** and outside OneDrive.

## What 0060 does (why the backup scope looks like this)

`supabase/migrations/0060_deleted_account_tombstones.sql`:
- creates the table `public.deleted_account_tombstones`;
- creates the functions `_tombstone_email_hash` and `_is_tombstoned`;
- creates the pg_cron job `deleted-tombstone-purge`;
- **replaces** `email_exists`, `player_name_exists` and `handle_new_user`.

After 0060, `delete-account` is redeployed (Verify JWT OFF).

What the dump does **not** cover, and why that matters here:

| Not in the dump | How it's covered |
|---|---|
| Edge Function code | Save the current `delete-account` code from the dashboard's Code tab first (step 2) |
| Storage files | Only the unused 0018 bucket exists; 0060 doesn't touch Storage |
| Secrets, Vault, project and auth config | 0060 doesn't change them |
| `cron.job` contents | Save the job list in step 2, because 0060 adds a job |

## Next steps (in order)

1. **Docker check.** Start Docker Desktop and wait for "Engine running". Claude then runs `docker info` (read-only).
2. **3c capture** (read-only, Peter runs it in the PROD SQL Editor and exports CSV/screenshots to the backup folder):
   ```sql
   select p.proname, pg_get_functiondef(p.oid) as definition, p.proacl::text as acl
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('email_exists','player_name_exists','handle_new_user','_is_tombstoned','_tombstone_email_hash')
   order by p.proname;
   select jobid, jobname, schedule, command, active from cron.job order by jobid;
   ```
   Also copy the current `delete-account` code from Edge Functions → delete-account → Code.
3. **Claude writes `supabase/rollback/0060_revert.sql`** from the 3c output:
   - restore the three function definitions and their grants exactly as they were;
   - unschedule `deleted-tombstone-purge`;
   - drop the tombstone helpers and the table;
   - restore the old `delete-account` code.

   Peter reviews it. Use `0068_revert.sql` for the style.
4. **Backup folder** (Peter):
   `C:\Users\46725\QuizVibe-Backups\2026-11-30-pre-0060\`, outside the repo and not synced to OneDrive.
   Lock it down to Peter's user with `icacls`, for example:
   ```powershell
   icacls "C:\Users\46725\QuizVibe-Backups" /inheritance:r /grant:r "$env:USERNAME:(OI)(CI)F"
   ```
5. **Dump** (Peter runs this in his own terminal and enters the password himself; never paste the connection string into chat). Use the **session pooler** connection string from Dashboard → Connect:
   ```powershell
   npx supabase db dump --db-url "<PROD session-pooler URL>" -f roles.sql --role-only
   npx supabase db dump --db-url "<PROD session-pooler URL>" -f schema.sql
   npx supabase db dump --db-url "<PROD session-pooler URL>" -f data.sql --use-copy --data-only
   ```
   Also dump the migration history and the auth data. Check the CLI help first: run `npx supabase db dump --help`
   and confirm the flags for `--schema auth` / `supabase_migrations`.
6. **Verify:**
   - Files are non-empty.
   - Check the table list in the files, using `Select-String` for table names only; never print data.
   - Compare row counts against the 3b checkpoint.
   - **Test restore** into a **local** Supabase (`npx supabase start` in an empty scratch folder, never the PROD link). Load roles, then schema, then data, and compare counts.
   - Then `npx supabase stop`.
7. **3b checkpoint**, run immediately before 0060 so the gap is minimal:
   ```sql
   select now() as checkpoint_utc, pg_current_wal_lsn() as wal_lsn,
          (select count(*) from auth.users) as users,
          (select count(*) from public.profiles) as profiles,
          to_regclass('public.deleted_account_tombstones') as tombstones_table,
          (select count(*) from cron.job where jobname = 'deleted-tombstone-purge') as purge_job;
   select key, value, updated_at from public.app_config order by key;
   ```
   Update readiness section 8.1:
   - PITR is unavailable (FREE plan);
   - the dump strategy is approved;
   - file names, sizes and timestamps (no contents);
   - test-restore result;
   - the rollback file.
8. Peter confirms the App Store Connect status.
9. **STOP.** Present the backup and rollback summary. Step 4 (0060, then the `delete-account` redeploy, then a smoke test with a dedicated test account) runs only after Peter's explicit go.

## After that (unchanged order, readiness sections 8–10)

1. 0060 + `delete-account`.
2. Merge master (GitHub Pages).
3. 0061.
4. Smoke-test Build 40.
5. 0062–0067, then 0069, then 0070.
6. Smoke-test Build 40 again.
7. Confirm-signup template.
8. P1–P8.
9. `multiplayerV2`.
10. Submit for review.

Every step needs a separate go.
