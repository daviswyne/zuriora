-- ============================================================================
-- Zuriora Phase 7: pilot summary tests (runs after phases 1 to 6)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261106000000_phase7_pilot.sql

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set admin   '''a0000000-0000-0000-0000-0000000000ad'''

select t.expect_error('a student cannot read the pilot summary', :alice, 'select * from public.pilot_summary()', 'NOT_ADMIN');
select t.expect_error('a teacher cannot read the pilot summary', :carol, 'select * from public.pilot_summary()', 'NOT_ADMIN');
select t.expect_error('signed-out visitors cannot call it', null, 'select * from public.pilot_summary()', 'permission denied', 'anon');

-- Start from a clean slate so the numbers are known (scratch database only).
update public.strict_plans set status = 'recovered' where status = 'active';
delete from public.strict_plans;
delete from public.quiz_attempts;

select t.check('with no attempts the summary is empty', t.scalar(:admin, 'select count(*) from public.pilot_summary()') = 0);

-- alice: 8 quizzes, 45 average at the start, 80 average at the end.
insert into public.quiz_attempts (user_id, quiz_title, source, total, correct_count, score_percent, submitted_at)
select :alice, 'Pilot quiz', 'bank', 10, (s / 10)::int, s, now() - make_interval(days => 20 - i)
  from (values (1, 40), (2, 50), (3, 45), (4, 60), (5, 65), (6, 70), (7, 80), (8, 90)) as v(i, s);
-- bob: only 3 quizzes, so no before/after yet.
insert into public.quiz_attempts (user_id, quiz_title, source, total, correct_count, score_percent, submitted_at)
select :bob, 'Pilot quiz', 'bank', 10, (s / 10)::int, s, now() - make_interval(days => 10 - i)
  from (values (1, 30), (2, 40), (3, 50)) as v(i, s);
-- a teacher's attempts never count as a pilot student
insert into public.quiz_attempts (user_id, quiz_title, source, total, correct_count, score_percent)
values (:carol, 'Teacher try', 'teacher', 10, 10, 100);

insert into public.strict_plans (user_id, status, reason, baseline_percent, retests_taken, best_retest, recovered_at)
values (:alice, 'recovered', 'below_60', 45, 1, 75, now());

select t.check('one row per STUDENT with attempts (teachers are excluded)',
  t.scalar(:admin, 'select count(*) from public.pilot_summary()') = 2);
select t.check('before and after: first 3 average 45, latest 3 average 80, change +35, with the recovered Strict Class plan',
  t.scalar(:admin, 'select count(*) from public.pilot_summary() where attempts = 8 and first3 = 45 and last3 = 80 and change = 35 and plans = 1 and recovered = 1 and baseline = 45 and best_retest = 75') = 1);
select t.check('a student with fewer than 6 quizzes has no before/after yet',
  t.scalar(:admin, 'select count(*) from public.pilot_summary() where attempts = 3 and first3 is null and last3 is null and change is null and plans = 0') = 1);
select t.check('students are anonymous labels S1, S2, ... and the result has no name, email or id column',
  t.scalar(:admin, 'select count(distinct label) from public.pilot_summary() where label ~ ''^S[0-9]+$''') = 2
  and pg_get_function_result('public.pilot_summary()'::regprocedure) !~* '(email|full_name|user_id|student_id)');
select t.check('the summary only reads: it changed no rows',
  (select count(*) from public.quiz_attempts) = 12 and (select count(*) from public.strict_plans) = 1);

\echo
\echo 'ALL PHASE 7 DATABASE CHECKS PASSED'
