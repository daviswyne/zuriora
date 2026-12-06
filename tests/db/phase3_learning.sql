-- ============================================================================
-- Zuriora Phase 3: learning database security tests
--
-- Runs AFTER phase1_rls.sql and phase2_library.sql in the same scratch database.
-- Tries to break: class authorization, answer-key secrecy, grading integrity,
-- Strict Class rules, teacher visibility limits and flashcard privacy.
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261102000000_phase3_learning.sql

-- ---------------------------------------------------------------- helpers
create function t.make_class(uid uuid, key text, inst uuid, cname text) returns void language plpgsql as $$
declare new_id uuid;
begin
  perform t.as_user(uid);
  insert into public.classes (teacher_id, institution_id, name, grade_level, subject)
  values (uid, inst, cname, 'Grade 9', 'Mathematics') returning id into new_id;
  reset role;
  insert into t.ids values (key, new_id);
end $$;

-- n questions with four options each; the right answer rotates; every question has `topic`
create function t.qjson(n int, topic text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object(
    'prompt', 'Question ' || i,
    'options', jsonb_build_array('A', 'B', 'C', 'D'),
    'correct_index', i % 4,
    'explanation', 'Because ' || i,
    'topic', topic) order by i)
  from generate_series(1, n) i
$$;

create function t.make_quiz(uid uuid, key text, src text, n int, topic text) returns void language plpgsql as $$
declare new_id uuid; qj jsonb := t.qjson(n, topic);
begin
  perform t.as_user(uid);
  select public.create_quiz('Quiz ' || key, 'Mathematics', topic, 'medium', src, qj) into new_id;
  reset role;
  insert into t.ids values (key, new_id);
end $$;

create function t.gen(uid uuid, key text, subj text, topic text, diff text, cnt int) returns void language plpgsql as $$
declare new_id uuid;
begin
  perform t.as_user(uid);
  select public.generate_bank_quiz(subj, topic, diff, cnt) into new_id;
  reset role;
  insert into t.ids values (key, new_id);
end $$;

create function t.make_assignment(uid uuid, key text, cls uuid, quiz uuid) returns void language plpgsql as $$
declare new_id uuid;
begin
  perform t.as_user(uid);
  insert into public.assignments (class_id, quiz_id, title, created_by, due_at)
  values (cls, quiz, 'Homework ' || key, uid, now() + interval '7 days') returning id into new_id;
  reset role;
  insert into t.ids values (key, new_id);
end $$;

-- answers where the first n_correct questions are right and the rest are wrong (needs superuser to read keys)
create function t.answers_for(quiz uuid, n_correct int) returns jsonb language sql as $$
  select coalesce(jsonb_object_agg(q.id::text,
           case when q.position <= n_correct then k.correct_index
                else (k.correct_index + 1) % jsonb_array_length(q.options) end), '{}'::jsonb)
  from public.quiz_questions q join public.quiz_answer_keys k on k.question_id = q.id
  where q.quiz_id = quiz
$$;

create function t.answers_const(quiz uuid, v int) returns jsonb language sql as $$
  select coalesce(jsonb_object_agg(id::text, v), '{}'::jsonb) from public.quiz_questions where quiz_id = quiz
$$;

-- submit an attempt as a user and return its id
create function t.take(uid uuid, quiz uuid, asg uuid, n_correct int) returns uuid language plpgsql as $$
declare ans jsonb := t.answers_for(quiz, n_correct); att uuid;
begin
  perform t.as_user(uid);
  select public.submit_quiz_attempt(quiz, asg, ans) into att;
  reset role;
  return att;
end $$;

create function t.submit(uid uuid, quiz uuid, asg uuid, answers jsonb) returns void language plpgsql as $$
begin
  perform t.as_user(uid);
  perform public.submit_quiz_attempt(quiz, asg, answers);
  reset role;
end $$;

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set erin    '''a0000000-0000-0000-0000-000000000005'''
\set gina    '''a0000000-0000-0000-0000-000000000007'''
\set hank    '''a0000000-0000-0000-0000-000000000008'''
\set ivy     '''a0000000-0000-0000-0000-000000000009'''
\set zed     '''a0000000-0000-0000-0000-00000000000d'''
\set yara    '''a0000000-0000-0000-0000-00000000000e'''
\set xena    '''a0000000-0000-0000-0000-00000000000f'''

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-00000000000d', 'zed@test',  '{"full_name":"Zed Student","role":"student"}'),
  ('a0000000-0000-0000-0000-00000000000e', 'yara@test', '{"full_name":"Yara Student","role":"student"}'),
  ('a0000000-0000-0000-0000-00000000000f', 'xena@test', '{"full_name":"Xena Student","role":"student"}');

insert into public.institutions (owner_id, name, type) values (:dave, 'Phase3 School', 'school') on conflict (owner_id) do nothing;
insert into public.institutions (owner_id, name, type) values (:erin, 'Erin Academy', 'school') on conflict (owner_id) do nothing;
select id as dave_inst from public.institutions where owner_id = :dave \gset
select id as erin_inst from public.institutions where owner_id = :erin \gset

delete from public.memberships where user_id in (:alice, :bob, :carol, :gina, :hank, :zed, :yara, :xena);
insert into public.memberships (institution_id, user_id, role, status) values
  (:'dave_inst', :carol, 'teacher', 'active'),
  (:'dave_inst', :alice, 'student', 'active'),
  (:'dave_inst', :bob,   'student', 'active'),
  (:'dave_inst', :zed,   'student', 'active'),
  (:'erin_inst', :gina,  'student', 'active'),
  (:'erin_inst', :hank,  'teacher', 'active');

-- ================================================================ 1. classes
select t.make_class(:carol, 'class1', :'dave_inst', 'Grade 9 Maths');
select t.check('a teacher can create a class at their own institution',
  (select teacher_id from public.classes where id = t.id('class1')) = :carol);
select t.expect_error('a teacher cannot create a class at an institution they do not belong to', :hank,
  format('insert into public.classes (teacher_id, institution_id, name) values (%L, %L, ''Sneaky'')', 'a0000000-0000-0000-0000-000000000008', :'dave_inst'),
  'row-level security');
select t.expect_error('a student cannot create a class', :alice,
  format('insert into public.classes (teacher_id, institution_id, name) values (%L, %L, ''Nope'')', 'a0000000-0000-0000-0000-000000000001', :'dave_inst'),
  'row-level security');
select t.expect_error('a teacher cannot create a class in someone else''s name', :carol,
  format('insert into public.classes (teacher_id, institution_id, name) values (%L, %L, ''Fake'')', 'a0000000-0000-0000-0000-000000000008', :'dave_inst'),
  'row-level security');

insert into public.classes (teacher_id, institution_id, name)
  select :carol, :'dave_inst', 'filler ' || g from generate_series(1, 29) g;
select t.expect_error('a teacher is limited to 30 classes', :carol,
  format('insert into public.classes (teacher_id, institution_id, name) values (%L, %L, ''One too many'')', 'a0000000-0000-0000-0000-000000000003', :'dave_inst'),
  'LIMIT_REACHED');
delete from public.classes where name like 'filler %';

select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000001'));
select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000002'));
select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000002'));
select t.check('students of the institution can be added to a class (adding twice is harmless)',
  (select count(*) from public.class_members where class_id = t.id('class1')) = 2);
select t.expect_error('a student from another institution cannot be added', :carol,
  format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000007'), 'NOT_IN_INSTITUTION');
select t.expect_error('a teacher cannot add students to another teacher''s class', :hank,
  format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000001'), 'NOT_FOUND');
select t.expect_error('a student cannot add anyone to a class', :alice,
  format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000002'), 'NOT_FOUND');
select t.expect_error('class membership cannot be written directly', :alice,
  format('insert into public.class_members (class_id, student_id) values (%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000001'), 'permission denied');

select t.check('class visibility: members, their teacher and the institution owner only',
  t.scalar(:alice, 'select count(*) from public.classes') = 1
  and t.scalar(:bob, 'select count(*) from public.classes') = 1
  and t.scalar(:carol, 'select count(*) from public.classes') = 1
  and t.scalar(:dave, 'select count(*) from public.classes') = 1
  and t.scalar(:gina, 'select count(*) from public.classes') = 0
  and t.scalar(:hank, 'select count(*) from public.classes') = 0
  and t.scalar(:erin, 'select count(*) from public.classes') = 0);
select t.check('class rosters: a student sees only themselves; teacher and owner see everyone',
  t.scalar(:alice, 'select count(*) from public.class_members') = 1
  and t.scalar(:carol, 'select count(*) from public.class_members') = 2
  and t.scalar(:dave, 'select count(*) from public.class_members') = 2
  and t.scalar(:hank, 'select count(*) from public.class_members') = 0);

-- ================================================================ 2. quizzes and answer keys
select t.make_quiz(:carol, 'q_teacher', 'teacher', 3, 'Fractions');
select t.make_quiz(:hank,  'q_hank',    'teacher', 2, 'Algebra');
select t.check('a teacher can build a quiz with answer keys',
  (select count(*) from public.quiz_questions where quiz_id = t.id('q_teacher')) = 3
  and (select count(*) from public.quiz_answer_keys where quiz_id = t.id('q_teacher')) = 3);
select t.expect_error('a student cannot create a "teacher" quiz', :alice,
  format('select public.create_quiz(''X quiz'', ''Maths'', null, null, ''teacher'', %L)', t.qjson(1, 'x')), 'WRONG_ROLE');
select t.expect_error('quiz creation rejects an empty question list', :carol,
  'select public.create_quiz(''Empty quiz'', ''Maths'', null, null, ''teacher'', ''[]''::jsonb)', 'INVALID_QUESTIONS');
select t.expect_error('quiz creation rejects a correct answer outside the options', :carol,
  $q$select public.create_quiz('Bad index', 'Maths', null, null, 'teacher', '[{"prompt":"p","options":["a","b"],"correct_index":2}]'::jsonb)$q$, 'INVALID_QUESTIONS');
select t.expect_error('quiz creation rejects a question with one option', :carol,
  $q$select public.create_quiz('One option', 'Maths', null, null, 'teacher', '[{"prompt":"p","options":["a"],"correct_index":0}]'::jsonb)$q$, 'INVALID_QUESTIONS');
select t.expect_error('quiz creation rejects non-text options', :carol,
  $q$select public.create_quiz('Bad options', 'Maths', null, null, 'teacher', '[{"prompt":"p","options":["a",5],"correct_index":0}]'::jsonb)$q$, 'INVALID_QUESTIONS');
select t.expect_error('quiz creation rejects a blank prompt', :carol,
  $q$select public.create_quiz('Blank prompt', 'Maths', null, null, 'teacher', '[{"prompt":"  ","options":["a","b"],"correct_index":0}]'::jsonb)$q$, 'INVALID_QUESTIONS');
select t.expect_error('quiz creation rejects a too-short title', :carol,
  format('select public.create_quiz(''x'', ''Maths'', null, null, ''teacher'', %L)', t.qjson(1, 'x')), 'INVALID_INPUT');
select t.expect_error('quiz creation rejects an unknown source', :carol,
  format('select public.create_quiz(''Valid title'', ''Maths'', null, null, ''bank'', %L)', t.qjson(1, 'x')), 'INVALID_INPUT');
select t.expect_error('quizzes cannot be inserted directly', :carol,
  format('insert into public.quizzes (owner_id, title, subject, source) values (%L, ''Direct'', ''Maths'', ''teacher'')', 'a0000000-0000-0000-0000-000000000003'), 'permission denied');
select t.expect_error('the question bank cannot be read by users', :alice,
  'select count(*) from public.question_bank', 'permission denied');
select t.expect_error('questions carry no correct_index column for clients', :alice,
  'select correct_index from public.quiz_questions', 'does not exist');

select t.check('before assignment: students and other teachers cannot see the quiz',
  t.scalar(:alice, 'select count(*) from public.quizzes') = 0
  and t.scalar(:hank, format('select count(*) from public.quizzes where id = %L', t.id('q_teacher'))) = 0
  and t.scalar(:carol, format('select count(*) from public.quizzes where id = %L', t.id('q_teacher'))) = 1);

-- ================================================================ 3. assignments
select t.expect_error('a teacher cannot assign a quiz they do not own', :carol,
  format('insert into public.assignments (class_id, quiz_id, title, created_by) values (%L, %L, ''Stolen quiz'', %L)', t.id('class1'), t.id('q_hank'), 'a0000000-0000-0000-0000-000000000003'),
  'row-level security');
select t.expect_error('a student cannot create assignments', :alice,
  format('insert into public.assignments (class_id, quiz_id, title, created_by) values (%L, %L, ''Self'', %L)', t.id('class1'), t.id('q_teacher'), 'a0000000-0000-0000-0000-000000000001'),
  'row-level security');
select t.expect_error('a teacher cannot assign work to a class they do not teach', :hank,
  format('insert into public.assignments (class_id, quiz_id, title, created_by) values (%L, %L, ''Wrong class'', %L)', t.id('class1'), t.id('q_hank'), 'a0000000-0000-0000-0000-000000000008'),
  'row-level security');
select t.make_assignment(:carol, 'asg1', t.id('class1'), t.id('q_teacher'));
select t.check('assignments are visible to the class, its teacher and the institution owner only',
  t.scalar(:alice, 'select count(*) from public.assignments') = 1
  and t.scalar(:bob, 'select count(*) from public.assignments') = 1
  and t.scalar(:carol, 'select count(*) from public.assignments') = 1
  and t.scalar(:dave, 'select count(*) from public.assignments') = 1
  and t.scalar(:gina, 'select count(*) from public.assignments') = 0
  and t.scalar(:hank, 'select count(*) from public.assignments') = 0);
select t.check('after assignment: students in the class can open the quiz and its questions',
  t.scalar(:alice, format('select count(*) from public.quizzes where id = %L', t.id('q_teacher'))) = 1
  and t.scalar(:alice, format('select count(*) from public.quiz_questions where quiz_id = %L', t.id('q_teacher'))) = 3
  and t.scalar(:gina, format('select count(*) from public.quiz_questions where quiz_id = %L', t.id('q_teacher'))) = 0);
select t.check('answer keys stay hidden from students even after assignment; the teacher can read them',
  t.scalar(:alice, 'select count(*) from public.quiz_answer_keys') = 0
  and t.scalar(:bob, 'select count(*) from public.quiz_answer_keys') = 0
  and t.scalar(:carol, format('select count(*) from public.quiz_answer_keys where quiz_id = %L', t.id('q_teacher'))) = 3
  and t.scalar(:hank, format('select count(*) from public.quiz_answer_keys where quiz_id = %L', t.id('q_teacher'))) = 0);

-- ================================================================ 4. attempts and grading
select t.take(:alice, t.id('q_teacher'), t.id('asg1'), 2) as att \gset
select t.check('grading is done by the database: 2 of 3 correct gives 66.67%',
  (select correct_count = 2 and total = 3 and score_percent = 66.67 from public.quiz_attempts where id = :'att'));
select t.check('a finished attempt keeps a snapshot with the right answer and explanation',
  t.scalar(:alice, format('select count(*) from public.attempt_answers where attempt_id = %L and explanation like ''Because%%''', :'att')) = 3
  and (select count(*) from public.attempt_answers where attempt_id = :'att' and is_correct) = 2);
select t.check('attempt visibility: the student, the teacher and the institution owner only',
  t.scalar(:alice, 'select count(*) from public.quiz_attempts') = 1
  and t.scalar(:carol, 'select count(*) from public.quiz_attempts') = 1
  and t.scalar(:dave, 'select count(*) from public.quiz_attempts') = 1
  and t.scalar(:bob, 'select count(*) from public.quiz_attempts') = 0
  and t.scalar(:hank, 'select count(*) from public.quiz_attempts') = 0
  and t.scalar(:gina, 'select count(*) from public.quiz_attempts') = 0
  and t.scalar(:erin, 'select count(*) from public.quiz_attempts') = 0);
select t.check('answer snapshots follow the same privacy',
  t.scalar(:carol, 'select count(*) from public.attempt_answers') = 3
  and t.scalar(:bob, 'select count(*) from public.attempt_answers') = 0
  and t.scalar(:hank, 'select count(*) from public.attempt_answers') = 0);

select t.expect_error('a student outside the class cannot submit the assignment', :gina,
  format('select public.submit_quiz_attempt(%L, %L, %L)', t.id('q_teacher'), t.id('asg1'), t.answers_for(t.id('q_teacher'), 3)), 'NOT_FOUND');
select t.expect_error('a student cannot take a quiz that was never shared with them', :gina,
  format('select public.submit_quiz_attempt(%L, null, %L)', t.id('q_teacher'), t.answers_for(t.id('q_teacher'), 3)), 'NOT_FOUND');
select t.expect_error('the teacher cannot submit a student assignment attempt', :carol,
  format('select public.submit_quiz_attempt(%L, %L, %L)', t.id('q_teacher'), t.id('asg1'), t.answers_for(t.id('q_teacher'), 3)), 'NOT_FOUND');
select t.expect_error('answers must be a JSON object', :alice,
  format('select public.submit_quiz_attempt(%L, %L, ''[]''::jsonb)', t.id('q_teacher'), t.id('asg1')), 'INVALID_ANSWERS');

select t.submit(:bob, t.id('q_teacher'), t.id('asg1'), '{"not-a-question":"abc"}'::jsonb);
select t.submit(:bob, t.id('q_teacher'), t.id('asg1'), t.answers_const(t.id('q_teacher'), 99));
select t.check('garbage or out-of-range answers never crash grading: they count as wrong',
  (select count(*) from public.quiz_attempts where user_id = :bob and score_percent = 0 and correct_count = 0) = 2
  and (select count(*) from public.attempt_answers aa join public.quiz_attempts qa on qa.id = aa.attempt_id where qa.user_id = :bob and aa.chosen_index is null) = 6);

select t.take(:alice, t.id('q_teacher'), t.id('asg1'), 3);
select t.take(:alice, t.id('q_teacher'), t.id('asg1'), 2);
select t.expect_error('a fourth attempt on one assignment is refused', :alice,
  format('select public.submit_quiz_attempt(%L, %L, %L)', t.id('q_teacher'), t.id('asg1'), t.answers_for(t.id('q_teacher'), 3)), 'ATTEMPT_LIMIT');

select t.expect_error('clients cannot write attempts directly', :alice,
  format('insert into public.quiz_attempts (user_id, quiz_title, total, correct_count, score_percent) values (%L, ''Fake'', 10, 10, 100)', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');
select t.expect_error('clients cannot edit their own score', :alice,
  'update public.quiz_attempts set score_percent = 100', 'permission denied');
select t.expect_error('clients cannot delete attempts', :alice,
  'delete from public.quiz_attempts', 'permission denied');
select t.expect_error('clients cannot edit answer snapshots', :alice,
  'update public.attempt_answers set is_correct = true', 'permission denied');
select t.expect_error('signed-out visitors cannot grade quizzes', null,
  format('select public.submit_quiz_attempt(%L, null, ''{}''::jsonb)', t.id('q_teacher')), 'permission denied', 'anon');

-- ================================================================ 5. question-bank quizzes
select t.gen(:alice, 'alice_bank', 'Mathematics', 'Algebra', null, 5);
select t.check('a bank quiz has the requested number of questions and belongs to the student',
  (select count(*) from public.quiz_questions where quiz_id = t.id('alice_bank')) = 5
  and (select owner_id from public.quizzes where id = t.id('alice_bank')) = :alice
  and (select source from public.quizzes where id = t.id('alice_bank')) = 'bank');
select t.check('nobody can read the answer key of a bank quiz before answering, not even its owner',
  t.scalar(:alice, 'select count(*) from public.quiz_answer_keys') = 0
  and t.scalar(:alice, format('select count(*) from public.quiz_questions where quiz_id = %L', t.id('alice_bank'))) = 5);
select t.check('shuffling keeps every answer key pointing at the right option text',
  not exists (
    select 1 from public.quiz_questions qq
      join public.quiz_answer_keys k on k.question_id = qq.id
      join public.question_bank b on b.prompt = qq.prompt
     where qq.quiz_id = t.id('alice_bank')
       and ((qq.options ->> k.correct_index::int) <> (b.options ->> b.correct_index::int)
         or (select array_agg(x order by x) from jsonb_array_elements_text(qq.options) x)
            <> (select array_agg(x order by x) from jsonb_array_elements_text(b.options) x))));
select t.expect_error('a subject with no questions is refused', :alice,
  'select public.generate_bank_quiz(''Underwater Basket Weaving'', null, null, 5)', 'NO_QUESTIONS');
select t.expect_error('an unknown difficulty is refused', :alice,
  'select public.generate_bank_quiz(''Mathematics'', null, ''impossible'', 5)', 'INVALID_INPUT');
select t.gen(:alice, 'alice_big', 'Mathematics', null, null, 100);
select t.gen(:alice, 'alice_small', 'Mathematics', 'Algebra', null, 1);
select t.gen(:alice, 'alice_hard', 'Mathematics', null, 'hard', 20);
select t.check('question counts are limited to 3..20 and difficulty filters work',
  (select count(*) from public.quiz_questions where quiz_id = t.id('alice_big')) = 20
  and (select count(*) from public.quiz_questions where quiz_id = t.id('alice_small')) = 3
  and (select count(*) from public.quiz_questions where quiz_id = t.id('alice_hard')) = 5);
select t.check('the catalogue shows counts only',
  t.scalar(:alice, 'select count(*) from public.bank_catalog()') > 10);
select t.expect_error('signed-out visitors cannot generate quizzes', null,
  'select public.generate_bank_quiz(''Mathematics'', null, null, 5)', 'permission denied', 'anon');

insert into public.quizzes (owner_id, title, subject, source)
  select :bob, 'rate filler', 'Mathematics', 'bank' from generate_series(1, 40);
select t.expect_error('more than 40 quizzes in a day is refused', :bob,
  'select public.generate_bank_quiz(''Mathematics'', null, null, 5)', 'RATE_LIMIT');
select t.expect_error('the same limit protects custom quizzes', :bob,
  format('select public.create_quiz(''Too many'', ''Maths'', null, null, ''custom'', %L)', t.qjson(1, 'x')), 'RATE_LIMIT');
delete from public.quizzes where title = 'rate filler';

select t.make_quiz(:alice, 'alice_custom', 'custom', 3, 'Fractions');
select t.check('people can read the key of a quiz they wrote themselves (their own practice)',
  t.scalar(:alice, format('select count(*) from public.quiz_answer_keys where quiz_id = %L', t.id('alice_custom'))) = 3);

-- ================================================================ 6. Strict Class
select t.make_class(:carol, 'class_zed_dummy', :'dave_inst', 'Extra class');
select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-00000000000d'));

select t.gen(:zed, 'zed_q1', 'Mathematics', 'Algebra', null, 6);
select t.take(:zed, t.id('zed_q1'), null, 0);
select t.gen(:zed, 'zed_q2', 'Mathematics', 'Algebra', null, 6);
select t.take(:zed, t.id('zed_q2'), null, 0);
select t.check('Strict Class does not start after only two attempts',
  (select count(*) from public.strict_plans where user_id = :zed) = 0);
select t.gen(:zed, 'zed_q3', 'Mathematics', 'Algebra', null, 6);
select t.take(:zed, t.id('zed_q3'), null, 0);
select t.check('Strict Class starts when recent scores fall below 60%, with weak topics, baseline and a 70% target',
  (select count(*) from public.strict_plans where user_id = :zed and status = 'active') = 1
  and (select reason from public.strict_plans where user_id = :zed) = 'below_60'
  and (select baseline_percent from public.strict_plans where user_id = :zed) = 0
  and (select target_percent from public.strict_plans where user_id = :zed) = 70
  and (select weak_topics from public.strict_plans where user_id = :zed) = array['Algebra']);
select t.gen(:zed, 'zed_q4', 'Mathematics', 'Algebra', null, 6);
select t.take(:zed, t.id('zed_q4'), null, 0);
select t.check('only one active plan exists however many low scores follow',
  (select count(*) from public.strict_plans where user_id = :zed and status = 'active') = 1);

select t.check('the student and their teacher can see the plan; classmates and other teachers cannot',
  t.scalar(:zed, 'select count(*) from public.strict_plans') = 1
  and t.scalar(:carol, 'select count(*) from public.strict_plans') = 1
  and t.scalar(:bob, 'select count(*) from public.strict_plans') = 0
  and t.scalar(:hank, 'select count(*) from public.strict_plans') = 0
  and t.scalar(:gina, 'select count(*) from public.strict_plans') = 0);
select t.check('the teacher does not see the student''s private practice attempts',
  t.scalar(:carol, format('select count(*) from public.quiz_attempts where user_id = %L', 'a0000000-0000-0000-0000-00000000000d')) = 0);
select t.expect_error('a student cannot edit their own plan', :zed,
  'update public.strict_plans set status = ''recovered''', 'permission denied');
select t.expect_error('a student cannot lower their own target', :zed,
  'update public.strict_plans set target_percent = 60', 'permission denied');
select t.expect_error('a student cannot create or delete plans', :zed,
  'delete from public.strict_plans', 'permission denied');

select t.expect_error('starting a Strict Class session needs an active plan', :bob,
  'select public.start_strict_session(''practice'')', 'NO_ACTIVE_PLAN');
select t.expect_error('only practice or retest sessions exist', :zed,
  'select public.start_strict_session(''surprise'')', 'INVALID_INPUT');
select t.run(:zed, 'select public.start_strict_session(''practice'')');
select t.check('practice sets contain only the weak topics and are linked to the plan',
  (select practice_quiz_id from public.strict_plans where user_id = :zed and status = 'active') is not null
  and (select count(*) from public.quiz_questions where quiz_id = (select practice_quiz_id from public.strict_plans where user_id = :zed and status = 'active')) > 0
  and (select count(*) from public.quiz_questions where quiz_id = (select practice_quiz_id from public.strict_plans where user_id = :zed and status = 'active') and topic <> 'Algebra') = 0);

select t.run(:zed, 'select public.start_strict_session(''retest'')');
select t.take(:zed, (select retest_quiz_id from public.strict_plans where user_id = :zed and status = 'active'), null, 0);
select t.check('failing the retest keeps the plan open, counts the retest and asks for a fresh one',
  (select status from public.strict_plans where user_id = :zed order by created_at desc limit 1) = 'active'
  and (select retests_taken from public.strict_plans where user_id = :zed order by created_at desc limit 1) = 1
  and (select best_retest from public.strict_plans where user_id = :zed order by created_at desc limit 1) = 0
  and (select retest_quiz_id from public.strict_plans where user_id = :zed order by created_at desc limit 1) is null);

select t.run(:zed, 'select public.start_strict_session(''retest'')');
select t.take(:zed, (select retest_quiz_id from public.strict_plans where user_id = :zed and status = 'active'), null, 100);
select t.check('passing the retest at the 70% target recovers the plan',
  (select count(*) from public.strict_plans where user_id = :zed and status = 'recovered') = 1
  and (select recovered_at from public.strict_plans where user_id = :zed and status = 'recovered') is not null
  and (select count(*) from public.strict_plans where user_id = :zed and status = 'active') = 0
  and (select retests_taken from public.strict_plans where user_id = :zed and status = 'recovered') = 2);

select t.gen(:zed, 'zed_q5', 'Mathematics', 'Algebra', null, 6);
select t.take(:zed, t.id('zed_q5'), null, 0);
select t.take(:zed, t.id('zed_q5'), null, 0);
select t.check('after recovery old scores are forgotten: two new low scores do not reopen the plan',
  (select count(*) from public.strict_plans where user_id = :zed and status = 'active') = 0);
select t.take(:zed, t.id('zed_q5'), null, 0);
select t.check('three new low scores after recovery can open a new plan',
  (select count(*) from public.strict_plans where user_id = :zed and status = 'active') = 1);

-- a sharp decline starts Strict Class even when scores are still above 60%
select t.make_quiz(:yara, 'y3', 'custom', 3, 'Fractions');
select t.take(:yara, t.id('y3'), null, 3);
select t.take(:yara, t.id('y3'), null, 3);
select t.take(:yara, t.id('y3'), null, 3);
select t.take(:yara, t.id('y3'), null, 2);
select t.take(:yara, t.id('y3'), null, 2);
select t.check('no plan yet after 5 attempts with a small dip',
  (select count(*) from public.strict_plans where user_id = :yara) = 0);
select t.take(:yara, t.id('y3'), null, 2);
select t.check('a drop of 15+ points from the previous three attempts starts Strict Class ("decline")',
  (select reason from public.strict_plans where user_id = :yara and status = 'active') = 'decline'
  and (select baseline_percent from public.strict_plans where user_id = :yara) = 66.67
  and (select array_length(weak_topics, 1) from public.strict_plans where user_id = :yara) >= 1);

-- boundary: exactly 60% is NOT below 60%
select t.make_quiz(:xena, 'x5', 'custom', 5, 'Geometry');
select t.take(:xena, t.id('x5'), null, 3);
select t.take(:xena, t.id('x5'), null, 3);
select t.take(:xena, t.id('x5'), null, 3);
select t.check('an average of exactly 60% does not trigger Strict Class',
  (select count(*) from public.strict_plans where user_id = :xena) = 0);

select t.make_quiz(:xena, 'x2', 'custom', 2, 'Geometry');
select t.take(:xena, t.id('x2'), null, 1);
select t.take(:xena, t.id('x2'), null, 1);
select t.take(:xena, t.id('x2'), null, 1);
select t.check('an average of 50% (below 60 but not zero) starts Strict Class',
  (select count(*) from public.strict_plans where user_id = :xena and status = 'active') = 1);

-- Strict Class is for students; teachers practising their own quiz never trigger it
select t.take(:carol, t.id('q_teacher'), null, 0);
select t.take(:carol, t.id('q_teacher'), null, 0);
select t.take(:carol, t.id('q_teacher'), null, 0);
select t.check('teachers never get a Strict Class plan',
  (select count(*) from public.strict_plans where user_id = :carol) = 0);
select t.check('a student with good scores has no plan',
  (select count(*) from public.strict_plans where user_id = :alice) = 0);

-- ================================================================ 7. progress reports
select t.check('my_topic_stats counts only the caller''s own answers',
  t.scalar(:alice, 'select coalesce(sum(answered), 0) from public.my_topic_stats()') =
    (select count(*) from public.attempt_answers aa join public.quiz_attempts qa on qa.id = aa.attempt_id
      where qa.user_id = :alice and aa.topic is not null)
  and t.scalar(:alice, 'select count(*) from public.my_topic_stats()') >= 1);
select t.check('class_progress: teacher and institution owner see the roster with assignment results',
  t.scalar(:carol, format('select count(*) from public.class_progress(%L)', t.id('class1'))) = 3
  and t.scalar(:dave, format('select count(*) from public.class_progress(%L)', t.id('class1'))) = 3
  and t.scalar(:carol, format('select attempts from public.class_progress(%L) where student_id = %L', t.id('class1'), 'a0000000-0000-0000-0000-000000000001')) = 3);
select t.expect_error('class_progress refuses students and other teachers', :alice,
  format('select * from public.class_progress(%L)', t.id('class1')), 'NOT_FOUND');
select t.expect_error('class_progress refuses a teacher from another institution', :hank,
  format('select * from public.class_progress(%L)', t.id('class1')), 'NOT_FOUND');
select t.expect_error('class_topic_stats refuses students', :alice,
  format('select * from public.class_topic_stats(%L)', t.id('class1')), 'NOT_FOUND');
select t.check('class_topic_stats shows the teacher which topic to re-teach',
  t.scalar(:carol, format('select count(*) from public.class_topic_stats(%L) where topic = ''Fractions''', t.id('class1'))) = 1);

-- ================================================================ 8. flashcards
insert into public.flashcard_decks (owner_id, title, subject) values (:alice, 'Alice deck', 'Mathematics') returning id as deck_a \gset
select t.run(:alice, format('insert into public.flashcards (deck_id, front, back) values (%L, ''2+2'', ''4'')', :'deck_a'));
select id as card_a from public.flashcards where deck_id = :'deck_a' limit 1 \gset
select t.check('students see their own decks and cards only',
  t.scalar(:alice, 'select count(*) from public.flashcards') = 1
  and t.scalar(:bob, 'select count(*) from public.flashcards') = 0
  and t.scalar(:bob, 'select count(*) from public.flashcard_decks') = 0
  and t.scalar(:carol, 'select count(*) from public.flashcards') = 0);
select t.expect_error('nobody can add cards to someone else''s deck', :bob,
  format('insert into public.flashcards (deck_id, front, back) values (%L, ''x'', ''y'')', :'deck_a'), 'row-level security');
select t.expect_error('nobody can review someone else''s card', :bob,
  format('select public.review_flashcard(%L, true)', :'card_a'), 'NOT_FOUND');
select t.run(:alice, format('select public.review_flashcard(%L, true)', :'card_a'));
select t.check('knowing a card moves it up a Leitner box and pushes its due date out',
  (select box from public.flashcard_progress where user_id = :alice and card_id = :'card_a') = 2
  and (select due_at from public.flashcard_progress where user_id = :alice and card_id = :'card_a') > now());
select t.run(:alice, format('select public.review_flashcard(%L, false)', :'card_a'));
select t.check('missing a card sends it back to box 1',
  (select box from public.flashcard_progress where user_id = :alice and card_id = :'card_a') = 1
  and (select reviews from public.flashcard_progress where user_id = :alice and card_id = :'card_a') = 2);
select t.expect_error('flashcard progress cannot be written directly', :alice,
  format('update public.flashcard_progress set box = 5 where card_id = %L', :'card_a'), 'permission denied');

\echo
\echo 'ALL PHASE 3 DATABASE CHECKS PASSED'
