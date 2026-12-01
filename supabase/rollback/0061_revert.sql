-- ROLLBACK for 0061_profiles_hints_default_off — captured from PROD 2026-11-30
-- (Phase B step 5a) immediately before 0061 was applied.
--
-- DO NOT RUN unless Peter explicitly decides to roll back 0061.
-- 0061 only changes the column DEFAULT (for new rows); it never touched existing
-- values, so this restores the default and nothing else.
--
-- Pre-0061 PROD state:
--   column_default = ARRAY['Music'::text, 'Film'::text, 'Sport'::text]
--   values: {Music,Film} x 15, {Music,Film,Sport} x 3 (18 profiles)
--   md5(string_agg(id || ':' || images_enabled_categories, ',' order by id))
--     = 77f0d48ba1d1bc30231472c9e2a0db87

alter table public.profiles
  alter column images_enabled_categories set default array['Music', 'Film', 'Sport']::text[];

-- Verify:
--   select column_default from information_schema.columns
--   where table_schema = 'public' and table_name = 'profiles'
--     and column_name = 'images_enabled_categories';
--   → ARRAY['Music'::text, 'Film'::text, 'Sport'::text]
