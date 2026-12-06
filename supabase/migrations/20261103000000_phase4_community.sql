-- ============================================================================
-- Zuriora Phase 4: messaging, competitions, points, achievements, settings
--
-- Run AFTER the Phase 1, 2 and 3 migrations.
--
-- Security model
--   * Messaging is NOT open. Two people can talk only when a real relationship
--     exists: a teacher and a student of one of the teacher's classes, an
--     institution owner and one of its active members, or two active teachers
--     of the same institution. Students cannot message each other.
--   * Either person can block the other; a block stops new messages in both
--     directions. Messages can be reported, and a snapshot is kept for review.
--   * Messages, conversations, points and achievements cannot be written by
--     clients at all. Only the functions below write them.
--   * Points come from a ledger with a unique key, so the same quiz can never
--     pay twice, and quiz points are capped per day. Self-made quizzes and
--     AI quizzes never earn points (the creator knows the answers).
--   * Competition scores are computed from graded attempts, never submitted.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Settings (what a person chooses to share or see)
-- ----------------------------------------------------------------------------
create table public.community_settings (
  user_id            uuid primary key references public.profiles (id) on delete cascade,
  leaderboard_name   boolean not null default true,   -- show my first name on leaderboards
  encouragement      boolean not null default true,   -- daily encouragement message
  daily_verse        boolean not null default false,  -- OPTIONAL Bible verse, off unless chosen
  updated_at         timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Messaging
-- ----------------------------------------------------------------------------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index conversations_b_idx on public.conversations (user_b);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 2000),
  created_at      timestamptz not null default clock_timestamp(),
  read_at         timestamptz
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create type public.report_status as enum ('open', 'reviewed', 'dismissed');

create table public.message_reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid not null references public.profiles (id) on delete cascade,
  reported_user   uuid not null references public.profiles (id) on delete cascade,
  message_id      uuid,                              -- kept even if the message is deleted later
  message_body    text not null,                     -- snapshot, for the reviewer
  reason          text not null check (reason in ('harassment', 'inappropriate', 'spam', 'unsafe', 'other')),
  details         text check (details is null or char_length(details) <= 500),
  status          public.report_status not null default 'open',
  reviewer_note   text check (reviewer_note is null or char_length(reviewer_note) <= 500),
  reviewed_by     uuid references public.profiles (id) on delete set null,
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  unique (reporter_id, message_id)
);
create index message_reports_status_idx on public.message_reports (status, created_at);

-- ----------------------------------------------------------------------------
-- Points and achievements
-- ----------------------------------------------------------------------------
create table public.points_ledger (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  points     integer not null check (points between 1 and 1000),
  reason     text not null check (reason in ('quiz_complete', 'strict_recovered')),
  source_id  uuid not null,                 -- the quiz or plan that earned it
  created_at timestamptz not null default now(),
  unique (user_id, reason, source_id)       -- the same thing can never pay twice
);
create index points_ledger_user_idx on public.points_ledger (user_id, created_at desc);

create table public.user_achievements (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  key       text not null check (key in ('first_quiz', 'quizzes_10', 'perfect_score', 'streak_3', 'streak_7', 'comeback')),
  earned_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- ----------------------------------------------------------------------------
-- Competitions (a class competition is an assignment plus a leaderboard)
-- ----------------------------------------------------------------------------
create table public.competitions (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references public.classes (id) on delete cascade,
  assignment_id uuid not null unique references public.assignments (id) on delete cascade,
  quiz_id       uuid not null references public.quizzes (id) on delete cascade,
  title         text not null check (char_length(title) between 2 and 100),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  created_by    uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '60 days')
);
create index competitions_class_idx on public.competitions (class_id, starts_at desc);

-- ----------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies cannot recurse)
-- ----------------------------------------------------------------------------
create or replace function public._is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_blocks
     where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- Is there a real relationship that allows these two people to talk?
create or replace function public._has_relationship(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a <> b and (
    -- teacher and a student in one of the teacher's classes
    exists (select 1 from public.class_members cm join public.classes c on c.id = cm.class_id
             where (c.teacher_id = a and cm.student_id = b) or (c.teacher_id = b and cm.student_id = a))
    -- institution owner and an active member
    or exists (select 1 from public.institutions i join public.memberships m on m.institution_id = i.id
                where m.status = 'active'
                  and ((i.owner_id = a and m.user_id = b) or (i.owner_id = b and m.user_id = a)))
    -- two active teachers of one institution
    or exists (select 1 from public.memberships m1 join public.memberships m2 on m2.institution_id = m1.institution_id
                where m1.user_id = a and m2.user_id = b
                  and m1.role = 'teacher' and m2.role = 'teacher' and m1.status = 'active' and m2.status = 'active')
  );
$$;

create or replace function public.is_conversation_member(p_conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations where id = p_conv and auth.uid() in (user_a, user_b));
$$;

-- May this person see the competition? Class members, the teacher, the institution owner.
create or replace function public.can_see_competition(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_class_teacher(p_class) or public.is_class_member(p_class) or public.is_class_institution_owner(p_class);
$$;

-- ----------------------------------------------------------------------------
-- Messaging functions
-- ----------------------------------------------------------------------------

-- People the caller may start a conversation with right now.
create or replace function public.my_contacts()
returns table (id uuid, full_name text, role public.user_role, context text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid)
  select p.id, p.full_name, p.role,
         case
           when exists (select 1 from public.class_members cm join public.classes c on c.id = cm.class_id
                         where c.teacher_id = (select uid from me) and cm.student_id = p.id) then 'Your student'
           when exists (select 1 from public.class_members cm join public.classes c on c.id = cm.class_id
                         where c.teacher_id = p.id and cm.student_id = (select uid from me)) then 'Your teacher'
           when exists (select 1 from public.institutions i where i.owner_id = (select uid from me)) and p.role in ('student', 'teacher') then 'Member of your institution'
           when p.role = 'institution' then 'Your institution'
           else 'Teacher at your institution'
         end
    from public.profiles p
   where (select uid from me) is not null
     and p.id <> (select uid from me)
     and public._has_relationship((select uid from me), p.id)
     and not public._is_blocked((select uid from me), p.id)
   order by p.full_name
   limit 300;
$$;

create or replace function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  lo uuid;
  hi uuid;
  conv uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_other is null or p_other = uid then raise exception 'NOT_ALLOWED'; end if;
  if not public._has_relationship(uid, p_other) or public._is_blocked(uid, p_other) then
    raise exception 'NOT_ALLOWED';
  end if;
  lo := least(uid, p_other);
  hi := greatest(uid, p_other);
  insert into public.conversations (user_a, user_b) values (lo, hi)
    on conflict (user_a, user_b) do nothing;
  select id into conv from public.conversations where user_a = lo and user_b = hi;
  return conv;
end;
$$;

create or replace function public.send_message(p_conversation uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  conv public.conversations%rowtype;
  other uuid;
  body text := trim(coalesce(p_body, ''));
  msg uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into conv from public.conversations where id = p_conversation and uid in (user_a, user_b);
  if not found then raise exception 'NOT_FOUND'; end if;
  other := case when conv.user_a = uid then conv.user_b else conv.user_a end;
  if char_length(body) < 1 then raise exception 'EMPTY_MESSAGE'; end if;
  if char_length(body) > 2000 then raise exception 'MESSAGE_TOO_LONG'; end if;
  if public._is_blocked(uid, other) then raise exception 'BLOCKED'; end if;
  if not public._has_relationship(uid, other) then raise exception 'NOT_ALLOWED'; end if;
  if (select count(*) from public.messages where sender_id = uid and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.messages (conversation_id, sender_id, body) values (conv.id, uid, body) returning id into msg;
  update public.conversations set last_message_at = clock_timestamp() where id = conv.id;
  return msg;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_conversation_member(p_conversation) then raise exception 'NOT_FOUND'; end if;
  update public.messages set read_at = clock_timestamp()
   where conversation_id = p_conversation and sender_id <> auth.uid() and read_at is null;
end;
$$;

create or replace function public.unread_message_count() returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from public.messages m
    join public.conversations c on c.id = m.conversation_id
   where auth.uid() in (c.user_a, c.user_b) and m.sender_id <> auth.uid() and m.read_at is null;
$$;

-- Conversations with the other person's name and the last message time.
create or replace function public.my_conversations()
returns table (id uuid, other_id uuid, other_name text, other_role public.user_role, last_message_at timestamptz,
               unread bigint, blocked boolean, can_reply boolean)
language sql stable security definer set search_path = public as $$
  select c.id,
         o.id, o.full_name, o.role, c.last_message_at,
         (select count(*) from public.messages m where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.read_at is null),
         public._is_blocked(auth.uid(), o.id),
         public._has_relationship(auth.uid(), o.id) and not public._is_blocked(auth.uid(), o.id)
    from public.conversations c
    join public.profiles o on o.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
   where auth.uid() in (c.user_a, c.user_b)
   order by coalesce(c.last_message_at, c.created_at) desc
   limit 100;
$$;

create or replace function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_user is null or p_user = auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'NOT_FOUND'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), p_user) on conflict do nothing;
end;
$$;

create or replace function public.unblock_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  delete from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user;
end;
$$;

-- Report a message someone ELSE sent you. A snapshot is kept for the reviewer.
create or replace function public.report_message(p_message uuid, p_reason text, p_details text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.messages%rowtype;
  rid uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_reason is null or p_reason not in ('harassment', 'inappropriate', 'spam', 'unsafe', 'other') then
    raise exception 'INVALID_INPUT';
  end if;
  if p_details is not null and char_length(p_details) > 500 then raise exception 'INVALID_INPUT'; end if;
  select * into m from public.messages where id = p_message;
  if not found or not public.is_conversation_member(m.conversation_id) or m.sender_id = uid then
    raise exception 'NOT_FOUND';
  end if;
  insert into public.message_reports (reporter_id, reported_user, message_id, message_body, reason, details)
  values (uid, m.sender_id, m.id, m.body, p_reason, nullif(trim(p_details), ''))
  on conflict (reporter_id, message_id) do nothing
  returning id into rid;
  if rid is null then raise exception 'ALREADY_REPORTED'; end if;
  -- reporting also blocks, so the person is protected straight away
  insert into public.user_blocks (blocker_id, blocked_id) values (uid, m.sender_id) on conflict do nothing;
  return rid;
end;
$$;

create or replace function public.review_report(p_report uuid, p_dismiss boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_note is not null and char_length(p_note) > 500 then raise exception 'INVALID_INPUT'; end if;
  update public.message_reports
     set status = case when p_dismiss then 'dismissed' else 'reviewed' end::public.report_status,
         reviewer_note = nullif(trim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = clock_timestamp()
   where id = p_report and status = 'open';
  if not found then raise exception 'NOT_FOUND'; end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- Settings
-- ----------------------------------------------------------------------------
create or replace function public.save_community_settings(p_leaderboard boolean, p_encouragement boolean, p_verse boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  insert into public.community_settings (user_id, leaderboard_name, encouragement, daily_verse)
  values (auth.uid(), coalesce(p_leaderboard, true), coalesce(p_encouragement, true), coalesce(p_verse, false))
  on conflict (user_id) do update
     set leaderboard_name = excluded.leaderboard_name, encouragement = excluded.encouragement,
         daily_verse = excluded.daily_verse, updated_at = now();
end;
$$;

-- ----------------------------------------------------------------------------
-- Points and achievements
-- ----------------------------------------------------------------------------

-- Consecutive days (UTC) with at least one quiz, ending today or yesterday.
create or replace function public._streak_for(p_user uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare
  d date := (now() at time zone 'utc')::date;
  n int := 0;
begin
  if not exists (select 1 from public.quiz_attempts where user_id = p_user and (submitted_at at time zone 'utc')::date = d) then
    d := d - 1;   -- a streak is not lost until a whole day has passed
  end if;
  while exists (select 1 from public.quiz_attempts where user_id = p_user and (submitted_at at time zone 'utc')::date = d) loop
    n := n + 1;
    d := d - 1;
    exit when n >= 365;
  end loop;
  return n;
end;
$$;

create or replace function public._grant_achievement(p_user uuid, p_key text) returns void
language sql security definer set search_path = public as $$
  insert into public.user_achievements (user_id, key) values (p_user, p_key) on conflict do nothing;
$$;

create or replace function public._check_achievements(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  attempts int;
  streak int;
begin
  -- points and achievements are for students; teachers trying their own quizzes earn nothing
  if (select role from public.profiles where id = p_user) is distinct from 'student' then return; end if;
  select count(*) into attempts from public.quiz_attempts where user_id = p_user;
  if attempts >= 1 then perform public._grant_achievement(p_user, 'first_quiz'); end if;
  if attempts >= 10 then perform public._grant_achievement(p_user, 'quizzes_10'); end if;
  if exists (select 1 from public.quiz_attempts where user_id = p_user and score_percent = 100 and total >= 3) then
    perform public._grant_achievement(p_user, 'perfect_score');
  end if;
  streak := public._streak_for(p_user);
  if streak >= 3 then perform public._grant_achievement(p_user, 'streak_3'); end if;
  if streak >= 7 then perform public._grant_achievement(p_user, 'streak_7'); end if;
  if exists (select 1 from public.strict_plans where user_id = p_user and status = 'recovered') then
    perform public._grant_achievement(p_user, 'comeback');
  end if;
end;
$$;

-- Fires after submit_quiz_attempt() writes the final score.
--   5 points + 2 per correct answer + 10 bonus at 90% or more.
--   Only bank, teacher and Strict Class quizzes, only for students, once per quiz,
--   and at most 100 quiz points per day.
create or replace function public._on_attempt_graded() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today int;
  amount int;
begin
  if new.quiz_id is not null
     and new.source in ('bank', 'teacher', 'strict')
     and (select role from public.profiles where id = new.user_id) = 'student' then
    amount := 5 + 2 * new.correct_count + case when new.score_percent >= 90 then 10 else 0 end;
    select coalesce(sum(points), 0) into today from public.points_ledger
     where user_id = new.user_id and reason = 'quiz_complete' and created_at > now() - interval '1 day';
    amount := least(amount, 100 - today);
    if amount >= 1 then
      insert into public.points_ledger (user_id, points, reason, source_id)
      values (new.user_id, amount, 'quiz_complete', new.quiz_id)
      on conflict do nothing;
    end if;
  end if;
  perform public._check_achievements(new.user_id);
  return null;
end;
$$;

create trigger quiz_attempts_graded
  after update of score_percent on public.quiz_attempts
  for each row execute function public._on_attempt_graded();

create or replace function public._on_strict_recovered() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'recovered' and old.status <> 'recovered' then
    insert into public.points_ledger (user_id, points, reason, source_id)
    values (new.user_id, 50, 'strict_recovered', new.id) on conflict do nothing;
    perform public._grant_achievement(new.user_id, 'comeback');
  end if;
  return null;
end;
$$;

create trigger strict_plans_recovered
  after update of status on public.strict_plans
  for each row execute function public._on_strict_recovered();

-- Totals for the signed-in person.
create or replace function public.my_points()
returns table (total bigint, today bigint, streak int)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0),
         coalesce(sum(points) filter (where created_at > now() - interval '1 day'), 0),
         public._streak_for(auth.uid())
    from public.points_ledger where user_id = auth.uid() and auth.uid() is not null;
$$;

-- ----------------------------------------------------------------------------
-- Competitions
-- ----------------------------------------------------------------------------
create or replace function public.create_competition(
  p_class uuid, p_quiz uuid, p_title text, p_starts timestamptz, p_ends timestamptz
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  asg uuid;
  comp uuid;
  title text := trim(coalesce(p_title, ''));
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.classes where id = p_class and teacher_id = uid) then raise exception 'NOT_FOUND'; end if;
  if not exists (select 1 from public.quizzes where id = p_quiz and owner_id = uid and source = 'teacher') then raise exception 'NOT_FOUND'; end if;
  if char_length(title) < 2 or char_length(title) > 100 then raise exception 'INVALID_INPUT'; end if;
  if p_starts is null or p_ends is null or p_ends <= p_starts or p_ends > p_starts + interval '60 days' then
    raise exception 'INVALID_DATES';
  end if;
  if (select count(*) from public.competitions where class_id = p_class and ends_at > now()) >= 5 then
    raise exception 'LIMIT_REACHED';
  end if;
  insert into public.assignments (class_id, quiz_id, title, instructions, due_at, created_by)
  values (p_class, p_quiz, left('Competition: ' || title, 150),
          'Your best of 3 attempts counts on the leaderboard.', p_ends, uid)
  returning id into asg;
  insert into public.competitions (class_id, assignment_id, quiz_id, title, starts_at, ends_at, created_by)
  values (p_class, asg, p_quiz, title, p_starts, p_ends, uid)
  returning id into comp;
  return comp;
end;
$$;

-- Best score per student within the window. Ties go to whoever reached the score first.
-- Names respect each person's setting; a hidden person appears as "A learner".
create or replace function public.competition_leaderboard(p_competition uuid)
returns table (rank bigint, display_name text, best_percent numeric, attempts bigint, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  comp public.competitions%rowtype;
begin
  select * into comp from public.competitions where id = p_competition;
  if not found or not public.can_see_competition(comp.class_id) then raise exception 'NOT_FOUND'; end if;
  return query
  with best as (
    select qa.user_id,
           max(qa.score_percent) as best_percent,
           count(*) as attempts,
           min(qa.submitted_at) filter (where qa.score_percent = (
             select max(x.score_percent) from public.quiz_attempts x
              where x.user_id = qa.user_id and x.assignment_id = comp.assignment_id
                and x.submitted_at between comp.starts_at and comp.ends_at)) as reached_at
      from public.quiz_attempts qa
      join public.class_members cm on cm.class_id = comp.class_id and cm.student_id = qa.user_id
     where qa.assignment_id = comp.assignment_id and qa.submitted_at between comp.starts_at and comp.ends_at
     group by qa.user_id
  )
  select row_number() over (order by b.best_percent desc, b.reached_at asc, b.user_id),
         case
           when b.user_id = auth.uid() then split_part(p.full_name, ' ', 1) || ' (you)'
           when public.is_class_teacher(comp.class_id) or public.is_class_institution_owner(comp.class_id) then p.full_name
           when coalesce(s.leaderboard_name, true) then split_part(p.full_name, ' ', 1)
           else 'A learner'
         end,
         b.best_percent, b.attempts, b.user_id = auth.uid()
    from best b
    join public.profiles p on p.id = b.user_id
    left join public.community_settings s on s.user_id = b.user_id
   order by 1
   limit 100;
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.community_settings enable row level security;
alter table public.conversations      enable row level security;
alter table public.messages           enable row level security;
alter table public.user_blocks        enable row level security;
alter table public.message_reports    enable row level security;
alter table public.points_ledger      enable row level security;
alter table public.user_achievements  enable row level security;
alter table public.competitions       enable row level security;

create policy community_settings_select on public.community_settings for select to authenticated using (user_id = auth.uid());
create policy conversations_select on public.conversations for select to authenticated using (auth.uid() in (user_a, user_b));
create policy messages_select on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
create policy user_blocks_select on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
create policy message_reports_select on public.message_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
create policy points_ledger_select on public.points_ledger for select to authenticated using (user_id = auth.uid());
create policy user_achievements_select on public.user_achievements for select to authenticated using (user_id = auth.uid());
create policy competitions_select on public.competitions for select to authenticated using (public.can_see_competition(class_id));

-- ----------------------------------------------------------------------------
-- Privileges
-- ----------------------------------------------------------------------------
revoke all on public.community_settings, public.conversations, public.messages, public.user_blocks,
              public.message_reports, public.points_ledger, public.user_achievements, public.competitions
  from anon, authenticated;
grant select on public.community_settings, public.conversations, public.messages, public.user_blocks,
                public.message_reports, public.points_ledger, public.user_achievements, public.competitions
  to authenticated;

revoke all on function public._is_blocked(uuid, uuid)            from public, anon, authenticated;
revoke all on function public._has_relationship(uuid, uuid)      from public, anon, authenticated;
revoke all on function public._streak_for(uuid)                  from public, anon, authenticated;
revoke all on function public._grant_achievement(uuid, text)     from public, anon, authenticated;
revoke all on function public._check_achievements(uuid)          from public, anon, authenticated;
revoke all on function public._on_attempt_graded()               from public, anon, authenticated;
revoke all on function public._on_strict_recovered()             from public, anon, authenticated;

revoke all on function public.is_conversation_member(uuid)       from public, anon;
revoke all on function public.can_see_competition(uuid)          from public, anon;
revoke all on function public.my_contacts()                      from public, anon;
revoke all on function public.start_conversation(uuid)           from public, anon;
revoke all on function public.send_message(uuid, text)           from public, anon;
revoke all on function public.mark_conversation_read(uuid)       from public, anon;
revoke all on function public.unread_message_count()             from public, anon;
revoke all on function public.my_conversations()                 from public, anon;
revoke all on function public.block_user(uuid)                   from public, anon;
revoke all on function public.unblock_user(uuid)                 from public, anon;
revoke all on function public.report_message(uuid, text, text)   from public, anon;
revoke all on function public.review_report(uuid, boolean, text) from public, anon;
revoke all on function public.save_community_settings(boolean, boolean, boolean) from public, anon;
revoke all on function public.my_points()                        from public, anon;
revoke all on function public.create_competition(uuid, uuid, text, timestamptz, timestamptz) from public, anon;
revoke all on function public.competition_leaderboard(uuid)     from public, anon;

grant execute on function public.is_conversation_member(uuid)       to authenticated;
grant execute on function public.can_see_competition(uuid)          to authenticated;
grant execute on function public.my_contacts()                      to authenticated;
grant execute on function public.start_conversation(uuid)           to authenticated;
grant execute on function public.send_message(uuid, text)           to authenticated;
grant execute on function public.mark_conversation_read(uuid)       to authenticated;
grant execute on function public.unread_message_count()             to authenticated;
grant execute on function public.my_conversations()                 to authenticated;
grant execute on function public.block_user(uuid)                   to authenticated;
grant execute on function public.unblock_user(uuid)                 to authenticated;
grant execute on function public.report_message(uuid, text, text)   to authenticated;
grant execute on function public.review_report(uuid, boolean, text) to authenticated;
grant execute on function public.save_community_settings(boolean, boolean, boolean) to authenticated;
grant execute on function public.my_points()                        to authenticated;
grant execute on function public.create_competition(uuid, uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.competition_leaderboard(uuid)     to authenticated;
