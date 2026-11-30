-- ─────────────────────────────────────────────────────────────────────────
-- ROLLBACK for 0060_deleted_account_tombstones — written 2026-11-30 from the
-- PROD capture taken immediately before 0060 (Phase B step 3c):
--   pg_get_functiondef + proacl of email_exists / player_name_exists /
--   handle_new_user, cron.job list, the deployed delete-account code, and
--   (3c-2) owner / security / config / md5 fingerprints taken in-database.
--
-- ⚠ LINE ENDINGS: this file MUST keep CRLF. PROD stored the original
-- function bodies with CRLF (pasted from Windows); A6 compares
-- md5(pg_get_functiondef) byte-for-byte with the capture. Open the file
-- and paste it as-is; an LF-converted copy makes A6 fail (safe: rollback
-- aborts and nothing changes). Verified offline 2026-11-30: all 3 match.
--
-- DO NOT RUN unless Peter explicitly decides to roll back 0060 on PROD.
-- Not a migration; never part of a normal deploy.
--
-- ORDER (important):
--   0. Prefer a low-traffic moment. Note the time (UTC) you start.
--   1. FIRST redeploy the OLD delete-account Edge Function:
--      Edge Functions → delete-account → Code → replace index.ts with
--      supabase/rollback/delete-account-pre-0060.index.ts → Deploy.
--      Verify JWT stays OFF. Re-open the Code tab and confirm there is no
--      'deleted_account_tombstones' in it.
--      Why first: the NEW function inserts into the tombstone table before
--      deleting and refuses to delete if that fails ('tombstone_failed').
--      If the table were dropped while the new code is live, every in-app
--      deletion would fail (Apple 5.1.1(v)).
--   2. THEN run Section A (required) in the PROD SQL Editor, as one paste.
--      It is a single transaction with a pre-flight and a post-check; any
--      mismatch RAISEs and rolls the whole section back (nothing changes).
--   3. Section B (drop table) is a separate decision — see its note.
--
-- Reverse map of every 0060 change:
--   pgcrypto / citext extensions      → KEPT (see 3c-2 capture: whether they
--                                        pre-existed; harmless either way)
--   table deleted_account_tombstones  → KEPT by Section A; Section B drops it
--     + its 2 indexes, RLS, grants      (indexes/RLS/grants go with the table)
--   _tombstone_email_hash(text)       → DROPPED (A5)
--   _is_tombstoned(text,text)         → DROPPED (A5)
--   email_exists(text)                → RESTORED to pre-0060 body + ACL (A2)
--   player_name_exists(text)          → RESTORED to pre-0060 body + ACL (A3)
--   handle_new_user()                 → RESTORED to pre-0060 body + ACL (A4)
--   trigger on auth.users             → untouched (0060 never recreated it)
--   cron job deleted-tombstone-purge  → UNSCHEDULED (A1)
--   SUPPORT snippet                   → comments only, nothing to undo
--   delete-account Edge Function      → OLD code redeployed (step 1)
--
-- Consistency window (documented risk):
--   * Between step 1 and step 2 the DB still blocks re-registration from
--     EXISTING tombstones, but deletions made in that window write none.
--     Effect: an account deleted in that window can re-register at once —
--     the same behaviour as pre-0060. No error is shown to anyone.
--   * During step 2 the function swap is atomic (one transaction); a signup
--     runs against either the old or the new handle_new_user, never a mix.
--   * Keep the window short (minutes); afterwards check Edge Function logs
--     for delete-account calls between the two timestamps if it matters.
-- ─────────────────────────────────────────────────────────────────────────

-- ══ SECTION A: functions + cron job (required) ═══════════════════════════
begin;

-- A0: pre-flight — refuse to run while anything else still uses the helpers.
--     Function bodies are not tracked in pg_depend, so this checks both
--     pg_depend and the text of functions, policies, views, defaults and
--     check constraints.
do $$
declare
  v_hits text;
begin
  select string_agg(x, '; ') into v_hits from (
    -- objects with a catalog dependency on either helper
    select format('pg_depend: %s', pg_describe_object(d.classid, d.objid, d.objsubid)) as x
    from pg_depend d
    where d.refclassid = 'pg_proc'::regclass
      and d.refobjid in (
        select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname in ('_is_tombstoned','_tombstone_email_hash'))
      and d.deptype = 'n'
    union all
    -- other functions whose body mentions a helper
    select format('function: %s', p.oid::regprocedure)
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog','information_schema')
      and p.proname not in ('email_exists','player_name_exists','handle_new_user',
                            '_is_tombstoned','_tombstone_email_hash')
      and p.prosrc ~ '(_is_tombstoned|_tombstone_email_hash)'
    union all
    select format('policy: %s.%s %s', schemaname, tablename, policyname)
    from pg_policies
    where coalesce(qual,'') || coalesce(with_check,'') ~ '(_is_tombstoned|_tombstone_email_hash)'
    union all
    select format('view: %s.%s', schemaname, viewname)
    from pg_views
    where definition ~ '(_is_tombstoned|_tombstone_email_hash)'
    union all
    select format('default: %s.%s', a.adrelid::regclass, a.adnum)
    from pg_attrdef a
    where pg_get_expr(a.adbin, a.adrelid) ~ '(_is_tombstoned|_tombstone_email_hash)'
    union all
    select format('constraint: %s', c.conname)
    from pg_constraint c
    where c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~ '(_is_tombstoned|_tombstone_email_hash)'
  ) s;

  if v_hits is not null then
    raise exception '0060_revert: helpers still referenced by: %', v_hits;
  end if;
end
$$;

-- A1: remove the purge job 0060 scheduled (only if present; any other
--     error aborts the transaction). Jobs 2, 3, 4 are not touched.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'deleted-tombstone-purge') then
    perform cron.unschedule('deleted-tombstone-purge');
  end if;
end
$$;

-- A2: email_exists — PROD body before 0060
CREATE OR REPLACE FUNCTION public.email_exists(p_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from auth.users where lower(email) = lower(trim(p_email))
  );
$function$;

-- A3: player_name_exists — PROD body before 0060
CREATE OR REPLACE FUNCTION public.player_name_exists(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.profiles where player_name = p_name
  );
$function$;

-- A4: handle_new_user — PROD body before 0060 (no tombstone check)
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Hoppa över anon/guest-users (ingen email, ingen registrerings-metadata).
  if new.email is null
     or (new.raw_user_meta_data->>'playerName') is null then
    return null;
  end if;

  insert into public.profiles (
    id, email, player_name, birth_year, assistance, region,
    game_era_from, game_era_to
  ) values (
    new.id,
    new.email,
    new.raw_user_meta_data->>'playerName',
    nullif(new.raw_user_meta_data->>'birthYear', '')::int,
    new.raw_user_meta_data->>'assistance',
    new.raw_user_meta_data->>'region',
    nullif(new.raw_user_meta_data->>'gameEraFrom', '')::int,
    nullif(new.raw_user_meta_data->>'gameEraTo', '')::int
  )
  on conflict (id) do nothing;

  return null;
end;
$function$;

-- A4b: ownership + EXACT ACL. Revoke everything first so no privilege
--      added after the capture survives, then grant exactly the captured
--      set {=X, postgres=X, anon=X, authenticated=X, service_role=X}.
--      The owner entry is revoked + re-granted too, and grantees are listed
--      in the captured order, so the aclitem ORDER matches as well (A6
--      compares proacl::text exactly; verified on a local restore).
alter function public.email_exists(text)       owner to postgres;
alter function public.player_name_exists(text) owner to postgres;
alter function public.handle_new_user()        owner to postgres;

revoke all on function public.email_exists(text)       from public, postgres, anon, authenticated, service_role;
revoke all on function public.player_name_exists(text) from public, postgres, anon, authenticated, service_role;
revoke all on function public.handle_new_user()        from public, postgres, anon, authenticated, service_role;
grant execute on function public.email_exists(text)       to public, postgres, anon, authenticated, service_role;
grant execute on function public.player_name_exists(text) to public, postgres, anon, authenticated, service_role;
grant execute on function public.handle_new_user()        to public, postgres, anon, authenticated, service_role;

-- A5: the 0060 helpers (A0 proved nothing else references them)
drop function public._is_tombstoned(text, text);
drop function public._tombstone_email_hash(text);

-- A6: post-check — must equal the pre-0060 capture, else roll back.
do $$
declare
  r record;
  v_expected_acl constant text :=
    '{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}';
begin
  for r in
    select p.proname,
           md5(pg_get_functiondef(p.oid))      as def_md5,
           p.proacl::text                       as acl,
           p.proowner::regrole::text            as owner,
           p.prosecdef                          as secdef,
           case p.proname
             when 'email_exists'       then '6b4d0219c4d944331d9a327488247373'
             when 'player_name_exists' then '09154d5b421be80881fc49fc3369a0d0'
             when 'handle_new_user'    then '8865a77860d24b9b60851b97e0b0d787'
           end                                  as expected_md5
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('email_exists','player_name_exists','handle_new_user')
  loop
    if r.def_md5 <> r.expected_md5 then
      raise exception '0060_revert: % definition md5 % <> expected %', r.proname, r.def_md5, r.expected_md5;
    end if;
    if r.acl <> v_expected_acl then
      raise exception '0060_revert: % acl % <> expected', r.proname, r.acl;
    end if;
    if r.owner <> 'postgres' or not r.secdef then
      raise exception '0060_revert: % owner/security definer mismatch (%, %)', r.proname, r.owner, r.secdef;
    end if;
  end loop;

  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('_is_tombstoned','_tombstone_email_hash')) <> 0 then
    raise exception '0060_revert: helper functions still present';
  end if;
  if exists (select 1 from cron.job where jobname = 'deleted-tombstone-purge') then
    raise exception '0060_revert: purge job still scheduled';
  end if;
  if not exists (select 1 from pg_trigger
                 where tgname = 'on_auth_user_created'
                   and tgrelid = 'auth.users'::regclass
                   and tgfoid = 'public.handle_new_user()'::regprocedure
                   and tgenabled = 'O') then
    raise exception '0060_revert: on_auth_user_created trigger missing or disabled';
  end if;
end
$$;

commit;

-- ══ SECTION B: drop the tombstone table (optional, separate decision) ════
-- Not needed for the app to behave like pre-0060: after Section A nothing
-- reads the table, and the OLD delete-account never writes it. Dropping it
-- permanently loses the re-registration blocks for accounts deleted after
-- 0060 went live (and their indexes, RLS and grants). Count first:
--   select count(*) from public.deleted_account_tombstones;
-- Export first if Peter wants to keep them (hashes + PlayerNames only):
--   Table Editor → deleted_account_tombstones → Export CSV → backup folder.
-- Run only on Peter's explicit decision:
--
--   drop table if exists public.deleted_account_tombstones;

-- ══ VERIFY (read-only, after Section A) ══════════════════════════════════
-- Expect: jobs 2, 3, 4 only.
--   select jobid, jobname, schedule, active from cron.job order by jobid;
-- Smoke: register a new test account, then delete it in-app — both succeed.
