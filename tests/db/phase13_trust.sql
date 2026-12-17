-- ============================================================================
-- Zuriora Phase 13: under-18 confirmation, school vouching, approved school email domains
-- (runs after phases 1 to 12)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261112000000_phase13_trust.sql

\set admin '''a0000000-0000-0000-0000-0000000000ad'''
\set carol '''a0000000-0000-0000-0000-000000000003'''
\set hank  '''a0000000-0000-0000-0000-000000000008'''
\set kid   '''a0000000-0000-0000-0000-0000000000c1'''
\set adult '''a0000000-0000-0000-0000-0000000000c2'''
\set owner '''a0000000-0000-0000-0000-0000000000c3'''
\set req1  '''a0000000-0000-0000-0000-0000000000c4'''
\set d1    '''a0000000-0000-0000-0000-0000000000d1'''
\set d2    '''a0000000-0000-0000-0000-0000000000d2'''
\set d3    '''a0000000-0000-0000-0000-0000000000d3'''
\set d4    '''a0000000-0000-0000-0000-0000000000d4'''

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000c1', 'kid@test',   '{"full_name":"Young Student","under18":"true"}'),
  ('a0000000-0000-0000-0000-0000000000c2', 'adult@test', '{"full_name":"Grown Student"}'),
  ('a0000000-0000-0000-0000-0000000000c3', 'owner@test', '{"full_name":"School Owner"}'),
  ('a0000000-0000-0000-0000-0000000000c4', 'req1@test',  '{"full_name":"Wants Vouch","role":"teacher","organisation":"Vouch Academy"}');
update public.profiles set role = 'institution' where id = 'a0000000-0000-0000-0000-0000000000c3';
insert into public.institutions (owner_id, name) values ('a0000000-0000-0000-0000-0000000000c3', 'Vouch Academy');
insert into public.classes (teacher_id, institution_id, name)
  select 'a0000000-0000-0000-0000-000000000003', id, 'Under 18 class' from public.institutions where owner_id = 'a0000000-0000-0000-0000-0000000000c3';
insert into public.class_members (class_id, student_id)
  select id, 'a0000000-0000-0000-0000-0000000000c1' from public.classes where name = 'Under 18 class';
insert into public.class_members (class_id, student_id)
  select id, 'a0000000-0000-0000-0000-0000000000c2' from public.classes where name = 'Under 18 class';

-- ---------------------------------------------------------------- A) under-18
select t.check('a sign-up that says under 18 is marked as a minor, and nobody else is',
  (select is_minor from public.profiles where id = :kid) and not (select is_minor from public.profiles where id = :adult));
select t.expect_error('a minor cannot start a conversation until confirmed', :carol, format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-0000000000c1'), 'NOT_ALLOWED');
select t.run(:carol, format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-0000000000c2'));
select t.check('an adult student in the same class can still be messaged',
  (select count(*) from public.conversations where user_a in ('a0000000-0000-0000-0000-0000000000c2','a0000000-0000-0000-0000-000000000003')
     and user_b in ('a0000000-0000-0000-0000-0000000000c2','a0000000-0000-0000-0000-000000000003')) = 1);
select t.check('the class teacher sees the minor waiting', t.scalar(:carol, 'select count(*) from public.minors_awaiting_confirmation()') = 1);
select t.check('another teacher does not', t.scalar(:hank, 'select count(*) from public.minors_awaiting_confirmation()') = 0);
select t.expect_error('another teacher cannot confirm', :hank, format('select public.confirm_minor_messaging(%L)', 'a0000000-0000-0000-0000-0000000000c1'), 'NOT_ALLOWED');
select t.expect_error('the minor cannot confirm themselves', :kid, format('select public.confirm_minor_messaging(%L)', 'a0000000-0000-0000-0000-0000000000c1'), 'NOT_ALLOWED');
select t.expect_error('nobody can write the confirmation columns directly', :kid, format('update public.profiles set messaging_confirmed_at = now() where id = %L', 'a0000000-0000-0000-0000-0000000000c1'), 'permission denied');
select t.expect_error('nobody can clear the minor flag directly', :kid, format('update public.profiles set is_minor = false where id = %L', 'a0000000-0000-0000-0000-0000000000c1'), 'permission denied');
select t.run(:carol, format('select public.confirm_minor_messaging(%L)', 'a0000000-0000-0000-0000-0000000000c1'));
select t.run(:carol, format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-0000000000c1'));
select t.check('after the teacher confirms, messaging works',
  (select count(*) from public.conversations where user_a in ('a0000000-0000-0000-0000-0000000000c1') or user_b in ('a0000000-0000-0000-0000-0000000000c1')) = 1);
select t.check('the minor now sees confirmed status', t.scalar(:kid, 'select count(*) from public.my_messaging_status() where is_minor and confirmed') = 1);

-- ---------------------------------------------------------------- B) vouching
select id as reqid from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000c4' \gset
select t.check('the school owner sees the pending teacher who names the school', t.scalar(:owner, 'select count(*) from public.institution_list_teacher_requests()') = 1);
select t.check('another teacher or student sees nothing', t.scalar(:hank, 'select count(*) from public.institution_list_teacher_requests()') = 0);
select t.run(:owner, format('select public.vouch_teacher_request(%L)', :'reqid'));
select t.check('vouching marks the request but does not change the role',
  (select vouched_by from public.role_requests where user_id = :req1) is not null
  and (select role from public.profiles where id = :req1) = 'student');
select t.check('the administrator sees who vouched',
  t.scalar(:admin, $q$select count(*) from public.admin_list_role_requests() where vouched_by_name = 'Vouch Academy'$q$) = 1);
select t.expect_error('a teacher cannot vouch', :carol, format('select public.vouch_teacher_request(%L)', :'reqid'), 'WRONG_ROLE');

-- ---------------------------------------------------------------- C) school email domains
select t.expect_error('only an administrator can add a domain', :carol, $q$select public.admin_add_school_domain('stmarys.example.ke','x')$q$, 'NOT_ADMIN');
select t.expect_error('public email domains cannot be approved', :admin, $q$select public.admin_add_school_domain('gmail.com','x')$q$, 'PUBLIC_DOMAIN');
select t.expect_error('a made-up domain is refused', :admin, $q$select public.admin_add_school_domain('not a domain','x')$q$, 'INVALID_INPUT');
select t.expect_error('nobody can read the domain list directly', :carol, 'select * from public.school_domains', 'permission denied');
select t.run(:admin, $q$select public.admin_add_school_domain('Teacher@StMarys.example.ke','Test school')$q$);
select t.check('the domain is stored in lower case without the name', (select count(*) from public.school_domains where domain = 'stmarys.example.ke') = 1);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000d1', 'ann@stmarys.example.ke', '{"full_name":"Ann Teacher","role":"teacher","organisation":"St Marys"}'),
  ('a0000000-0000-0000-0000-0000000000d3', 'bob@gmail.com', '{"full_name":"Bob Gmail","role":"teacher","organisation":"St Marys"}'),
  ('a0000000-0000-0000-0000-0000000000d4', 'pub@stmarys.example.ke', '{"full_name":"Pat Publisher","role":"publisher","organisation":"St Marys Press"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('a0000000-0000-0000-0000-0000000000d2', 'cy@stmarys.example.ke', '{"full_name":"Cy Unproven","role":"teacher","organisation":"St Marys"}', now());

select t.check('a teacher who has not confirmed their email is still a student',
  (select role from public.profiles where id = :d1) = 'student');
update auth.users set email_confirmed_at = now() where id in (:d1, :d3, :d4);
select t.check('confirming an email on an approved domain approves a teacher request',
  (select role from public.profiles where id = :d1) = 'teacher'
  and (select status from public.role_requests where user_id = :d1) = 'approved');
select t.check('a public email address gets no automatic approval',
  (select role from public.profiles where id = :d3) = 'student' and (select status from public.role_requests where user_id = :d3) = 'pending');
select t.check('a publisher request is never approved automatically',
  (select role from public.profiles where id = :d4) = 'student' and (select status from public.role_requests where user_id = :d4) = 'pending');
select t.check('an address that was pre-confirmed at sign-up (never proven) gets no automatic approval',
  (select role from public.profiles where id = :d2) = 'student');
select t.check('the automatic approval is recorded in the review note',
  (select review_note from public.role_requests where user_id = :d1) like 'Automatic:%');
select t.run(:admin, $q$select public.admin_remove_school_domain('stmarys.example.ke')$q$);
select t.check('an administrator can remove a domain', (select count(*) from public.school_domains) = 0);
select t.expect_error('signed-out visitors cannot call the new functions', null, 'select public.my_messaging_status()', 'permission denied', 'anon');

\echo
\echo 'ALL PHASE 13 DATABASE CHECKS PASSED'
