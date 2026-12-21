-- Zuriora Phase 14: KSEF project workspace (runs after phases 1 to 13)
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;
\ir ../../supabase/migrations/20261113000000_phase14_ksef.sql
\ir ../../supabase/migrations/20261221000000_ksef_sharing.sql
\ir ../../supabase/migrations/20261222000000_ksef_teacher_institution.sql

\set kid   '''a0000000-0000-0000-0000-0000000000c1'''
\set adult '''a0000000-0000-0000-0000-0000000000c2'''
\set carol '''a0000000-0000-0000-0000-000000000003'''
\set hank  '''a0000000-0000-0000-0000-000000000008'''
\set frank '''a0000000-0000-0000-0000-000000000006'''

select t.check('the stored score sheet adds up to 80 marks', (select sum(max_points) from public.ksef_rubric) = 80
  and (select sum(max_points) from public.ksef_rubric where part = 'A') = 30
  and (select sum(max_points) from public.ksef_rubric where part = 'B') = 15
  and (select sum(max_points) from public.ksef_rubric where part = 'C') = 35);
select t.expect_error('signed-out visitors cannot create a project', null, $q$select public.create_ksef_project('Solar dryer','senior','Energy and Transportation')$q$, 'permission denied', 'anon');
select t.expect_error('a teacher cannot create a student project', :carol, $q$select public.create_ksef_project('Solar dryer','senior','Energy and Transportation')$q$, 'NOT_ALLOWED');
select t.expect_error('a bad level is refused', :adult, $q$select public.create_ksef_project('Solar dryer','college','Energy')$q$, 'INVALID_INPUT');
select t.run(:adult, $q$select public.create_ksef_project('Solar fruit dryer','senior','Energy and Transportation')$q$);
select id as pid from public.ksef_projects where owner_id = 'a0000000-0000-0000-0000-0000000000c2' \gset

select t.run(:adult, format('select public.save_ksef_section(%L, %L, %L, true)', :'pid', 'abstract', 'We built a dryer.'));
select t.expect_error('an unknown section is refused', :adult, format('select public.save_ksef_section(%L, %L, %L, true)', :'pid', 'secret', 'x'), 'INVALID_INPUT');
select t.expect_error('another student cannot edit it', :kid, format('select public.save_ksef_section(%L, %L, %L, true)', :'pid', 'abstract', 'hacked'), 'NOT_FOUND');
select t.check('another student cannot read it', t.scalar(:kid, 'select count(*) from public.ksef_projects') = 0);
-- Carol must be an active teacher at the institution that runs her class (see migration 20261222).
insert into public.memberships (institution_id, user_id, role, status)
select distinct institution_id, :carol::uuid, 'teacher'::public.membership_role, 'active'::public.membership_status from public.classes where name = 'Under 18 class' and teacher_id = :carol
on conflict (institution_id, user_id) do update set role = 'teacher', status = 'active';
select t.check('a teacher cannot read a private project', t.scalar(:carol, 'select count(*) from public.ksef_projects') = 0);
select t.check('the owner can share with the class teacher', t.scalar(:adult, format('select case when public.set_ksef_sharing(%L, true) then 1 else 0 end', :'pid')) = 1);
select t.check('a teacher of the student can read a shared project', t.scalar(:carol, 'select count(*) from public.ksef_projects') = 1
  and t.scalar(:carol, 'select count(*) from public.ksef_sections') = 1);
update public.memberships set status = 'pending' where user_id = :carol and role = 'teacher';
select t.check('a teacher who has left the institution cannot read a shared project', t.scalar(:carol, 'select count(*) from public.ksef_projects') = 0);
update public.memberships set status = 'active' where user_id = :carol and role = 'teacher';
select t.check('a teacher with no link to the student cannot', t.scalar(:hank, 'select count(*) from public.ksef_projects') = 0);
select t.expect_error('a teacher cannot edit the report', :carol, format('select public.save_ksef_section(%L, %L, %L, true)', :'pid', 'abstract', 'x'), 'NOT_FOUND');
select t.expect_error('nobody can write sections directly', :adult, format('update public.ksef_sections set body = %L', 'x'), 'permission denied');

select t.expect_error('a student cannot score their own project', :adult, format($f$select public.save_ksef_scores(%L, 'self', '{"A1":2}'::jsonb, null)$f$, :'pid'), 'NOT_ALLOWED');
select t.expect_error('a student cannot post a teacher score', :adult, format($f$select public.save_ksef_scores(%L, 'teacher', '{"A1":2}'::jsonb, null)$f$, :'pid'), 'NOT_ALLOWED');
select t.expect_error('an unrelated teacher cannot score', :hank, format($f$select public.save_ksef_scores(%L, 'teacher', '{"A1":2}'::jsonb, null)$f$, :'pid'), 'NOT_ALLOWED');
select t.check('the class teacher can score',
  t.scalar(:carol, format($f$select public.save_ksef_scores(%L, 'teacher', '{"A1":2,"A2":1}'::jsonb, 'Good start')$f$, :'pid')) = 3);
select t.check('the student sees the teacher feedback', t.scalar(:adult, 'select count(*) from public.ksef_scores where kind = ''teacher''') = 1);
select t.check('the teacher list shows the project', t.scalar(:carol, 'select count(*) from public.teacher_ksef_projects()') = 1);
select t.check('the owner can take sharing back', t.scalar(:adult, format('select case when public.set_ksef_sharing(%L, false) then 1 else 0 end', :'pid')) = 0);
select t.check('after sharing is removed the teacher cannot read', t.scalar(:carol, 'select count(*) from public.ksef_projects') = 0);
select t.check('the limit is 5 projects per student', (select count(*) from public.ksef_projects) = 1);
select t.run(:adult, $q$select public.create_ksef_project('Project 2','jss','Agriculture')$q$);
select t.run(:adult, $q$select public.create_ksef_project('Project 3','jss','Agriculture')$q$);
select t.run(:adult, $q$select public.create_ksef_project('Project 4','jss','Agriculture')$q$);
select t.run(:adult, $q$select public.create_ksef_project('Project 5','jss','Agriculture')$q$);
select t.expect_error('a sixth project is refused', :adult, $q$select public.create_ksef_project('Project 6','jss','Agriculture')$q$, 'LIMIT');
select t.check('the owner can delete a project', t.affected(:adult, format('delete from public.ksef_projects where id = %L', :'pid')) = 1);
select t.check('deleting removes its sections and scores', (select count(*) from public.ksef_sections) = 0 and (select count(*) from public.ksef_scores) = 0);

\echo
\echo 'ALL PHASE 14 DATABASE CHECKS PASSED'
