-- Zuriora Phase 15: institution streams and teacher assignments (runs after phase 14)
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;
\ir ../../supabase/migrations/20261223000000_school_streams.sql

\set alice '''a0000000-0000-0000-0000-000000000001'''
\set carol '''a0000000-0000-0000-0000-000000000003'''
\set dave  '''a0000000-0000-0000-0000-000000000004'''
\set erin  '''a0000000-0000-0000-0000-000000000005'''
\set hank  '''a0000000-0000-0000-0000-000000000008'''

select id as dave_inst from public.institutions where owner_id = :dave \gset

select t.expect_error('a student cannot create a stream', :alice, format($q$select public.create_school_stream(%L, 'Grade 10', 'G')$q$, :'dave_inst'), 'NOT_ALLOWED');
select t.expect_error('a teacher who is not the owner cannot create a stream', :carol, format($q$select public.create_school_stream(%L, 'Grade 10', 'G')$q$, :'dave_inst'), 'NOT_ALLOWED');
select t.expect_error('an empty stream name is refused', :dave, format($q$select public.create_school_stream(%L, 'Grade 10', '  ')$q$, :'dave_inst'), 'INVALID_INPUT');
select t.run(:dave, format($q$select public.create_school_stream(%L, 'Grade 10', 'G')$q$, :'dave_inst'));
select t.run(:dave, format($q$select public.create_school_stream(%L, 'Grade 10', 'H')$q$, :'dave_inst'));
select t.expect_error('the same stream cannot be made twice', :dave, format($q$select public.create_school_stream(%L, 'Grade 10', 'G')$q$, :'dave_inst'), 'ALREADY_EXISTS');
select t.check('the owner sees both streams', t.scalar(:dave, format('select count(*) from public.school_streams where institution_id = %L', :'dave_inst')) = 2);
select t.check('a student at the school sees the streams', t.scalar(:alice, format('select count(*) from public.school_streams where institution_id = %L', :'dave_inst')) = 2);
select t.check('another school sees none of them', t.scalar(:erin, format('select count(*) from public.school_streams where institution_id = %L', :'dave_inst')) = 0);

select id as g10g from public.school_streams where institution_id = :'dave_inst' and stream_name = 'G' \gset

select t.expect_error('a student cannot assign a class teacher', :alice, format($q$select public.assign_class_teacher(%L, %L)$q$, :'g10g', :carol), 'NOT_ALLOWED');
select t.expect_error('a teacher from another school cannot be assigned', :dave, format($q$select public.assign_class_teacher(%L, %L)$q$, :'g10g', :hank), 'NOT_ALLOWED');
select t.run(:dave, format($q$select public.assign_class_teacher(%L, %L)$q$, :'g10g', :carol));
select t.check('the assignment waits for the teacher', t.scalar(:carol, 'select count(*) from public.my_stream_assignments() where status = ''pending''') = 1);
select t.run(:carol, format($q$select public.respond_to_stream_assignment(%L, true)$q$, :'g10g'));
select t.check('accepting makes it final', t.scalar(:carol, 'select count(*) from public.my_stream_assignments() where status = ''accepted''') = 1);
select t.run(:dave, format($q$select public.assign_class_teacher(%L, %L)$q$, :'g10g', :carol));
select t.check('reassigning keeps one class teacher per stream', t.scalar(:dave, format('select count(*) from public.stream_teachers where stream_id = %L and role = ''class_teacher''', :'g10g')) = 1);
select t.check('a new assignment is pending again', t.scalar(:carol, 'select count(*) from public.my_stream_assignments() where status = ''pending''') = 1);
select t.expect_error('a teacher cannot accept someone else''s assignment', :hank, format($q$select public.respond_to_stream_assignment(%L, true)$q$, :'g10g'), 'NOT_FOUND');
select t.run(:carol, format($q$select public.respond_to_stream_assignment(%L, false)$q$, :'g10g'));
select t.check('declining removes the assignment', t.scalar(:carol, 'select count(*) from public.my_stream_assignments()') = 0);

select t.run(:dave, format($q$select public.assign_grade_coordinator(%L, 'Grade 10', %L)$q$, :'dave_inst', :carol));
select t.run(:dave, format($q$select public.assign_grade_coordinator(%L, 'Grade 10', %L)$q$, :'dave_inst', :carol));
select t.check('one coordinator per grade', t.scalar(:dave, format('select count(*) from public.grade_coordinators where institution_id = %L', :'dave_inst')) = 1);
select t.expect_error('a grade coordinator must be a teacher at the school', :dave, format($q$select public.assign_grade_coordinator(%L, 'Grade 10', %L)$q$, :'dave_inst', :hank), 'NOT_ALLOWED');
select t.check('a teacher at another school cannot read these assignments', t.scalar(:hank, 'select count(*) from public.stream_teachers') = 0);
select t.expect_error('nobody can insert a stream directly', :dave, format($q$insert into public.school_streams (institution_id, grade_name, stream_name) values (%L, 'Grade 11', 'A')$q$, :'dave_inst'), 'row-level security');
