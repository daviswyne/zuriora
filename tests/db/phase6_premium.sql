-- ============================================================================
-- Zuriora Phase 6: Premium plan tests (runs after phases 1 to 5)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261105000000_phase6_premium.sql

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set erin    '''a0000000-0000-0000-0000-000000000005'''
\set admin   '''a0000000-0000-0000-0000-0000000000ad'''

-- A fresh administrator for these tests.
insert into auth.users (id, email) values ('a0000000-0000-0000-0000-0000000000ad', 'boss@example.test') on conflict do nothing;
insert into public.profiles (id, full_name, role, is_admin)
values ('a0000000-0000-0000-0000-0000000000ad', 'Boss Admin', 'student', true)
on conflict (id) do update set is_admin = true;

select t.check('nobody is Premium by default',
  t.scalar(:alice, 'select count(*) from public.my_plan() where is_premium') = 0
  and not (select bool_or(public._has_premium(id)) from public.profiles));

-- ------------------------------------------------ writes are admin-only
select t.expect_error('a student cannot make themselves Premium', :alice,
  'select public.admin_grant_premium(''alice@example.test'', 30, null)', 'NOT_ADMIN');
select t.expect_error('a student cannot insert into subscriptions', :alice,
  format('insert into public.subscriptions (user_id, ends_at) values (%L, now() + interval ''30 days'')', 'a0000000-0000-0000-0000-000000000001'),
  'permission denied');
select t.expect_error('a student cannot update subscriptions', :alice,
  'update public.subscriptions set ends_at = now() + interval ''999 days''', 'permission denied');
select t.expect_error('signed-out visitors cannot call the plan functions', null, 'select * from public.my_plan()', 'permission denied', 'anon');
select t.expect_error('a student cannot revoke', :alice, format('select public.admin_revoke_premium(%L)', 'a0000000-0000-0000-0000-000000000001'), 'NOT_ADMIN');
select t.expect_error('a student cannot list subscribers', :alice, 'select * from public.admin_list_premium()', 'NOT_ADMIN');

-- ------------------------------------------------ granting
update auth.users set email = 'alice@example.test' where id = 'a0000000-0000-0000-0000-000000000001';
update auth.users set email = 'carol@example.test' where id = 'a0000000-0000-0000-0000-000000000003';
update auth.users set email = 'dave@example.test'  where id = 'a0000000-0000-0000-0000-000000000004';

select t.expect_error('unknown email is refused', :admin, 'select public.admin_grant_premium(''nobody@example.test'', 30, null)', 'USER_NOT_FOUND');
select t.expect_error('zero days is refused', :admin, 'select public.admin_grant_premium(''alice@example.test'', 0, null)', 'INVALID_INPUT');
select t.expect_error('more than 366 days is refused', :admin, 'select public.admin_grant_premium(''alice@example.test'', 400, null)', 'INVALID_INPUT');

select t.run(:admin, 'select public.admin_grant_premium(''  ALICE@Example.test '', 30, ''paid by M-Pesa'')');
select t.check('the administrator can grant Premium (email is not case sensitive)',
  t.scalar(:alice, 'select count(*) from public.my_plan() where is_premium') = 1
  and (select ends_at from public.subscriptions where user_id = :alice) > now() + interval '29 days'
  and (select ends_at from public.subscriptions where user_id = :alice) < now() + interval '31 days');
select t.check('a person sees only their own plan',
  t.scalar(:alice, 'select count(*) from public.subscriptions') = 1
  and t.scalar(:bob, 'select count(*) from public.subscriptions') = 0);
select t.check('the grant is logged',
  (select count(*) from public.subscription_events where user_id = :alice and action = 'grant' and days = 30) = 1);
select t.check('the log is visible only to the administrator',
  t.scalar(:alice, 'select count(*) from public.subscription_events') = 0
  and t.scalar(:admin, 'select count(*) from public.subscription_events') >= 1);

select t.run(:admin, 'select public.admin_grant_premium(''alice@example.test'', 10, null)');
select t.check('granting again extends from the current end date',
  (select ends_at from public.subscriptions where user_id = :alice) > now() + interval '39 days');

-- ------------------------------------------------ expiry and revoke
update public.subscriptions set ends_at = now() - interval '1 minute' where user_id = :alice;
select t.check('Premium stops when the end date passes', t.scalar(:alice, 'select count(*) from public.my_plan() where is_premium') = 0);
select t.run(:admin, 'select public.admin_grant_premium(''alice@example.test'', 5, null)');
select t.check('an expired plan can be granted again and starts from now',
  t.scalar(:alice, 'select count(*) from public.my_plan() where is_premium') = 1
  and (select ends_at from public.subscriptions where user_id = :alice) < now() + interval '6 days');
select t.run(:admin, format('select public.admin_revoke_premium(%L)', 'a0000000-0000-0000-0000-000000000001'));
select t.check('revoking ends Premium at once', t.scalar(:alice, 'select count(*) from public.my_plan() where is_premium') = 0);
select t.expect_error('revoking someone without Premium is refused', :admin, format('select public.admin_revoke_premium(%L)', 'a0000000-0000-0000-0000-000000000001'), 'NOT_FOUND');
select t.check('the administrator list shows subscribers',
  t.scalar(:admin, 'select count(*) from public.admin_list_premium()') = 1
  and (select count(*) from public.subscription_events where user_id = :alice and action = 'revoke') = 1);

-- ------------------------------------------------ AI limits by plan
delete from public.ai_usage;
insert into public.ai_usage (user_id, kind) select :alice, 'tutor' from generate_series(1, 3);
select t.expect_error('free: the 4th AI request in an hour is refused', :alice, 'select public.ai_reserve(''tutor'')', 'AI_LIMIT_FREE_HOUR');
delete from public.ai_usage;
insert into public.ai_usage (user_id, kind, created_at) select :alice, 'homework', now() - interval '3 hours' from generate_series(1, 5);
select t.expect_error('free: the 6th AI request in a day is refused', :alice, 'select public.ai_reserve(''tutor'')', 'AI_LIMIT_FREE_DAY');
delete from public.ai_usage;
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.expect_error('free: the 2nd AI quiz in a day is refused', :alice, 'select public.ai_reserve(''quiz'')', 'AI_LIMIT_FREE_DAY');

select t.run(:admin, 'select public.admin_grant_premium(''alice@example.test'', 30, null)');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
select t.run(:alice, 'select public.ai_reserve(''quiz'')');
delete from public.ai_usage;
insert into public.ai_usage (user_id, kind) select :alice, 'tutor' from generate_series(1, 14);
select t.run(:alice, 'select public.ai_reserve(''tutor'')');
select t.expect_error('Premium: the 16th request in an hour is still refused', :alice, 'select public.ai_reserve(''tutor'')', 'AI_LIMIT_HOUR');
select t.check('Premium raises the AI limits',
  (select count(*) from public.ai_usage where user_id = :alice) = 15);

-- ------------------------------------------------ class reports
-- class1 belongs to carol (teacher) in dave's institution. Neither is Premium yet.
select t.expect_error('reports are locked for a free teacher', :carol,
  format('select * from public.class_progress(%L)', t.id('class1')), 'PREMIUM_REQUIRED');
select t.expect_error('topic stats are locked for a free teacher', :carol,
  format('select * from public.class_topic_stats(%L)', t.id('class1')), 'PREMIUM_REQUIRED');
select t.expect_error('a student still gets NOT_FOUND, not a hint about plans', :alice,
  format('select * from public.class_progress(%L)', t.id('class1')), 'NOT_FOUND');

select t.run(:admin, 'select public.admin_grant_premium(''carol@example.test'', 30, null)');
select t.check('a Premium teacher sees the class report',
  t.scalar(:carol, format('select count(*) from public.class_progress(%L)', t.id('class1'))) = (select count(*) from public.class_members where class_id = t.id('class1'))
  and t.scalar(:dave, format('select count(*) from public.class_progress(%L)', t.id('class1'))) = (select count(*) from public.class_members where class_id = t.id('class1')));

select t.run(:admin, format('select public.admin_revoke_premium(%L)', 'a0000000-0000-0000-0000-000000000003'));
select t.expect_error('revoking the teacher locks it again', :carol,
  format('select * from public.class_progress(%L)', t.id('class1')), 'PREMIUM_REQUIRED');
select t.run(:admin, 'select public.admin_grant_premium(''dave@example.test'', 30, null)');
select t.check('a Premium institution covers its teachers'' classes',
  t.scalar(:carol, format('select count(*) from public.class_progress(%L)', t.id('class1'))) = (select count(*) from public.class_members where class_id = t.id('class1'))
  and t.scalar(:carol, format('select count(*) from public.class_topic_stats(%L)', t.id('class1'))) >= 1);

-- ------------------------------------------------ paid books
insert into public.books (id, publisher_id, owner_id, title, author, grade_level, subject, access_type, price_cents, status, file_path, file_size, rights_confirmed)
select 'b0000000-0000-0000-0000-0000000000f1', pb.id, pb.owner_id, 'Paid Test Book', 'An Author', 'Grade 8', 'Mathematics', 'paid', 150000, 'approved',
       pb.owner_id::text || '/paid-test.pdf', 1000, true
  from public.publishers pb limit 1;
select t.check('paid book file: free user cannot read it',
  t.scalar(:bob, 'select case when public.can_read_book_file((select file_path from public.books where title = ''Paid Test Book'')) then 1 else 0 end') = 0);
select t.run(:admin, 'select public.admin_grant_premium(''alice@example.test'', 30, null)');
select t.check('paid book file: Premium user can read it',
  t.scalar(:alice, 'select case when public.can_read_book_file((select file_path from public.books where title = ''Paid Test Book'')) then 1 else 0 end') = 1);
update public.books set status = 'submitted' where title = 'Paid Test Book';
select t.check('paid book file: a Premium user cannot read an unapproved book',
  t.scalar(:alice, 'select case when public.can_read_book_file((select file_path from public.books where title = ''Paid Test Book'')) then 1 else 0 end') = 0);

\echo
\echo 'ALL PHASE 6 DATABASE CHECKS PASSED'
