-- ============================================================================
-- Zuriora Phase 1: database security tests
--
-- Applies the migration to an EMPTY scratch database that emulates the parts of
-- Supabase the migration relies on (roles, auth.users, auth.uid(), default
-- privileges), then tries to break the rules as different users.
-- Any failed check raises an exception, so psql exits non-zero.
-- Run through tests/db/run.sh.
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

-- ---------------------------------------------------------------- bootstrap
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema public, auth to anon, authenticated;
-- Supabase grants broad default privileges; the migration must tighten them.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;

-- ---------------------------------------------------------------- migration
\ir ../../supabase/migrations/20261022000000_phase1_core.sql

-- ---------------------------------------------------------------- test helpers
create schema t;

create function t.check(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then
    raise exception 'FAIL: %', label;
  end if;
  raise notice 'PASS: %', label;
end $$;

create function t.as_user(uid uuid, r text default 'authenticated') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  execute format('set local role %I', r);
end $$;

-- Runs a query as a user and returns a single number.
create function t.scalar(uid uuid, q text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform t.as_user(uid);
  execute q into n;
  reset role;
  return n;
end $$;

-- Runs an update/delete as a user and returns how many rows it touched.
create function t.affected(uid uuid, stmt text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform t.as_user(uid);
  execute stmt;
  get diagnostics n = row_count;
  reset role;
  return n;
end $$;

-- Asserts a statement FAILS for a user, with a message containing `expected`.
create function t.expect_error(label text, uid uuid, stmt text, expected text, r text default 'authenticated')
returns void language plpgsql as $$
declare msg text;
begin
  perform t.as_user(uid, r);
  begin
    execute stmt;
    msg := null;
  exception when others then
    msg := sqlerrm;
  end;
  reset role;
  if msg is null then
    raise exception 'FAIL: % (statement unexpectedly succeeded)', label;
  end if;
  if msg not ilike '%' || expected || '%' then
    raise exception 'FAIL: % (got error: %)', label, msg;
  end if;
  raise notice 'PASS: %', label;
end $$;

-- ---------------------------------------------------------------- fixtures
-- Fixed ids make the tests readable.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test',   '{"full_name":"Alice Student","role":"student"}'),
  ('a0000000-0000-0000-0000-000000000002', 'bob@test',     '{"full_name":"Bob Student","role":"student"}'),
  ('a0000000-0000-0000-0000-000000000003', 'carol@test',   '{"full_name":"Carol Teacher","role":"teacher"}'),
  ('a0000000-0000-0000-0000-000000000004', 'dave@test',    '{"full_name":"Dave Owner","role":"institution"}'),
  ('a0000000-0000-0000-0000-000000000005', 'erin@test',    '{"full_name":"Erin Owner","role":"institution"}'),
  ('a0000000-0000-0000-0000-000000000006', 'frank@test',   '{"full_name":"Frank Publisher","role":"publisher"}'),
  ('a0000000-0000-0000-0000-000000000007', 'gina@test',    '{"full_name":"Gina Student","role":"student"}'),
  ('a0000000-0000-0000-0000-000000000008', 'hank@test',    '{"full_name":"Hank Teacher","role":"teacher"}'),
  ('a0000000-0000-0000-0000-000000000009', 'ivy@test',     '{"full_name":"Ivy Publisher","role":"publisher"}'),
  -- attacker: asks for an admin role through sign-up metadata, supplies no name
  ('a0000000-0000-0000-0000-00000000000a', 'mallory@test', '{"role":"admin"}'),
  -- one-letter email, no name: the profile name must still satisfy its length check
  ('a0000000-0000-0000-0000-00000000000b', 'z@test',       '{}');

-- Shorthand variables for psql
\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set erin    '''a0000000-0000-0000-0000-000000000005'''
\set frank   '''a0000000-0000-0000-0000-000000000006'''
\set gina    '''a0000000-0000-0000-0000-000000000007'''
\set hank    '''a0000000-0000-0000-0000-000000000008'''
\set ivy     '''a0000000-0000-0000-0000-000000000009'''
\set mallory '''a0000000-0000-0000-0000-00000000000a'''

-- ================================================================ 1. sign-up trigger
select t.check('sign-up creates a profile with the requested role',
  (select role from public.profiles where id = :alice) = 'student'
  and (select role from public.profiles where id = :carol) = 'teacher'
  and (select role from public.profiles where id = :dave) = 'institution'
  and (select role from public.profiles where id = :frank) = 'publisher');

select t.check('requesting role "admin" at sign-up falls back to student and is not an admin',
  (select role from public.profiles where id = :mallory) = 'student'
  and (select is_admin from public.profiles where id = :mallory) = false);

select t.check('a missing name falls back to something that passes the length check',
  (select char_length(full_name) >= 2 from public.profiles where id = 'a0000000-0000-0000-0000-00000000000b'));

select t.check('nobody is an admin by default',
  (select count(*) from public.profiles where is_admin) = 0);

-- ================================================================ 2. RLS switched on
select t.check('row level security is enabled on every table',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity) = 4
  and (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r') = 4);

-- ================================================================ 3. anonymous access
select t.expect_error('signed-out visitors cannot read profiles', null, 'select * from public.profiles', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot read institutions', null, 'select * from public.institutions', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot read memberships', null, 'select * from public.memberships', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot read publishers', null, 'select * from public.publishers', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot call join_institution', null, $$select public.join_institution('ABCD1234')$$, 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot call helper functions', null, 'select public.is_admin()', 'permission denied', 'anon');
select t.expect_error('signed-in users cannot call the sign-up trigger function', :alice, 'select public.handle_new_user()', 'permission denied');

-- ================================================================ 4. profiles
select t.check('a user sees only their own profile by default', t.scalar(:alice, 'select count(*) from public.profiles') = 1);
select t.expect_error('a user cannot change their own role', :alice, format('update public.profiles set role = ''teacher'' where id = %L', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');
select t.expect_error('a user cannot make themselves an admin', :alice, format('update public.profiles set is_admin = true where id = %L', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');
select t.expect_error('a user cannot read the is_admin column', :alice, 'select is_admin from public.profiles', 'permission denied');
select t.expect_error('a user cannot insert a profile directly', :alice, format('insert into public.profiles (id, role, full_name) values (gen_random_uuid(), ''student'', ''Fake'')'), 'permission denied');
-- NOTE: each action and its follow-up check are separate statements, because
-- Postgres may evaluate an uncorrelated sub-select before a function call in the
-- same SELECT runs.
select t.check('a user can edit their own name (1 row changed)',
  t.affected(:alice, format('update public.profiles set full_name = ''Alice Updated'' where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 1);
select t.check('...and the change is stored',
  (select full_name from public.profiles where id = :alice) = 'Alice Updated');
select t.check('a user cannot edit someone else''s profile (0 rows changed)',
  t.affected(:alice, format('update public.profiles set full_name = ''Hacked'' where id = %L', 'a0000000-0000-0000-0000-000000000002')) = 0);
select t.check('...and the other person''s name is untouched',
  (select full_name from public.profiles where id = :bob) = 'Bob Student');
select t.expect_error('profile length checks still apply', :alice, format('update public.profiles set bio = repeat(''x'', 501) where id = %L', 'a0000000-0000-0000-0000-000000000001'), 'violates check constraint');

-- ================================================================ 5. institutions
select t.expect_error('a student cannot create an institution', :alice,
  format('insert into public.institutions (owner_id, name, type) values (%L, ''Fake School'', ''school'')', 'a0000000-0000-0000-0000-000000000001'),
  'row-level security');
select t.expect_error('an institution account cannot create an institution owned by someone else', :dave,
  format('insert into public.institutions (owner_id, name, type) values (%L, ''Sneaky'', ''school'')', 'a0000000-0000-0000-0000-000000000005'),
  'row-level security');
select t.expect_error('an institution account cannot choose its own join code', :dave,
  format('insert into public.institutions (owner_id, name, type, join_code) values (%L, ''Demo School'', ''school'', ''AAAAAAAA'')', 'a0000000-0000-0000-0000-000000000004'),
  'permission denied');

do $$ begin
  perform t.as_user('a0000000-0000-0000-0000-000000000004');
  insert into public.institutions (owner_id, name, type, country) values ('a0000000-0000-0000-0000-000000000004', 'School A', 'school', 'Kenya');
  reset role;
  perform t.as_user('a0000000-0000-0000-0000-000000000005');
  insert into public.institutions (owner_id, name, type) values ('a0000000-0000-0000-0000-000000000005', 'School B', 'college');
  reset role;
end $$;

select t.check('institution accounts can create their own institution', (select count(*) from public.institutions) = 2);
select t.check('join codes are generated: 8 uppercase letters or digits, unique',
  (select bool_and(join_code ~ '^[A-Z0-9]{8}$') from public.institutions)
  and (select count(distinct join_code) from public.institutions) = 2);
select t.expect_error('only one institution per owner', :dave,
  format('insert into public.institutions (owner_id, name, type) values (%L, ''Second School'', ''school'')', 'a0000000-0000-0000-0000-000000000004'),
  'duplicate key');
select t.expect_error('an owner cannot rewrite the join code', :dave, format('update public.institutions set join_code = ''ZZZZZZZZ'' where owner_id = %L', 'a0000000-0000-0000-0000-000000000004'), 'permission denied');
select t.expect_error('an owner cannot transfer ownership', :dave, format('update public.institutions set owner_id = %L where owner_id = %L', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004'), 'permission denied');
select t.check('an owner can edit their institution',
  t.affected(:dave, format('update public.institutions set description = ''Updated'' where owner_id = %L', 'a0000000-0000-0000-0000-000000000004')) = 1);
select t.check('an owner cannot edit another institution',
  t.affected(:dave, format('update public.institutions set name = ''Hijacked'' where owner_id = %L', 'a0000000-0000-0000-0000-000000000005')) = 0);
select t.check('people who have not joined cannot see institutions or their join codes',
  t.scalar(:bob, 'select count(*) from public.institutions') = 0
  and t.scalar(:frank, 'select count(*) from public.institutions') = 0);
select t.check('an owner sees only their own institution', t.scalar(:dave, 'select count(*) from public.institutions') = 1);

-- grab the join codes the way the owners would share them
select join_code as code_a from public.institutions where owner_id = :dave \gset
select join_code as code_b from public.institutions where owner_id = :erin \gset

-- ================================================================ 6. joining
select t.expect_error('students cannot insert memberships directly (bypassing the join code)', :alice,
  format('insert into public.memberships (institution_id, user_id, role, status) select id, %L, ''student'', ''active'' from public.institutions limit 1', 'a0000000-0000-0000-0000-000000000001'),
  'permission denied');
select t.expect_error('a wrong join code is rejected', :alice, $$select public.join_institution('NOPE0000')$$, 'INVALID_CODE');
select t.expect_error('publishers cannot join an institution', :frank, format('select public.join_institution(%L)', :'code_a'), 'WRONG_ROLE');
select t.expect_error('institution accounts cannot join an institution', :erin, format('select public.join_institution(%L)', :'code_a'), 'WRONG_ROLE');

select t.check('a student can join with a code (the institution name comes back)',
  t.scalar(:alice, format('select length(public.join_institution(%L))', :'code_a')) = length('School A'));
select t.check('...and the new membership is PENDING with the student role',
  (select status from public.memberships where user_id = :alice) = 'pending'
  and (select role from public.memberships where user_id = :alice) = 'student');
select t.expect_error('joining twice is rejected', :alice, format('select public.join_institution(%L)', :'code_a'), 'ALREADY_MEMBER');
select t.check('codes are accepted in lower case with spaces around them',
  t.scalar(:carol, format('select length(public.join_institution(%L))', ' ' || lower(:'code_a') || ' ')) = length('School A'));
select t.check('a teacher who joins gets the teacher membership role',
  (select role from public.memberships where user_id = :carol) = 'teacher');
select t.check('the other students and teachers can join too',
  t.scalar(:hank, format('select length(public.join_institution(%L))', :'code_a')) > 0
  and t.scalar(:gina, format('select length(public.join_institution(%L))', :'code_b')) > 0);

-- ================================================================ 7. approval and privacy
select t.check('a pending teacher cannot see a student''s profile',
  t.scalar(:carol, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0);
select t.check('the owner can see the profiles of people who applied',
  t.scalar(:dave, 'select count(*) from public.profiles where id in (''a0000000-0000-0000-0000-000000000001'', ''a0000000-0000-0000-0000-000000000003'')') = 2);
select t.check('the owner cannot see profiles of people who applied to a different institution',
  t.scalar(:dave, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000007')) = 0);
select t.check('a student cannot approve their own membership',
  t.affected(:alice, format('update public.memberships set status = ''active'' where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0);
select t.check('another institution''s owner cannot approve or remove this institution''s members',
  t.affected(:erin, format('update public.memberships set status = ''active'' where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.affected(:erin, format('delete from public.memberships where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0);
select t.expect_error('even an owner cannot change a membership role', :dave,
  format('update public.memberships set role = ''teacher'' where user_id = %L', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');

select t.check('the owner can approve a student and a teacher',
  t.affected(:dave, format('update public.memberships set status = ''active'' where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 1
  and t.affected(:dave, format('update public.memberships set status = ''active'' where user_id = %L', 'a0000000-0000-0000-0000-000000000003')) = 1);
select t.check('the owner of institution B can approve their own student',
  t.affected(:erin, format('update public.memberships set status = ''active'' where user_id = %L', 'a0000000-0000-0000-0000-000000000007')) = 1);

select t.check('an ACTIVE teacher can see an active student of the same institution',
  t.scalar(:carol, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 1);
select t.check('an active teacher sees the student roster (and only students plus themselves)',
  t.scalar(:carol, 'select count(*) from public.memberships where role = ''student''') = 1
  and t.scalar(:carol, 'select count(*) from public.memberships') = 2);
select t.check('a teacher cannot see students of a different institution',
  t.scalar(:carol, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000007')) = 0);
select t.check('a PENDING teacher still cannot see students',
  t.scalar(:hank, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.scalar(:hank, 'select count(*) from public.memberships where role = ''student''') = 0);
select t.check('students cannot see teachers or classmates',
  t.scalar(:alice, format('select count(*) from public.profiles where id = %L', 'a0000000-0000-0000-0000-000000000003')) = 0
  and t.scalar(:alice, 'select count(*) from public.profiles') = 1);
select t.check('students see only their own memberships', t.scalar(:alice, 'select count(*) from public.memberships') = 1);
select t.check('a teacher cannot approve or remove students',
  t.affected(:carol, format('update public.memberships set status = ''pending'' where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.affected(:carol, format('delete from public.memberships where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0);
select t.check('an approved member can see their institution; a different institution stays hidden',
  t.scalar(:alice, 'select count(*) from public.institutions') = 1
  and t.scalar(:alice, format('select count(*) from public.institutions where id = (select id from public.institutions where owner_id = %L)', 'a0000000-0000-0000-0000-000000000005')) = 0);
select t.check('a member can leave an institution; nobody else can remove them',
  t.affected(:bob, format('delete from public.memberships where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.affected(:alice, format('delete from public.memberships where user_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 1);
select t.check('the owner can reject a pending request',
  t.affected(:dave, format('delete from public.memberships where user_id = %L', 'a0000000-0000-0000-0000-000000000008')) = 1);

-- ================================================================ 8. publishers
select t.expect_error('a student cannot create a publisher profile', :alice,
  format('insert into public.publishers (owner_id, name) values (%L, ''Fake Press'')', 'a0000000-0000-0000-0000-000000000001'), 'row-level security');
select t.expect_error('a publisher cannot create a profile as someone else', :frank,
  format('insert into public.publishers (owner_id, name) values (%L, ''Impostor'')', 'a0000000-0000-0000-0000-000000000009'), 'row-level security');
select t.expect_error('a publisher cannot mark themselves verified at creation', :frank,
  format('insert into public.publishers (owner_id, name, verified) values (%L, ''Press'', true)', 'a0000000-0000-0000-0000-000000000006'), 'permission denied');
select t.expect_error('website must be an http(s) address', :frank,
  format('insert into public.publishers (owner_id, name, website) values (%L, ''Press'', ''javascript:alert(1)'')', 'a0000000-0000-0000-0000-000000000006'), 'violates check constraint');

do $$ begin
  perform t.as_user('a0000000-0000-0000-0000-000000000006');
  insert into public.publishers (owner_id, name, website) values ('a0000000-0000-0000-0000-000000000006', 'Frank Press', 'https://example.com');
  reset role;
  perform t.as_user('a0000000-0000-0000-0000-000000000009');
  insert into public.publishers (owner_id, name) values ('a0000000-0000-0000-0000-000000000009', 'Ivy Press');
  reset role;
end $$;

select t.check('publisher accounts can create their own profile; it starts unverified',
  (select count(*) from public.publishers) = 2 and (select count(*) from public.publishers where verified) = 0);
select t.expect_error('a publisher cannot verify themselves', :frank,
  format('update public.publishers set verified = true where owner_id = %L', 'a0000000-0000-0000-0000-000000000006'), 'permission denied');
select t.check('a publisher can edit their own profile but not another publisher''s',
  t.affected(:frank, format('update public.publishers set description = ''Hello'' where owner_id = %L', 'a0000000-0000-0000-0000-000000000006')) = 1
  and t.affected(:frank, format('update public.publishers set name = ''Hijacked'' where owner_id = %L', 'a0000000-0000-0000-0000-000000000009')) = 0);
select t.check('unverified publishers are private to their owner',
  t.scalar(:alice, 'select count(*) from public.publishers') = 0
  and t.scalar(:frank, 'select count(*) from public.publishers') = 1);
update public.publishers set verified = true where owner_id = :ivy;   -- done by an administrator (superuser) here
select t.check('verified publishers become visible to signed-in users',
  t.scalar(:alice, 'select count(*) from public.publishers') = 1);

-- ================================================================ 9. housekeeping
select t.check('updated_at moves forward on edit',
  (select updated_at > created_at from public.profiles where id = :alice));

\echo
\echo 'ALL DATABASE SECURITY CHECKS PASSED'
