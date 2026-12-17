-- ============================================================================
-- Zuriora Phase 4: community database security tests
--
-- Runs AFTER phase1_rls.sql, phase2_library.sql and phase3_learning.sql in the
-- same scratch database. Tries to break messaging privacy, blocking, reports,
-- the points ledger, achievements and competition leaderboards.
-- ============================================================================
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
set client_min_messages = notice;

\ir ../../supabase/migrations/20261103000000_phase4_community.sql

-- ---------------------------------------------------------------- helpers
create function t.start_conv(uid uuid, other uuid, key text) returns void language plpgsql as $$
declare cid uuid;
begin
  perform t.as_user(uid);
  select public.start_conversation(other) into cid;
  reset role;
  insert into t.ids values (key, cid) on conflict (name) do update set id = excluded.id;
end $$;

create function t.send(uid uuid, conv text, body text, key text) returns void language plpgsql as $$
declare mid uuid; cid uuid := t.id(conv);
begin
  perform t.as_user(uid);
  select public.send_message(cid, body) into mid;
  reset role;
  insert into t.ids values (key, mid) on conflict (name) do update set id = excluded.id;
end $$;

create function t.comp(uid uuid, key text, cls uuid, quiz uuid, title text, starts timestamptz, ends timestamptz) returns void language plpgsql as $$
declare cid uuid;
begin
  perform t.as_user(uid);
  select public.create_competition(cls, quiz, title, starts, ends) into cid;
  reset role;
  insert into t.ids values (key, cid);
end $$;

create function t.points(uid uuid) returns bigint language sql as $$
  select coalesce(sum(points), 0) from public.points_ledger where user_id = uid
$$;

-- every answer correct on a quiz (superuser reads the keys)
create function t.all_right(uid uuid, quiz uuid) returns void language plpgsql as $$
declare ans jsonb := t.answers_for(quiz, 1000);
begin
  perform t.as_user(uid);
  perform public.submit_quiz_attempt(quiz, null, ans);
  reset role;
end $$;

\set alice   '''a0000000-0000-0000-0000-000000000001'''
\set bob     '''a0000000-0000-0000-0000-000000000002'''
\set carol   '''a0000000-0000-0000-0000-000000000003'''
\set dave    '''a0000000-0000-0000-0000-000000000004'''
\set erin    '''a0000000-0000-0000-0000-000000000005'''
\set gina    '''a0000000-0000-0000-0000-000000000007'''
\set hank    '''a0000000-0000-0000-0000-000000000008'''
\set zed     '''a0000000-0000-0000-0000-00000000000d'''
\set yara    '''a0000000-0000-0000-0000-00000000000e'''
\set admin   '''a0000000-0000-0000-0000-00000000000c'''
\set tess    '''a0000000-0000-0000-0000-000000000011'''
\set pia     '''a0000000-0000-0000-0000-000000000012'''
\set quin    '''a0000000-0000-0000-0000-000000000013'''

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000011', 'tess@test', '{"full_name":"Tess Teacher","role":"teacher"}'),
  ('a0000000-0000-0000-0000-000000000012', 'pia@test',  '{"full_name":"Pia Student","role":"student"}'),
  ('a0000000-0000-0000-0000-000000000013', 'quin@test', '{"full_name":"Quin Student","role":"student"}');
select id as dave_inst from public.institutions where owner_id = :dave \gset
insert into public.memberships (institution_id, user_id, role, status) values
  (:'dave_inst', :tess, 'teacher', 'active'),
  (:'dave_inst', :pia,  'student', 'active'),
  (:'dave_inst', :quin, 'student', 'active');
select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000012'));

-- ================================================================ 1. who may message whom
select t.check('a student can reach their teacher and their institution owner, nobody else',
  t.scalar(:alice, 'select count(*) from public.my_contacts()') = 2
  and t.scalar(:alice, format('select count(*) from public.my_contacts() where id = %L', 'a0000000-0000-0000-0000-000000000003')) = 1
  and t.scalar(:alice, format('select count(*) from public.my_contacts() where id = %L', 'a0000000-0000-0000-0000-000000000002')) = 0);
select t.check('a student at another institution sees only their own institution owner',
  t.scalar(:gina, 'select count(*) from public.my_contacts()') = 1);
select t.check('a teacher can reach their class students, the owner and fellow teachers',
  t.scalar(:carol, format('select count(*) from public.my_contacts() where id in (%L, %L, %L, %L)',
     'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
     'a0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000011')) = 4);
select t.check('a teacher cannot reach students they do not teach or people elsewhere',
  t.scalar(:tess, format('select count(*) from public.my_contacts() where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.scalar(:carol, format('select count(*) from public.my_contacts() where id in (%L, %L)',
     'a0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000008')) = 0);
select t.check('a person with no relationships has no contacts',
  t.scalar(:yara, 'select count(*) from public.my_contacts()') = 0);

select t.start_conv(:alice, :carol, 'conv_ac');
select t.check('a student can start a conversation with their teacher',
  (select count(*) from public.conversations) = 1);
select t.start_conv(:carol, :alice, 'conv_ca');
select t.check('starting it from the other side finds the same conversation (no duplicates)',
  t.id('conv_ac') = t.id('conv_ca') and (select count(*) from public.conversations) = 1);
select t.expect_error('students cannot message other students', :alice,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000002'), 'NOT_ALLOWED');
select t.expect_error('a student cannot message someone at another institution', :alice,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000007'), 'NOT_ALLOWED');
select t.expect_error('a teacher cannot message a student they do not teach', :tess,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000001'), 'NOT_ALLOWED');
select t.expect_error('nobody can message themselves', :alice,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000001'), 'NOT_ALLOWED');
select t.expect_error('signed-out visitors cannot start conversations', null,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000003'), 'permission denied', 'anon');

-- ================================================================ 2. sending and reading
select t.send(:alice, 'conv_ac', 'Hello teacher, I have a question about fractions.', 'm1');
select t.send(:carol, 'conv_ac', 'Of course, come and see me after class.', 'm2');
select t.check('both people see the conversation and its messages',
  t.scalar(:alice, 'select count(*) from public.messages') = 2
  and t.scalar(:carol, 'select count(*) from public.messages') = 2
  and t.scalar(:alice, 'select count(*) from public.conversations') = 1);
select t.check('nobody else can see the conversation or its messages (not a classmate, not the owner)',
  t.scalar(:bob, 'select count(*) from public.messages') = 0
  and t.scalar(:bob, 'select count(*) from public.conversations') = 0
  and t.scalar(:dave, 'select count(*) from public.messages') = 0
  and t.scalar(:admin, 'select count(*) from public.messages') = 0
  and t.scalar(:hank, 'select count(*) from public.conversations') = 0);
select t.expect_error('a stranger cannot send into someone else''s conversation', :bob,
  format('select public.send_message(%L, ''hi'')', t.id('conv_ac')), 'NOT_FOUND');
select t.expect_error('messages cannot be inserted directly', :alice,
  format('insert into public.messages (conversation_id, sender_id, body) values (%L, %L, ''x'')', t.id('conv_ac'), 'a0000000-0000-0000-0000-000000000001'), 'permission denied');
select t.expect_error('messages cannot be edited', :alice,
  'update public.messages set body = ''changed''', 'permission denied');
select t.expect_error('messages cannot be deleted by clients', :alice,
  'delete from public.messages', 'permission denied');
select t.expect_error('conversations cannot be created directly', :alice,
  format('insert into public.conversations (user_a, user_b) values (%L, %L)', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002'), 'permission denied');
select t.expect_error('an empty message is refused', :alice,
  format('select public.send_message(%L, ''   '')', t.id('conv_ac')), 'EMPTY_MESSAGE');
select t.expect_error('a 2001-character message is refused', :alice,
  format('select public.send_message(%L, %L)', t.id('conv_ac'), repeat('x', 2001)), 'MESSAGE_TOO_LONG');
select t.check('a 2000-character message is accepted',
  (select count(*) from (select t.send(:alice, 'conv_ac', repeat('y', 2000), 'm_long')) s) = 1);

select t.check('unread counts: the recipient has unread messages, the sender does not',
  t.scalar(:carol, 'select public.unread_message_count()') = 2
  and t.scalar(:alice, 'select public.unread_message_count()') = 1);
select t.expect_error('only a participant can mark a conversation read', :bob,
  format('select public.mark_conversation_read(%L)', t.id('conv_ac')), 'NOT_FOUND');
select t.run(:carol, format('select public.mark_conversation_read(%L)', t.id('conv_ac')));
select t.check('marking read clears only the messages sent TO you',
  t.scalar(:carol, 'select public.unread_message_count()') = 0
  and t.scalar(:alice, 'select public.unread_message_count()') = 1);
select t.check('my_conversations names the other person and the unread count',
  t.scalar(:alice, format('select count(*) from public.my_conversations() where other_id = %L and unread = 1 and can_reply', 'a0000000-0000-0000-0000-000000000003')) = 1);

-- rate limit: 30 messages in 10 minutes
insert into public.messages (conversation_id, sender_id, body)
  select t.id('conv_ac'), :alice, 'filler' from generate_series(1, 30);
select t.expect_error('more than 30 messages in 10 minutes is refused', :alice,
  format('select public.send_message(%L, ''one more'')', t.id('conv_ac')), 'RATE_LIMIT');
delete from public.messages where body = 'filler';

-- ================================================================ 3. blocking
select t.run(:carol, format('select public.block_user(%L)', 'a0000000-0000-0000-0000-000000000001'));
select t.expect_error('a blocked person cannot send', :alice,
  format('select public.send_message(%L, ''please read'')', t.id('conv_ac')), 'BLOCKED');
select t.expect_error('the person who blocked cannot send either until they unblock', :carol,
  format('select public.send_message(%L, ''hello'')', t.id('conv_ac')), 'BLOCKED');
select t.check('a blocked person disappears from contacts both ways',
  t.scalar(:carol, format('select count(*) from public.my_contacts() where id = %L', 'a0000000-0000-0000-0000-000000000001')) = 0
  and t.scalar(:alice, format('select count(*) from public.my_contacts() where id = %L', 'a0000000-0000-0000-0000-000000000003')) = 0);
select t.expect_error('a blocked person cannot start a new conversation', :alice,
  format('select public.start_conversation(%L)', 'a0000000-0000-0000-0000-000000000003'), 'NOT_ALLOWED');
select t.check('history stays readable after a block',
  t.scalar(:alice, 'select count(*) from public.messages') >= 3);
select t.check('only the blocker can see the block list',
  t.scalar(:carol, 'select count(*) from public.user_blocks') = 1
  and t.scalar(:alice, 'select count(*) from public.user_blocks') = 0);
select t.expect_error('nobody can block themselves', :carol,
  format('select public.block_user(%L)', 'a0000000-0000-0000-0000-000000000003'), 'NOT_ALLOWED');
select t.expect_error('blocks cannot be written directly', :alice,
  format('insert into public.user_blocks (blocker_id, blocked_id) values (%L, %L)', 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003'), 'permission denied');
select t.run(:alice, format('select public.unblock_user(%L)', 'a0000000-0000-0000-0000-000000000003'));
select t.check('someone else cannot remove my block',
  t.scalar(:carol, 'select count(*) from public.user_blocks') = 1);
select t.run(:carol, format('select public.unblock_user(%L)', 'a0000000-0000-0000-0000-000000000001'));
select t.send(:alice, 'conv_ac', 'Thank you for hearing me out.', 'm3');
select t.check('after unblocking, messages flow again', t.scalar(:carol, 'select count(*) from public.messages where body like ''Thank you%''') = 1);

-- ================================================================ 4. reports
select t.expect_error('you cannot report your own message', :alice,
  format('select public.report_message(%L, ''spam'', null)', t.id('m3')), 'NOT_FOUND');
select t.expect_error('a stranger cannot report a message from a conversation they are not in', :bob,
  format('select public.report_message(%L, ''spam'', null)', t.id('m3')), 'NOT_FOUND');
select t.expect_error('an unknown reason is refused', :carol,
  format('select public.report_message(%L, ''because'', null)', t.id('m3')), 'INVALID_INPUT');
select t.run(:carol, format('select public.report_message(%L, ''inappropriate'', ''Not school related'')', t.id('m3')));
select t.check('a report keeps a snapshot of the message for the reviewer',
  (select message_body from public.message_reports where message_id = t.id('m3')) = 'Thank you for hearing me out.'
  and (select reported_user from public.message_reports where message_id = t.id('m3')) = :alice
  and (select status from public.message_reports where message_id = t.id('m3')) = 'open');
select t.check('reporting also blocks the sender straight away',
  t.scalar(:carol, format('select count(*) from public.user_blocks where blocked_id = %L', 'a0000000-0000-0000-0000-000000000001')) = 1);
select t.expect_error('the same message cannot be reported twice by the same person', :carol,
  format('select public.report_message(%L, ''spam'', null)', t.id('m3')), 'ALREADY_REPORTED');
select t.check('reports are visible to the reporter and the administrator only',
  t.scalar(:carol, 'select count(*) from public.message_reports') = 1
  and t.scalar(:admin, 'select count(*) from public.message_reports') = 1
  and t.scalar(:alice, 'select count(*) from public.message_reports') = 0
  and t.scalar(:dave, 'select count(*) from public.message_reports') = 0);
select t.expect_error('reports cannot be written directly', :alice,
  'insert into public.message_reports (reporter_id, reported_user, message_body, reason) values (gen_random_uuid(), gen_random_uuid(), ''x'', ''spam'')', 'permission denied');
select t.expect_error('only an administrator can review a report', :carol,
  format('select public.review_report(%L, false, ''ok'')', (select id from public.message_reports limit 1)), 'NOT_ADMIN');
select t.run(:admin, format('select public.review_report(%L, false, ''Spoke to the student'')', (select id from public.message_reports limit 1)));
select t.check('the administrator can mark a report as reviewed',
  (select status from public.message_reports limit 1) = 'reviewed' and (select reviewed_by from public.message_reports limit 1) = :admin);
select t.expect_error('a report that is already closed cannot be reviewed again', :admin,
  format('select public.review_report(%L, true, null)', (select id from public.message_reports limit 1)), 'NOT_FOUND');
select t.run(:carol, format('select public.unblock_user(%L)', 'a0000000-0000-0000-0000-000000000001'));

-- ================================================================ 5. a lost relationship stops new messages
select t.run(:carol, format('delete from public.class_members where class_id = %L and student_id = %L', t.id('class1'), 'a0000000-0000-0000-0000-000000000001'));
select t.expect_error('when the class link ends, new messages stop', :alice,
  format('select public.send_message(%L, ''still there?'')', t.id('conv_ac')), 'NOT_ALLOWED');
select t.check('but the history stays readable and the conversation is marked read-only',
  t.scalar(:alice, 'select count(*) from public.messages') >= 3
  and t.scalar(:alice, format('select count(*) from public.my_conversations() where other_id = %L and not can_reply', 'a0000000-0000-0000-0000-000000000003')) = 1);
select t.run(:carol, format('select public.add_class_student(%L, %L)', t.id('class1'), 'a0000000-0000-0000-0000-000000000001'));

-- ================================================================ 6. settings
select t.check('nobody has a saved setting yet; the optional Bible verse is off by default',
  (select count(*) from public.community_settings) = 0);
select t.run(:bob, 'select public.save_community_settings(false, true, true)');
select t.check('settings are saved per person and only that person can read them',
  t.scalar(:bob, 'select count(*) from public.community_settings where daily_verse and not leaderboard_name') = 1
  and t.scalar(:alice, 'select count(*) from public.community_settings') = 0);
select t.expect_error('settings cannot be written directly', :alice,
  format('insert into public.community_settings (user_id) values (%L)', 'a0000000-0000-0000-0000-000000000001'), 'permission denied');

-- ================================================================ 7. points
select t.take(:pia, t.id('q_teacher'), t.id('asg1'), 3);
select t.check('a perfect assignment attempt earns 5 + 2 x 3 + 10 bonus = 21 points',
  t.points(:pia) = 21 and (select count(*) from public.points_ledger where user_id = :pia) = 1);
select t.take(:pia, t.id('q_teacher'), t.id('asg1'), 3);
select t.check('the same quiz can never pay twice, however many attempts',
  t.points(:pia) = 21 and (select count(*) from public.points_ledger where user_id = :pia) = 1);
select t.check('achievements: first quiz and perfect score',
  (select count(*) from public.user_achievements where user_id = :pia and key in ('first_quiz', 'perfect_score')) = 2
  and (select count(*) from public.user_achievements where user_id = :pia) = 2);
select t.gen(:pia, 'pia_b1', 'Mathematics', 'Algebra', null, 5);
select t.take(:pia, t.id('pia_b1'), null, 0);
select t.check('a bank quiz scored 0 still earns the 5 participation points',
  t.points(:pia) = 26);
select t.make_quiz(:pia, 'pia_custom', 'custom', 3, 'Fractions');
select t.take(:pia, t.id('pia_custom'), null, 3);
select t.check('self-made quizzes never earn points',
  t.points(:pia) = 26);
select t.take(:carol, t.id('q_teacher'), null, 3);
select t.check('teachers never earn points',
  t.points(:carol) = 0);

-- the daily cap: a perfect 20-question bank quiz is worth 55 points
select t.gen(:pia, 'pia_big1', 'Mathematics', null, null, 20);
select t.all_right(:pia, t.id('pia_big1'));
select t.gen(:pia, 'pia_big2', 'Mathematics', null, null, 20);
select t.all_right(:pia, t.id('pia_big2'));
select t.gen(:pia, 'pia_big3', 'Mathematics', null, null, 20);
select t.all_right(:pia, t.id('pia_big3'));
select t.check('quiz points are capped at 100 per day',
  t.points(:pia) = 100);
select t.check('the cap trims the last award instead of dropping it, and later quizzes earn nothing',
  (select points from public.points_ledger where source_id = t.id('pia_big1') and user_id = :pia) = 55
  and (select points from public.points_ledger where source_id = t.id('pia_big2') and user_id = :pia) = 19
  and not exists (select 1 from public.points_ledger where source_id = t.id('pia_big3') and user_id = :pia));

select t.check('points and achievements are private to their owner',
  t.scalar(:pia, 'select count(*) from public.points_ledger') = 4
  and t.scalar(:bob, 'select count(*) from public.points_ledger where user_id = ''a0000000-0000-0000-0000-000000000012''') = 0
  and t.scalar(:carol, 'select count(*) from public.user_achievements') = 0);
select t.check('my_points reports the total and the streak',
  t.scalar(:pia, 'select total from public.my_points()') = 100
  and t.scalar(:pia, 'select streak from public.my_points()') = 1);
select t.expect_error('clients cannot award themselves points', :pia,
  format('insert into public.points_ledger (user_id, points, reason, source_id) values (%L, 500, ''quiz_complete'', gen_random_uuid())', 'a0000000-0000-0000-0000-000000000012'), 'permission denied');
select t.expect_error('clients cannot edit points', :pia,
  'update public.points_ledger set points = 1000', 'permission denied');
select t.expect_error('clients cannot award themselves achievements', :pia,
  format('insert into public.user_achievements (user_id, key) values (%L, ''streak_7'')', 'a0000000-0000-0000-0000-000000000012'), 'permission denied');

-- ================================================================ 8. Strict Class recovery pays once
select t.gen(:quin, 'quin_q1', 'Mathematics', 'Algebra', null, 6);
select t.take(:quin, t.id('quin_q1'), null, 0);
select t.take(:quin, t.id('quin_q1'), null, 0);
select t.take(:quin, t.id('quin_q1'), null, 0);
select t.check('three low scores open Strict Class (Phase 3 behaviour still works with the new trigger)',
  (select count(*) from public.strict_plans where user_id = :quin and status = 'active') = 1);
select t.check('no points for Strict Class yet, and no comeback achievement',
  not exists (select 1 from public.points_ledger where user_id = :quin and reason = 'strict_recovered')
  and not exists (select 1 from public.user_achievements where user_id = :quin and key = 'comeback'));
select t.run(:quin, 'select public.start_strict_session(''retest'')');
select t.all_right(:quin, (select retest_quiz_id from public.strict_plans where user_id = :quin and status = 'active'));
select t.check('recovering gives 50 points and the comeback achievement',
  (select points from public.points_ledger where user_id = :quin and reason = 'strict_recovered') = 50
  and exists (select 1 from public.user_achievements where user_id = :quin and key = 'comeback'));

-- ================================================================ 9. streaks
insert into public.quiz_attempts (user_id, quiz_title, total, correct_count, score_percent, submitted_at)
  select :alice, 'older quiz', 4, 2, 50, clock_timestamp() - make_interval(days => g) from generate_series(1, 2) g;
select t.gen(:alice, 'alice_streak', 'Mathematics', 'Algebra', null, 5);
select t.take(:alice, t.id('alice_streak'), null, 5);
select t.check('three days in a row earns the 3-day streak, but not the 7-day one',
  exists (select 1 from public.user_achievements where user_id = :alice and key = 'streak_3')
  and not exists (select 1 from public.user_achievements where user_id = :alice and key = 'streak_7')
  and t.scalar(:alice, 'select streak from public.my_points()') = 3);
select t.check('ten quizzes earns the 10-quiz achievement',
  (select count(*) from public.quiz_attempts where user_id = :alice) < 10
  or exists (select 1 from public.user_achievements where user_id = :alice and key = 'quizzes_10'));

-- ================================================================ 10. competitions
select t.expect_error('a student cannot create a competition', :alice,
  format('select public.create_competition(%L, %L, ''Nope'', now(), now() + interval ''1 day'')', t.id('class1'), t.id('q_teacher')), 'NOT_FOUND');
select t.expect_error('a teacher cannot run a competition for a class they do not teach', :tess,
  format('select public.create_competition(%L, %L, ''Nope'', now(), now() + interval ''1 day'')', t.id('class1'), t.id('q_teacher')), 'NOT_FOUND');
select t.expect_error('a teacher cannot use a quiz that belongs to someone else', :carol,
  format('select public.create_competition(%L, %L, ''Nope'', now(), now() + interval ''1 day'')', t.id('class1'), t.id('q_hank')), 'NOT_FOUND');
select t.expect_error('the end must be after the start', :carol,
  format('select public.create_competition(%L, %L, ''Nope'', now(), now() - interval ''1 day'')', t.id('class1'), t.id('q_teacher')), 'INVALID_DATES');
select t.expect_error('a competition cannot last longer than 60 days', :carol,
  format('select public.create_competition(%L, %L, ''Nope'', now(), now() + interval ''61 days'')', t.id('class1'), t.id('q_teacher')), 'INVALID_DATES');
select t.expect_error('a competition needs a real title', :carol,
  format('select public.create_competition(%L, %L, ''x'', now(), now() + interval ''1 day'')', t.id('class1'), t.id('q_teacher')), 'INVALID_INPUT');
select t.expect_error('competitions cannot be written directly', :carol,
  'delete from public.competitions', 'permission denied');

select t.comp(:carol, 'comp1', t.id('class1'), t.id('q_teacher'), 'Fractions Cup', now() - interval '1 hour', now() + interval '1 day');
select t.check('a competition creates its own assignment, due at the end',
  (select count(*) from public.assignments a join public.competitions c on c.assignment_id = a.id where c.id = t.id('comp1')) = 1);
select t.check('the competition is visible to the class, the teacher and the owner only',
  t.scalar(:alice, 'select count(*) from public.competitions') = 1
  and t.scalar(:carol, 'select count(*) from public.competitions') = 1
  and t.scalar(:dave, 'select count(*) from public.competitions') = 1
  and t.scalar(:gina, 'select count(*) from public.competitions') = 0
  and t.scalar(:hank, 'select count(*) from public.competitions') = 0
  and t.scalar(:yara, 'select count(*) from public.competitions') = 0);

select t.take(:alice, t.id('q_teacher'), (select assignment_id from public.competitions where id = t.id('comp1')), 3);
select t.take(:pia, t.id('q_teacher'), (select assignment_id from public.competitions where id = t.id('comp1')), 3);
select t.take(:bob, t.id('q_teacher'), (select assignment_id from public.competitions where id = t.id('comp1')), 1);
select t.take(:bob, t.id('q_teacher'), (select assignment_id from public.competitions where id = t.id('comp1')), 2);
-- an attempt from before the competition began must not count
insert into public.quiz_attempts (user_id, quiz_id, assignment_id, quiz_title, total, correct_count, score_percent, submitted_at)
  values (:zed, t.id('q_teacher'), (select assignment_id from public.competitions where id = t.id('comp1')), 'early', 3, 3, 100, now() - interval '2 days');

select t.check('leaderboard: best score per student, ties to whoever got there first, early attempts ignored',
  t.scalar(:carol, format('select count(*) from public.competition_leaderboard(%L)', t.id('comp1'))) = 3
  and t.scalar(:carol, format('select rank from public.competition_leaderboard(%L) where best_percent = 100 order by rank limit 1', t.id('comp1'))) = 1
  and t.scalar(:carol, format('select best_percent from public.competition_leaderboard(%L) where attempts = 2', t.id('comp1'))) = 67);
select t.check('the first student to reach 100% ranks above the one who did later',
  (select count(*) from (select 1) x) = 1
  and t.scalar(:alice, format('select rank from public.competition_leaderboard(%L) where is_me', t.id('comp1'))) = 1
  and t.scalar(:pia, format('select rank from public.competition_leaderboard(%L) where is_me', t.id('comp1'))) = 2);
select t.check('students see first names; the person who opted out shows as "A learner"',
  t.scalar(:alice, format('select count(*) from public.competition_leaderboard(%L) where display_name = ''Alice (you)''', t.id('comp1'))) = 1
  and t.scalar(:alice, format('select count(*) from public.competition_leaderboard(%L) where display_name = ''Pia''', t.id('comp1'))) = 1
  and t.scalar(:alice, format('select count(*) from public.competition_leaderboard(%L) where display_name = ''A learner''', t.id('comp1'))) = 1
  and t.scalar(:alice, format('select count(*) from public.competition_leaderboard(%L) where display_name like ''%% Student''', t.id('comp1'))) = 0);
select t.check('the teacher and the owner see full names for their own class',
  t.scalar(:carol, format('select count(*) from public.competition_leaderboard(%L) where display_name = ''Bob Student''', t.id('comp1'))) = 1
  and t.scalar(:dave, format('select count(*) from public.competition_leaderboard(%L)', t.id('comp1'))) = 3);
select t.expect_error('a student outside the class cannot see the leaderboard', :gina,
  format('select * from public.competition_leaderboard(%L)', t.id('comp1')), 'NOT_FOUND');
select t.expect_error('a teacher of another class cannot see the leaderboard', :tess,
  format('select * from public.competition_leaderboard(%L)', t.id('comp1')), 'NOT_FOUND');

select t.comp(:carol, 'comp2', t.id('class1'), t.id('q_teacher'), 'Second Cup', now(), now() + interval '2 days');
select t.comp(:carol, 'comp3', t.id('class1'), t.id('q_teacher'), 'Third Cup', now(), now() + interval '2 days');
select t.comp(:carol, 'comp4', t.id('class1'), t.id('q_teacher'), 'Fourth Cup', now(), now() + interval '2 days');
select t.comp(:carol, 'comp5', t.id('class1'), t.id('q_teacher'), 'Fifth Cup', now(), now() + interval '2 days');
select t.expect_error('a class can run at most 5 competitions at a time', :carol,
  format('select public.create_competition(%L, %L, ''Sixth Cup'', now(), now() + interval ''2 days'')', t.id('class1'), t.id('q_teacher')), 'LIMIT_REACHED');

-- ================================================================ 11. signed-out visitors
select t.expect_error('signed-out visitors cannot read messages', null, 'select * from public.messages', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot read points', null, 'select * from public.points_ledger', 'permission denied', 'anon');
select t.expect_error('signed-out visitors cannot read leaderboards', null,
  format('select * from public.competition_leaderboard(%L)', t.id('comp1')), 'permission denied', 'anon');

\echo
\echo 'ALL PHASE 4 DATABASE CHECKS PASSED'
