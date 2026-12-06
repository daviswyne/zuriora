-- ============================================================================
-- Zuriora Phase 5: AI usage limit tests (runs after phases 1 to 4)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261104000000_phase5_ai.sql

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set frank   '''a0000000-0000-0000-0000-000000000006'''

select t.run(:alice, 'select public.ai_reserve(''tutor'')');
select t.run(:alice, 'select public.ai_reserve(''homework'')');
select t.check('a request is counted per person and kind',
  (select count(*) from public.ai_usage where user_id = :alice) = 2
  and t.scalar(:alice, 'select count(*) from public.ai_usage') = 2
  and t.scalar(:bob, 'select count(*) from public.ai_usage') = 0);
select t.check('only a count is stored: the table has no column for text',
  (select count(*) from information_schema.columns where table_name = 'ai_usage' and table_schema = 'public') = 4);
select t.run(:carol, 'select public.ai_reserve(''tutor'')');
select t.check('teachers can use the AI helper too', (select count(*) from public.ai_usage where user_id = :carol) = 1);

select t.expect_error('institutions cannot use the AI helper', :dave, 'select public.ai_reserve(''tutor'')', 'WRONG_ROLE');
select t.expect_error('publishers cannot use the AI helper', :frank, 'select public.ai_reserve(''tutor'')', 'WRONG_ROLE');
select t.expect_error('an unknown kind is refused', :alice, 'select public.ai_reserve(''images'')', 'INVALID_INPUT');
select t.expect_error('signed-out visitors cannot use it', null, 'select public.ai_reserve(''tutor'')', 'permission denied', 'anon');

insert into public.ai_usage (user_id, kind) select :alice, 'tutor' from generate_series(1, 13);
select t.expect_error('the 16th tutor/homework request in an hour is refused', :alice,
  'select public.ai_reserve(''homework'')', 'AI_LIMIT_HOUR');
select t.run(:bob, 'select public.ai_reserve(''tutor'')');
select t.check('one person''s limit does not block another', (select count(*) from public.ai_usage where user_id = :bob) = 1);

update public.ai_usage set created_at = now() - interval '2 hours' where user_id = :alice;
select t.run(:alice, 'select public.ai_reserve(''tutor'')');
select t.check('old requests stop counting against the hourly limit', (select count(*) from public.ai_usage where user_id = :alice) = 16);

insert into public.ai_usage (user_id, kind, created_at) select :bob, 'homework', now() - interval '3 hours' from generate_series(1, 49);
select t.expect_error('more than 50 requests in a day is refused', :bob, 'select public.ai_reserve(''tutor'')', 'AI_LIMIT_DAY');

select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.expect_error('the 6th AI quiz in a day is refused', :alice, 'select public.ai_reserve(''quiz'')', 'AI_LIMIT_DAY');

select t.expect_error('usage cannot be written or reset directly', :alice, 'delete from public.ai_usage', 'permission denied');
select t.expect_error('usage cannot be inserted directly', :alice,
  format('insert into public.ai_usage (user_id, kind) values (%L, ''tutor'')', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');

\echo
\echo 'ALL PHASE 5 DATABASE CHECKS PASSED'
