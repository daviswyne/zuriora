-- ============================================================================
-- Zuriora Phase 10: nobody can choose a teacher, institution or publisher account
-- (runs after phases 1 to 9)
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261109000000_phase10_role_requests.sql
\ir ../../supabase/migrations/20261110000000_phase11_hardening.sql
\ir ../../supabase/migrations/20261111000000_phase12_request_proof.sql

\set admin '''a0000000-0000-0000-0000-0000000000ad'''
\set alice '''a0000000-0000-0000-0000-000000000001'''
\set carol '''a0000000-0000-0000-0000-000000000003'''
\set m1 '''a0000000-0000-0000-0000-0000000000a1'''
\set m2 '''a0000000-0000-0000-0000-0000000000a2'''
\set m3 '''a0000000-0000-0000-0000-0000000000a3'''
\set m4 '''a0000000-0000-0000-0000-0000000000a4'''
\set m5 '''a0000000-0000-0000-0000-0000000000a5'''
\set m6 '''a0000000-0000-0000-0000-0000000000a6'''

-- Sign-ups that try every trick. Each one asks for a role through the sign-up data.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000a1', 'p10a1@test', '{"full_name":"Teacher Wannabe","role":"teacher"}'),
  ('a0000000-0000-0000-0000-0000000000a2', 'p10a2@test', '{"full_name":"Real Teacher","role":"teacher","organisation":"Kiambu Academy","phone":"0712345678","note":"Maths teacher"}'),
  ('a0000000-0000-0000-0000-0000000000a3', 'p10a3@test', '{"full_name":"Admin Wannabe","role":"admin","organisation":"Zuriora"}'),
  ('a0000000-0000-0000-0000-0000000000a4', 'p10a4@test', '{"full_name":"Pat Press","role":"publisher","organisation":"Pat Press Ltd"}'),
  ('a0000000-0000-0000-0000-0000000000a5', 'p10a5@test', '{"full_name":"Tiny Org","role":"institution","organisation":"x"}'),
  ('a0000000-0000-0000-0000-0000000000a6', 'p10a6@test', '{"full_name":"Bad Phone","role":"teacher","organisation":"Some School","phone":"12"}');

-- ------------------------------------------------ sign-up can never set a role
select t.check('every sign-up starts as a student, whatever it asked for',
  (select count(*) from public.profiles where id::text ~ '-0000000000a[1-6]$' and role = 'student') = 6);
select t.check('asking for admin through sign-up gives nothing',
  (select count(*) from public.profiles where id = 'a0000000-0000-0000-0000-0000000000a3' and (is_admin is not true) and role = 'student') = 1
  and (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a3') = 0);
select t.check('asking for a teacher with no school creates no request',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a1') = 0);
select t.check('a teacher request with a school becomes a pending request, not a role',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2' and requested_role = 'teacher' and status = 'pending' and organisation = 'Kiambu Academy' and phone = '0712345678') = 1);
select t.check('a publisher request with a name becomes pending',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a4' and requested_role = 'publisher' and status = 'pending') = 1);
select t.check('a one-letter organisation is ignored',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a5') = 0);
select t.check('an invalid phone number is dropped but the request is kept',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a6' and phone is null) = 1);

-- ------------------------------------------------ pending applicants have no teacher powers
select t.check('a pending teacher is still a student to the database',
  t.scalar(:m2, 'select (public.current_user_role() = ''student'')::int') = 1);
select t.expect_error('a pending teacher cannot create a teacher quiz', :m2,
  $q$select public.create_quiz('T','Mathematics','Algebra','easy','teacher','[{"prompt":"1+1","options":["1","2"],"correct_index":1}]'::jsonb)$q$, 'WRONG_ROLE');
select t.expect_error('a pending teacher cannot create a class', :m2,
  $q$insert into public.classes (teacher_id, name) values ('a0000000-0000-0000-0000-0000000000a2', 'My class')$q$, 'violates row-level security');
select t.expect_error('a pending publisher cannot create a publisher profile', :m4,
  $q$insert into public.publishers (owner_id, name) values ('a0000000-0000-0000-0000-0000000000a4', 'Pat Press Ltd')$q$, 'violates row-level security');

-- ------------------------------------------------ nobody can write their own role or a request directly
select t.expect_error('nobody can change their own role', :m1, $q$update public.profiles set role = 'teacher' where id = 'a0000000-0000-0000-0000-0000000000a1'$q$, 'permission denied');
select t.expect_error('nobody can approve their own request directly', :m2, $q$update public.role_requests set status = 'approved' where user_id = 'a0000000-0000-0000-0000-0000000000a2'$q$, 'permission denied');
select t.expect_error('nobody can write a request row directly', :m1, $q$insert into public.role_requests (user_id, requested_role, organisation) values ('a0000000-0000-0000-0000-0000000000a1', 'teacher', 'Fake School')$q$, 'permission denied');
select t.expect_error('signed-out visitors cannot request a role', null, $q$select public.request_role('teacher','School','0712345678','x')$q$, 'permission denied', 'anon');

-- ------------------------------------------------ privacy of requests
select t.check('a person sees only their own request',
  t.scalar(:m2, 'select count(*) from public.role_requests') = 1
  and t.scalar(:m4, 'select count(*) from public.role_requests') = 1
  and t.scalar(:alice, 'select count(*) from public.role_requests') = 0);
select t.check('an administrator sees every request', t.scalar(:admin, 'select count(*) from public.role_requests') >= 3);

-- ------------------------------------------------ asking later
select t.run(:m1, $q$select public.request_role('teacher','Nairobi Primary','0711222333','Class 5 teacher')$q$);
select t.check('a student can ask later', (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a1' and status = 'pending') = 1);
select t.expect_error('only one open request at a time', :m1, $q$select public.request_role('publisher','Another','0711222333','')$q$, 'ALREADY_PENDING');
select t.expect_error('a teacher cannot ask for another role', :carol, $q$select public.request_role('publisher','Another','0711222333','')$q$, 'WRONG_ROLE');
select t.expect_error('admin is not a role anyone can ask for', :alice, $q$select public.request_role('admin','Zuriora','0711222333','')$q$, 'INVALID_INPUT');
select t.expect_error('a request needs a school or organisation', :alice, $q$select public.request_role('teacher','x','0711222333','')$q$, 'INVALID_INPUT');
select t.expect_error('a phone number must look like one', :alice, $q$select public.request_role('teacher','Some School','12','')$q$, 'INVALID_INPUT');

-- ------------------------------------------------ the administrator queue
select t.expect_error('a non-administrator cannot read the queue', :alice, 'select * from public.admin_list_role_requests()', 'NOT_ADMIN');
select t.check('the administrator queue lists pending requests with email and school',
  t.scalar(:admin, $q$select count(*) from public.admin_list_role_requests() where email = 'p10a2@test' and organisation = 'Kiambu Academy'$q$) = 1);
select t.expect_error('a non-administrator cannot approve', :m2,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2'), true, null)$q$, 'NOT_ADMIN');
select t.expect_error('a rejection needs a reason', :admin,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a4'), false, '')$q$, 'NOTE_REQUIRED');

select t.run(:admin, $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a4'), false, 'Please send proof of your company')$q$);
select t.check('a rejected request leaves the person a student, with the reason saved',
  (select role from public.profiles where id = 'a0000000-0000-0000-0000-0000000000a4') = 'student'
  and (select status || review_note from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a4' and status = 'rejected') = 'rejectedPlease send proof of your company');
select t.check('after a rejection the person can ask again',
  t.scalar(:m4, $q$select (public.request_role('publisher','Pat Press Ltd','0722333444','Documents attached to my email') is not null)::int$q$) = 1);

select t.run(:admin, $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2'), true, 'Verified by phone')$q$);
select t.check('approval changes the role and records who and when',
  (select role from public.profiles where id = 'a0000000-0000-0000-0000-0000000000a2') = 'teacher'
  and (select status from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2') = 'approved'
  and (select reviewed_by from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2') = 'a0000000-0000-0000-0000-0000000000ad'
  and (select reviewed_at from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2') is not null);
select t.check('an approved teacher now has the teacher role', t.scalar(:m2, 'select (public.current_user_role() = ''teacher'')::int') = 1);
select t.expect_error('a request cannot be reviewed twice', :admin,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000a2'), false, 'x')$q$, 'WRONG_STATUS');

-- a student already placed in a class must be moved out first
select t.run(:alice, $q$select public.request_role('teacher','Alice School','0733444555','')$q$);
select t.expect_error('a student in a class cannot be switched to teacher until removed', :admin,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-000000000001' and status = 'pending'), true, 'Checked by phone')$q$, 'HAS_STUDENT_LINKS');
select t.check('that refusal changed nothing', (select role from public.profiles where id = 'a0000000-0000-0000-0000-000000000001') = 'student');

-- an administrator cannot approve their own request
select t.run(:admin, $q$select public.request_role('institution','Admin School','0744555666','')$q$);
select t.expect_error('an administrator cannot approve their own request', :admin,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000ad' and status = 'pending'), true, null)$q$, 'NOT_ALLOWED');

select t.check('trigger helpers are not callable by anon or signed-in users',
  not has_function_privilege('anon','public.set_updated_at()','execute')
  and not has_function_privilege('authenticated','public.enforce_card_limit()','execute'));
-- phase 12: proof link, school match, approval needs a note
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000b1', 'p12b1@test', '{"full_name":"Proof Good","role":"teacher","organisation":"Kiambu Academy","proof_url":"https://kiambuacademy.example/staff"}'),
  ('a0000000-0000-0000-0000-0000000000b2', 'p12b2@test', '{"full_name":"Proof Bad","role":"teacher","organisation":"Some School","proof_url":"javascript:alert(1)"}');
select t.check('a real web address is kept as proof',
  (select proof_url from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000b1') = 'https://kiambuacademy.example/staff');
select t.check('a non-web proof link is dropped, the request is kept',
  (select count(*) from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000b2' and proof_url is null) = 1);
select t.expect_error('request_role refuses a proof link that is not a web address', :alice,
  $q$select public.request_role('teacher','Alice School','0733444555','','javascript:alert(1)')$q$, 'INVALID_INPUT');
select t.expect_error('approving needs a how-I-checked note', :admin,
  $q$select public.admin_review_role_request((select id from public.role_requests where user_id = 'a0000000-0000-0000-0000-0000000000b1' and status = 'pending'), true, '')$q$, 'NOTE_REQUIRED');
select t.check('the admin queue shows the proof link',
  t.scalar(:admin, 'select count(*) from public.admin_list_role_requests() where proof_url is not null') >= 1);
select t.check('only admins can read the queue',
  t.scalar(:alice, 'select count(*) from public.role_requests') <= 1);
\echo
\echo 'ALL PHASE 10 DATABASE CHECKS PASSED'
