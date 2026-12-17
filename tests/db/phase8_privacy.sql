-- ============================================================================
-- Zuriora Phase 8: download my data and delete my account (runs after phases 1 to 7)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261107000000_phase8_privacy.sql

\set alice '''a0000000-0000-0000-0000-000000000001'''
\set carol '''a0000000-0000-0000-0000-000000000003'''
\set admin '''a0000000-0000-0000-0000-0000000000ad'''
\set kid   '''a0000000-0000-0000-0000-0000000000f1'''
\set tchr  '''a0000000-0000-0000-0000-0000000000f2'''
\set pub   '''a0000000-0000-0000-0000-0000000000f3'''
\set inst  '''a0000000-0000-0000-0000-0000000000f4'''

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000f1', 'kid@example.test'),
  ('a0000000-0000-0000-0000-0000000000f2', 'tchr@example.test'),
  ('a0000000-0000-0000-0000-0000000000f3', 'pub@example.test'),
  ('a0000000-0000-0000-0000-0000000000f4', 'inst@example.test') on conflict do nothing;
insert into public.profiles (id, full_name, role) values
  ('a0000000-0000-0000-0000-0000000000f1', 'Kid Student', 'student'),
  ('a0000000-0000-0000-0000-0000000000f2', 'Free Teacher', 'teacher'),
  ('a0000000-0000-0000-0000-0000000000f3', 'Pat Publisher', 'publisher'),
  ('a0000000-0000-0000-0000-0000000000f4', 'Ina Institution', 'institution')
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;

insert into public.quiz_attempts (user_id, quiz_title, source, total, correct_count, score_percent)
values ('a0000000-0000-0000-0000-0000000000f1', 'Kid quiz', 'bank', 10, 7, 70),
       ('a0000000-0000-0000-0000-000000000001', 'Alice quiz', 'bank', 10, 9, 90);
insert into public.points_ledger (user_id, points, reason, source_id)
values ('a0000000-0000-0000-0000-0000000000f1', 10, 'quiz_complete', gen_random_uuid());

-- ------------------------------------------------ access
select t.expect_error('signed-out visitors cannot export', null, 'select public.export_my_data()', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot delete', null, 'select public.delete_my_account()', 'permission denied', 'anon');

-- ------------------------------------------------ export
select t.check('export contains my account, profile and attempts',
  t.scalar(:kid, 'select jsonb_array_length(public.export_my_data()->''quiz_attempts'')') = 1
  and t.scalar(:kid, 'select (public.export_my_data()->''account''->>''email'' = ''kid@example.test'')::int') = 1
  and t.scalar(:kid, 'select (public.export_my_data()->''profile''->>''full_name'' = ''Kid Student'')::int') = 1
  and t.scalar(:kid, 'select jsonb_array_length(public.export_my_data()->''points'')') = 1);
select t.check('export never contains another person''s data',
  t.scalar(:kid, 'select (public.export_my_data()::text like ''%alice@example.test%'' or public.export_my_data()::text like ''%Alice quiz%'')::int') = 0
  and t.scalar(:alice, 'select (public.export_my_data()::text like ''%Kid quiz%'')::int') = 0);
select t.check('export has no answer keys', t.scalar(:kid, 'select (public.export_my_data()::text ilike ''%correct_index%'')::int') = 0);

-- ------------------------------------------------ delete: refusals
select t.expect_error('an administrator cannot delete themselves here', :admin, 'select public.delete_my_account()', 'ADMIN_ACCOUNT');
select t.expect_error('a publisher is sent to support', :pub, 'select public.delete_my_account()', 'CONTACT_SUPPORT');
select t.expect_error('an institution is sent to support', :inst, 'select public.delete_my_account()', 'CONTACT_SUPPORT');
select t.expect_error('a teacher with classes must clear them first', :carol, 'select public.delete_my_account()', 'HAS_CLASSES');
select t.check('refused deletes changed nothing',
  (select count(*) from auth.users where id in ('a0000000-0000-0000-0000-0000000000ad', 'a0000000-0000-0000-0000-0000000000f3', 'a0000000-0000-0000-0000-0000000000f4', 'a0000000-0000-0000-0000-000000000003')) = 4);

-- ------------------------------------------------ delete: success
select t.run(:kid, 'select public.delete_my_account()');
select t.check('a student can delete their own account and everything linked to it',
  (select count(*) from auth.users where id = 'a0000000-0000-0000-0000-0000000000f1') = 0
  and (select count(*) from public.profiles where id = 'a0000000-0000-0000-0000-0000000000f1') = 0
  and (select count(*) from public.quiz_attempts where user_id = 'a0000000-0000-0000-0000-0000000000f1') = 0
  and (select count(*) from public.points_ledger where user_id = 'a0000000-0000-0000-0000-0000000000f1') = 0);
select t.check('deleting one account leaves everyone else''s data alone',
  (select count(*) from public.quiz_attempts where user_id = 'a0000000-0000-0000-0000-000000000001' and quiz_title = 'Alice quiz') = 1
  and (select count(*) from auth.users where id = 'a0000000-0000-0000-0000-000000000001') = 1);
select t.run(:tchr, 'select public.delete_my_account()');
select t.check('a teacher with no classes can delete their account',
  (select count(*) from auth.users where id = 'a0000000-0000-0000-0000-0000000000f2') = 0);
select t.expect_error('a deleted account cannot delete again', :kid, 'select public.delete_my_account()', 'NOT_FOUND');

\echo
\echo 'ALL PHASE 8 DATABASE CHECKS PASSED'
