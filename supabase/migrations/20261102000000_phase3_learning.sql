-- ============================================================================
-- Zuriora Phase 3: classes, assignments, quizzes, flashcards, Strict Class
--
-- Run AFTER the Phase 1 and Phase 2 migrations.
--
-- Security model
--   * Answer keys never reach students: they live in quiz_answer_keys, readable
--     only by the person who wrote the answers (teacher or self-made quiz), never
--     for question-bank quizzes. Grading happens inside submit_quiz_attempt(),
--     which stores the result; clients cannot write attempts or scores.
--   * The question bank has no client access at all. Quizzes are built from it
--     by functions that shuffle the options.
--   * Teachers only see attempts made on THEIR assignments, and only for
--     students in THEIR classes. Self-practice stays private to the student.
--   * Strict Class plans are created and updated only by the database.
--   * Fair use: quizzes, decks, cards and classes have per-user limits.
-- ============================================================================

create type public.question_difficulty as enum ('easy', 'medium', 'hard');
create type public.strict_status as enum ('active', 'recovered');

-- ----------------------------------------------------------------------------
-- classes and class members
-- ----------------------------------------------------------------------------
create table public.classes (
  id             uuid primary key default gen_random_uuid(),
  teacher_id     uuid not null references public.profiles (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  name           text not null check (char_length(name) between 2 and 100),
  grade_level    text check (grade_level is null or char_length(grade_level) <= 40),
  subject        text check (subject is null or char_length(subject) <= 60),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (teacher_id, institution_id, name)
);
create index classes_teacher_idx on public.classes (teacher_id);
create index classes_institution_idx on public.classes (institution_id);
create trigger classes_set_updated_at before update on public.classes
  for each row execute function public.set_updated_at();

create table public.class_members (
  class_id   uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index class_members_student_idx on public.class_members (student_id);

-- ----------------------------------------------------------------------------
-- quizzes, questions, answer keys, question bank
-- ----------------------------------------------------------------------------
create table public.quizzes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 150),
  subject    text not null check (char_length(subject) between 1 and 60),
  topic      text check (topic is null or char_length(topic) <= 100),
  difficulty public.question_difficulty,
  source     text not null check (source in ('teacher', 'custom', 'ai', 'bank', 'strict')),
  created_at timestamptz not null default now()
);
create index quizzes_owner_idx on public.quizzes (owner_id, created_at desc);

create table public.quiz_questions (
  id       uuid primary key default gen_random_uuid(),
  quiz_id  uuid not null references public.quizzes (id) on delete cascade,
  position smallint not null,
  prompt   text not null check (char_length(prompt) between 1 and 1000),
  options  jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  topic    text check (topic is null or char_length(topic) <= 100),
  unique (quiz_id, position)
);

create table public.quiz_answer_keys (
  question_id   uuid primary key references public.quiz_questions (id) on delete cascade,
  quiz_id       uuid not null references public.quizzes (id) on delete cascade,
  correct_index smallint not null check (correct_index between 0 and 5),
  explanation   text check (explanation is null or char_length(explanation) <= 1000)
);
create index quiz_answer_keys_quiz_idx on public.quiz_answer_keys (quiz_id);

create table public.question_bank (
  id            uuid primary key default gen_random_uuid(),
  subject       text not null,
  topic         text not null,
  grade_level   text,
  difficulty    public.question_difficulty not null,
  prompt        text not null unique,
  options       jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct_index smallint not null check (correct_index between 0 and 5),
  explanation   text
);
create index question_bank_lookup_idx on public.question_bank (subject, topic, difficulty);

-- ----------------------------------------------------------------------------
-- assignments and attempts
-- ----------------------------------------------------------------------------
create table public.assignments (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes (id) on delete cascade,
  quiz_id      uuid not null references public.quizzes (id) on delete cascade,
  title        text not null check (char_length(title) between 2 and 150),
  instructions text check (instructions is null or char_length(instructions) <= 1000),
  due_at       timestamptz,
  created_by   uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index assignments_class_idx on public.assignments (class_id, created_at desc);
create index assignments_quiz_idx on public.assignments (quiz_id);

create table public.quiz_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  quiz_id       uuid references public.quizzes (id) on delete set null,
  assignment_id uuid references public.assignments (id) on delete set null,
  quiz_title    text not null,
  subject       text,
  topic         text,
  source        text,
  total         smallint not null check (total > 0),
  correct_count smallint not null check (correct_count >= 0),
  score_percent numeric(5, 2) not null check (score_percent between 0 and 100),
  submitted_at  timestamptz not null default clock_timestamp(),
  check (correct_count <= total)
);
create index quiz_attempts_user_idx on public.quiz_attempts (user_id, submitted_at desc);
create index quiz_attempts_assignment_idx on public.quiz_attempts (assignment_id);

-- A snapshot of every answer, so reviews still work if the quiz changes later.
create table public.attempt_answers (
  id            uuid primary key default gen_random_uuid(),
  attempt_id    uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id   uuid,
  position      smallint not null,
  prompt        text not null,
  options       jsonb not null,
  chosen_index  smallint,
  correct_index smallint not null,
  is_correct    boolean not null,
  explanation   text,
  topic         text
);
create index attempt_answers_attempt_idx on public.attempt_answers (attempt_id);
create index attempt_answers_topic_idx on public.attempt_answers (topic);

-- ----------------------------------------------------------------------------
-- flashcards
-- ----------------------------------------------------------------------------
create table public.flashcard_decks (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 100),
  subject    text check (subject is null or char_length(subject) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index flashcard_decks_owner_idx on public.flashcard_decks (owner_id);
create trigger flashcard_decks_set_updated_at before update on public.flashcard_decks
  for each row execute function public.set_updated_at();

create table public.flashcards (
  id         uuid primary key default gen_random_uuid(),
  deck_id    uuid not null references public.flashcard_decks (id) on delete cascade,
  front      text not null check (char_length(front) between 1 and 500),
  back       text not null check (char_length(back) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index flashcards_deck_idx on public.flashcards (deck_id);

create table public.flashcard_progress (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  card_id       uuid not null references public.flashcards (id) on delete cascade,
  box           smallint not null default 1 check (box between 1 and 5),
  reviews       integer not null default 0,
  due_at        timestamptz not null default now(),
  last_reviewed timestamptz,
  primary key (user_id, card_id)
);

-- ----------------------------------------------------------------------------
-- Strict Class
-- ----------------------------------------------------------------------------
create table public.strict_plans (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  status           public.strict_status not null default 'active',
  reason           text not null check (reason in ('below_60', 'decline')),
  baseline_percent numeric(5, 2) not null,
  target_percent   numeric(5, 2) not null default 70 check (target_percent between 60 and 100),
  weak_topics      text[] not null default '{}',
  practice_quiz_id uuid references public.quizzes (id) on delete set null,
  retest_quiz_id   uuid references public.quizzes (id) on delete set null,
  retests_taken    integer not null default 0,
  best_retest      numeric(5, 2),
  recovered_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index strict_plans_one_active_idx on public.strict_plans (user_id) where status = 'active';
create trigger strict_plans_set_updated_at before update on public.strict_plans
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Fair-use limits
-- ----------------------------------------------------------------------------
create or replace function public.enforce_class_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.classes where teacher_id = new.teacher_id) >= 30 then
    raise exception 'LIMIT_REACHED';
  end if;
  return new;
end $$;
create trigger classes_limit before insert on public.classes
  for each row execute function public.enforce_class_limit();

create or replace function public.enforce_deck_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.flashcard_decks where owner_id = new.owner_id) >= 30 then
    raise exception 'LIMIT_REACHED';
  end if;
  return new;
end $$;
create trigger flashcard_decks_limit before insert on public.flashcard_decks
  for each row execute function public.enforce_deck_limit();

create or replace function public.enforce_card_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.flashcards where deck_id = new.deck_id) >= 300 then
    raise exception 'LIMIT_REACHED';
  end if;
  return new;
end $$;
create trigger flashcards_limit before insert on public.flashcards
  for each row execute function public.enforce_card_limit();

-- ----------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies cannot recurse)
-- ----------------------------------------------------------------------------
create or replace function public.is_class_teacher(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes where id = p_class and teacher_id = auth.uid());
$$;

create or replace function public.is_class_member(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_members where class_id = p_class and student_id = auth.uid());
$$;

create or replace function public.is_class_institution_owner(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classes c
    join public.institutions i on i.id = c.institution_id
    where c.id = p_class and i.owner_id = auth.uid()
  );
$$;

create or replace function public.owns_quiz(p_quiz uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.quizzes where id = p_quiz and owner_id = auth.uid());
$$;

-- May the caller see and take this quiz? The owner, or a student in a class it is assigned to.
create or replace function public.can_take_quiz(p_quiz uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.quizzes where id = p_quiz and owner_id = auth.uid())
    or exists (
      select 1 from public.assignments a
      join public.class_members cm on cm.class_id = a.class_id
      where a.quiz_id = p_quiz and cm.student_id = auth.uid()
    )
  );
$$;

-- May the caller see an attempt made by p_user on p_assignment?
create or replace function public.can_view_attempt(p_user uuid, p_assignment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid() or (
    p_assignment is not null and exists (
      select 1 from public.assignments a
      join public.classes c on c.id = a.class_id
      left join public.institutions i on i.id = c.institution_id
      where a.id = p_assignment and (c.teacher_id = auth.uid() or i.owner_id = auth.uid())
    )
  );
$$;

create or replace function public.can_view_attempt_id(p_attempt uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.quiz_attempts qa
    where qa.id = p_attempt and public.can_view_attempt(qa.user_id, qa.assignment_id)
  );
$$;

-- Does the caller teach this student (in one of their classes)?
create or replace function public.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_members cm
    join public.classes c on c.id = cm.class_id
    where cm.student_id = p_student and c.teacher_id = auth.uid()
  );
$$;

-- Answer keys are readable only by the person who WROTE the answers: a teacher,
-- or someone building their own practice quiz. For quizzes built from the question
-- bank (including Strict Class sets) nobody can read the key before answering, not even
-- the student who generated the quiz.
create or replace function public.can_read_answer_key(p_quiz uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.quizzes
     where id = p_quiz and owner_id = auth.uid() and source in ('teacher', 'custom', 'ai')
  );
$$;

create or replace function public.owns_deck(p_deck uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.flashcard_decks where id = p_deck and owner_id = auth.uid());
$$;

-- ----------------------------------------------------------------------------
-- Building quizzes
-- ----------------------------------------------------------------------------

-- INTERNAL: builds a quiz for p_owner from the question bank, shuffling options.
create or replace function public._build_bank_quiz(
  p_owner uuid, p_title text, p_subject text, p_topics text[],
  p_difficulty public.question_difficulty, p_count int, p_source text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  qz uuid;
  q record;
  new_opts jsonb;
  new_correct int;
  qid uuid;
  pos int := 0;
  quiz_subject text;
begin
  select coalesce(p_subject, min(subject)) into quiz_subject
    from public.question_bank
   where (p_subject is null or subject = p_subject)
     and (p_topics is null or topic = any (p_topics));
  if quiz_subject is null then
    raise exception 'NO_QUESTIONS';
  end if;

  insert into public.quizzes (owner_id, title, subject, topic, difficulty, source)
  values (p_owner, left(p_title, 150), quiz_subject,
          case when p_topics is not null and array_length(p_topics, 1) = 1 then p_topics[1] end,
          p_difficulty, p_source)
  returning id into qz;

  for q in
    select * from public.question_bank
     where (p_subject is null or subject = p_subject)
       and (p_topics is null or topic = any (p_topics))
       and (p_difficulty is null or difficulty = p_difficulty)
     order by random()
     limit p_count
  loop
    with opts as (
      select value as opt, (ordinality - 1)::int as idx, random() as rnd
        from jsonb_array_elements(q.options) with ordinality
    ),
    ranked as (
      select opt, idx, (row_number() over (order by rnd) - 1)::int as new_idx from opts
    )
    select jsonb_agg(opt order by new_idx),
           (select new_idx from ranked where idx = q.correct_index)
      into new_opts, new_correct
      from ranked;

    pos := pos + 1;
    insert into public.quiz_questions (quiz_id, position, prompt, options, topic)
    values (qz, pos, q.prompt, new_opts, q.topic)
    returning id into qid;
    insert into public.quiz_answer_keys (question_id, quiz_id, correct_index, explanation)
    values (qid, qz, new_correct, q.explanation);
  end loop;

  if pos = 0 then
    raise exception 'NO_QUESTIONS';
  end if;
  return qz;
end;
$$;

-- Too many quizzes in a day is almost certainly a script, not a learner.
create or replace function public._check_quiz_rate(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.quizzes where owner_id = p_user and created_at > now() - interval '1 day') >= 40 then
    raise exception 'RATE_LIMIT';
  end if;
end $$;

-- A practice quiz from the question bank. Subject is required; topic and difficulty are optional.
create or replace function public.generate_bank_quiz(p_subject text, p_topic text, p_difficulty text, p_count int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  diff public.question_difficulty;
  cnt int := greatest(3, least(coalesce(p_count, 10), 20));
  topics text[];
  label text;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_subject is null or char_length(trim(p_subject)) = 0 then raise exception 'NO_QUESTIONS'; end if;
  if p_difficulty is not null and p_difficulty not in ('', 'any') then
    if p_difficulty not in ('easy', 'medium', 'hard') then raise exception 'INVALID_INPUT'; end if;
    diff := p_difficulty::public.question_difficulty;
  end if;
  if p_topic is not null and char_length(trim(p_topic)) > 0 then topics := array[trim(p_topic)]; end if;

  perform public._check_quiz_rate(uid);
  label := trim(p_subject) || case when topics is not null then ' · ' || topics[1] else '' end || ' practice';
  return public._build_bank_quiz(uid, label, trim(p_subject), topics, diff, cnt, 'bank');
end;
$$;

-- What the bank offers (counts only, never answers).
create or replace function public.bank_catalog()
returns table (subject text, topic text, difficulty public.question_difficulty, questions bigint)
language sql stable security definer set search_path = public as $$
  select subject, topic, difficulty, count(*) from public.question_bank
   where auth.uid() is not null
   group by subject, topic, difficulty
   order by subject, topic, difficulty;
$$;

-- Create a quiz from questions written by a person (teacher form or AI route).
--   p_questions: [{ "prompt": "...", "options": ["a","b",...], "correct_index": 1, "explanation": "...", "topic": "..." }]
-- Teachers may use source 'teacher'. Everyone else may create 'custom' or 'ai' quizzes for
-- their own practice. Those never earn points: the creator knows the answers.
create or replace function public.create_quiz(
  p_title text, p_subject text, p_topic text, p_difficulty text, p_source text, p_questions jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  role_now public.user_role;
  diff public.question_difficulty;
  qz uuid;
  q jsonb;
  qid uuid;
  pos int := 0;
  n int;
  src text := coalesce(p_source, 'custom');
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select role into role_now from public.profiles where id = uid;

  if src not in ('teacher', 'custom', 'ai') then raise exception 'INVALID_INPUT'; end if;
  if src = 'teacher' and role_now is distinct from 'teacher' then raise exception 'WRONG_ROLE'; end if;
  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(p_title) > 150 then raise exception 'INVALID_INPUT'; end if;
  if char_length(trim(coalesce(p_subject, ''))) < 1 or char_length(p_subject) > 60 then raise exception 'INVALID_INPUT'; end if;
  if p_topic is not null and char_length(p_topic) > 100 then raise exception 'INVALID_INPUT'; end if;
  if p_difficulty is not null and p_difficulty not in ('', 'any') then
    if p_difficulty not in ('easy', 'medium', 'hard') then raise exception 'INVALID_INPUT'; end if;
    diff := p_difficulty::public.question_difficulty;
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then raise exception 'INVALID_QUESTIONS'; end if;
  n := jsonb_array_length(p_questions);
  if n < 1 or n > 50 then raise exception 'INVALID_QUESTIONS'; end if;

  -- validate everything before writing anything
  for q in select * from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object'
       or jsonb_typeof(q -> 'prompt') is distinct from 'string'
       or char_length(trim(q ->> 'prompt')) = 0 or char_length(q ->> 'prompt') > 1000
       or jsonb_typeof(q -> 'options') is distinct from 'array'
       or jsonb_array_length(q -> 'options') not between 2 and 6
       or jsonb_typeof(q -> 'correct_index') is distinct from 'number'
       or (q ->> 'correct_index') !~ '^[0-5]$'
       or (q ->> 'correct_index')::int >= jsonb_array_length(q -> 'options')
       or exists (
            select 1 from jsonb_array_elements(q -> 'options') o
             where jsonb_typeof(o) <> 'string' or char_length(trim(o #>> '{}')) = 0 or char_length(o #>> '{}') > 300)
       or (q ->> 'explanation') is not null and char_length(q ->> 'explanation') > 1000
       or (q ->> 'topic') is not null and char_length(q ->> 'topic') > 100
    then
      raise exception 'INVALID_QUESTIONS';
    end if;
  end loop;

  perform public._check_quiz_rate(uid);

  insert into public.quizzes (owner_id, title, subject, topic, difficulty, source)
  values (uid, trim(p_title), trim(p_subject), nullif(trim(coalesce(p_topic, '')), ''), diff, src)
  returning id into qz;

  for q in select * from jsonb_array_elements(p_questions) loop
    pos := pos + 1;
    insert into public.quiz_questions (quiz_id, position, prompt, options, topic)
    values (qz, pos, trim(q ->> 'prompt'), q -> 'options',
            coalesce(nullif(trim(coalesce(q ->> 'topic', '')), ''), nullif(trim(coalesce(p_topic, '')), '')))
    returning id into qid;
    insert into public.quiz_answer_keys (question_id, quiz_id, correct_index, explanation)
    values (qid, qz, (q ->> 'correct_index')::int, nullif(trim(coalesce(q ->> 'explanation', '')), ''));
  end loop;

  return qz;
end;
$$;

-- ----------------------------------------------------------------------------
-- Classes: adding students
-- ----------------------------------------------------------------------------
create or replace function public.add_class_student(p_class uuid, p_student uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.classes%rowtype;
begin
  select * into c from public.classes where id = p_class;
  if not found or c.teacher_id is distinct from auth.uid() then raise exception 'NOT_FOUND'; end if;
  if not exists (
    select 1 from public.memberships
     where institution_id = c.institution_id and user_id = p_student and role = 'student' and status = 'active'
  ) then
    raise exception 'NOT_IN_INSTITUTION';
  end if;
  if (select count(*) from public.class_members where class_id = p_class) >= 200 then
    raise exception 'LIMIT_REACHED';
  end if;
  insert into public.class_members (class_id, student_id) values (p_class, p_student) on conflict do nothing;
end;
$$;

-- ----------------------------------------------------------------------------
-- Strict Class
-- ----------------------------------------------------------------------------

-- INTERNAL: opens a Strict Class plan when recent scores fall below 60% or drop sharply.
create or replace function public._evaluate_strict_class(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  recent numeric[];
  n int;
  avg3 numeric;
  prev3 numeric;
  why text;
  weak text[];
  since timestamptz;
begin
  if (select role from public.profiles where id = p_user) is distinct from 'student' then return; end if;
  if exists (select 1 from public.strict_plans where user_id = p_user and status = 'active') then return; end if;

  -- A recovery is a fresh start: only attempts made after it count.
  select max(recovered_at) into since from public.strict_plans where user_id = p_user and status = 'recovered';

  select array_agg(score_percent order by submitted_at desc, id desc) into recent
    from (select score_percent, submitted_at, id from public.quiz_attempts
           where user_id = p_user and (since is null or submitted_at > since)
           order by submitted_at desc, id desc limit 6) s;
  n := coalesce(array_length(recent, 1), 0);
  if n < 3 then return; end if;

  avg3 := (recent[1] + recent[2] + recent[3]) / 3;
  if avg3 < 60 then
    why := 'below_60';
  elsif n >= 6 then
    prev3 := (recent[4] + recent[5] + recent[6]) / 3;
    if avg3 <= prev3 - 15 then why := 'decline'; end if;
  end if;
  if why is null then return; end if;

  with last10 as (
    select id from public.quiz_attempts where user_id = p_user and (since is null or submitted_at > since)
     order by submitted_at desc, id desc limit 10
  )
  select coalesce(array_agg(topic), '{}') into weak from (
    select aa.topic
      from public.attempt_answers aa join last10 l on l.id = aa.attempt_id
     where aa.topic is not null
     group by aa.topic
    having count(*) >= 2 and avg(case when aa.is_correct then 1.0 else 0.0 end) < 0.6
     order by avg(case when aa.is_correct then 1.0 else 0.0 end), count(*) desc
     limit 3
  ) t;

  if coalesce(array_length(weak, 1), 0) = 0 then
    with last10 as (
      select id from public.quiz_attempts where user_id = p_user and (since is null or submitted_at > since)
       order by submitted_at desc, id desc limit 10
    )
    select coalesce(array_agg(topic), '{}') into weak from (
      select aa.topic from public.attempt_answers aa join last10 l on l.id = aa.attempt_id
       where aa.topic is not null and not aa.is_correct
       group by aa.topic order by count(*) desc limit 3
    ) t;
  end if;

  insert into public.strict_plans (user_id, reason, baseline_percent, weak_topics)
  values (p_user, why, round(avg3, 2), weak);
end;
$$;

-- The student asks for a practice set or a retest on their weak topics.
create or replace function public.start_strict_session(p_kind text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  plan public.strict_plans%rowtype;
  qz uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind not in ('practice', 'retest') then raise exception 'INVALID_INPUT'; end if;
  select * into plan from public.strict_plans where user_id = uid and status = 'active';
  if not found then raise exception 'NO_ACTIVE_PLAN'; end if;
  if coalesce(array_length(plan.weak_topics, 1), 0) = 0 then raise exception 'NO_WEAK_TOPICS'; end if;
  perform public._check_quiz_rate(uid);

  if p_kind = 'practice' then
    qz := public._build_bank_quiz(uid, 'Strict Class practice', null, plan.weak_topics, null, 10, 'strict');
    update public.strict_plans set practice_quiz_id = qz where id = plan.id;
  else
    qz := public._build_bank_quiz(uid, 'Strict Class retest', null, plan.weak_topics, null, 8, 'strict');
    update public.strict_plans set retest_quiz_id = qz where id = plan.id;
  end if;
  return qz;
end;
$$;

-- ----------------------------------------------------------------------------
-- Taking quizzes: grading happens here, never in the browser
--   p_answers: { "<question id>": <chosen option index>, ... }
-- ----------------------------------------------------------------------------
create or replace function public.submit_quiz_attempt(p_quiz uuid, p_assignment uuid, p_answers jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  qz public.quizzes%rowtype;
  asg public.assignments%rowtype;
  answers jsonb := coalesce(p_answers, '{}'::jsonb);
  total int;
  correct int := 0;
  att uuid;
  q record;
  chosen int;
  ok boolean;
  pct numeric;
  plan public.strict_plans%rowtype;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if jsonb_typeof(answers) <> 'object' then raise exception 'INVALID_ANSWERS'; end if;

  select * into qz from public.quizzes where id = p_quiz;
  if not found or not public.can_take_quiz(p_quiz) then raise exception 'NOT_FOUND'; end if;

  if p_assignment is not null then
    select * into asg from public.assignments where id = p_assignment and quiz_id = p_quiz;
    if not found then raise exception 'NOT_FOUND'; end if;
    if not exists (select 1 from public.class_members where class_id = asg.class_id and student_id = uid) then
      raise exception 'NOT_FOUND';
    end if;
    if (select count(*) from public.quiz_attempts where user_id = uid and assignment_id = p_assignment) >= 3 then
      raise exception 'ATTEMPT_LIMIT';
    end if;
  end if;

  if (select count(*) from public.quiz_attempts where user_id = uid and submitted_at > now() - interval '1 day') >= 200 then
    raise exception 'RATE_LIMIT';
  end if;

  select count(*) into total from public.quiz_questions where quiz_id = p_quiz;
  if total = 0 then raise exception 'NOT_FOUND'; end if;

  insert into public.quiz_attempts (user_id, quiz_id, assignment_id, quiz_title, subject, topic, source, total, correct_count, score_percent)
  values (uid, p_quiz, p_assignment, qz.title, qz.subject, qz.topic, qz.source, total, 0, 0)
  returning id into att;

  for q in
    select qq.id, qq.position, qq.prompt, qq.options, qq.topic, k.correct_index, k.explanation
      from public.quiz_questions qq
      join public.quiz_answer_keys k on k.question_id = qq.id
     where qq.quiz_id = p_quiz
     order by qq.position
  loop
    chosen := null;
    begin
      chosen := (answers ->> q.id::text)::int;
    exception when others then
      chosen := null;
    end;
    if chosen is not null and (chosen < 0 or chosen >= jsonb_array_length(q.options)) then chosen := null; end if;
    ok := chosen is not null and chosen = q.correct_index;
    if ok then correct := correct + 1; end if;

    insert into public.attempt_answers (attempt_id, question_id, position, prompt, options, chosen_index, correct_index, is_correct, explanation, topic)
    values (att, q.id, q.position, q.prompt, q.options, chosen, q.correct_index, ok, q.explanation, q.topic);
  end loop;

  pct := round(100.0 * correct / total, 2);
  update public.quiz_attempts set correct_count = correct, score_percent = pct where id = att;

  -- Strict Class recovery: passing the official retest closes the plan.
  select * into plan from public.strict_plans where user_id = uid and status = 'active';
  if found and plan.retest_quiz_id = p_quiz then
    if pct >= plan.target_percent then
      update public.strict_plans
         set status = 'recovered', recovered_at = clock_timestamp(), retests_taken = retests_taken + 1,
             best_retest = greatest(coalesce(best_retest, 0), pct)
       where id = plan.id;
    else
      update public.strict_plans
         set retests_taken = retests_taken + 1, best_retest = greatest(coalesce(best_retest, 0), pct),
             retest_quiz_id = null
       where id = plan.id;
    end if;
  end if;

  perform public._evaluate_strict_class(uid);
  return att;
end;
$$;

-- ----------------------------------------------------------------------------
-- Progress reports
-- ----------------------------------------------------------------------------
create or replace function public.my_topic_stats()
returns table (subject text, topic text, answered bigint, correct bigint, percent numeric)
language sql stable security definer set search_path = public as $$
  select qa.subject, aa.topic, count(*), count(*) filter (where aa.is_correct),
         round(100.0 * count(*) filter (where aa.is_correct) / count(*), 1)
    from public.attempt_answers aa
    join public.quiz_attempts qa on qa.id = aa.attempt_id
   where qa.user_id = auth.uid() and aa.topic is not null
   group by qa.subject, aa.topic
   order by 5 asc, 3 desc;
$$;

-- Per-student summary for one class (assignment work only). Teacher or institution owner.
create or replace function public.class_progress(p_class uuid)
returns table (student_id uuid, full_name text, attempts bigint, avg_percent numeric, last_percent numeric, weak_topics text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_class_teacher(p_class) or public.is_class_institution_owner(p_class)) then
    raise exception 'NOT_FOUND';
  end if;
  return query
  select cm.student_id, p.full_name,
         (select count(*) from public.quiz_attempts qa
           where qa.user_id = cm.student_id and qa.assignment_id in (select id from public.assignments where class_id = p_class)),
         (select round(avg(qa.score_percent), 1) from public.quiz_attempts qa
           where qa.user_id = cm.student_id and qa.assignment_id in (select id from public.assignments where class_id = p_class)),
         (select qa.score_percent from public.quiz_attempts qa
           where qa.user_id = cm.student_id and qa.assignment_id in (select id from public.assignments where class_id = p_class)
           order by qa.submitted_at desc, qa.id desc limit 1),
         coalesce((select array_agg(t.topic) from (
            select aa.topic from public.attempt_answers aa
              join public.quiz_attempts qa on qa.id = aa.attempt_id
             where qa.user_id = cm.student_id and aa.topic is not null
               and qa.assignment_id in (select id from public.assignments where class_id = p_class)
             group by aa.topic
            having count(*) >= 2 and avg(case when aa.is_correct then 1.0 else 0.0 end) < 0.6
             order by avg(case when aa.is_correct then 1.0 else 0.0 end) limit 3) t), '{}')
    from public.class_members cm
    join public.profiles p on p.id = cm.student_id
   where cm.class_id = p_class
   order by p.full_name;
end;
$$;

-- Topic accuracy across the whole class: shows the teacher what to re-teach.
create or replace function public.class_topic_stats(p_class uuid)
returns table (topic text, answered bigint, percent numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_class_teacher(p_class) or public.is_class_institution_owner(p_class)) then
    raise exception 'NOT_FOUND';
  end if;
  return query
  select aa.topic, count(*), round(100.0 * count(*) filter (where aa.is_correct) / count(*), 1)
    from public.attempt_answers aa
    join public.quiz_attempts qa on qa.id = aa.attempt_id
    join public.assignments a on a.id = qa.assignment_id
   where a.class_id = p_class and aa.topic is not null
   group by aa.topic
   order by 3 asc, 2 desc;
end;
$$;

-- ----------------------------------------------------------------------------
-- Flashcards: spaced repetition (Leitner boxes)
-- ----------------------------------------------------------------------------
create or replace function public.review_flashcard(p_card uuid, p_known boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  current_box int;
  next_box int;
  gaps interval[] := array['10 minutes', '1 day', '3 days', '7 days', '21 days']::interval[];
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (
    select 1 from public.flashcards c join public.flashcard_decks d on d.id = c.deck_id
     where c.id = p_card and d.owner_id = uid
  ) then
    raise exception 'NOT_FOUND';
  end if;

  select box into current_box from public.flashcard_progress where user_id = uid and card_id = p_card;
  current_box := coalesce(current_box, 1);
  next_box := case when p_known then least(current_box + 1, 5) else 1 end;

  insert into public.flashcard_progress (user_id, card_id, box, reviews, due_at, last_reviewed)
  values (uid, p_card, next_box, 1, now() + gaps[next_box], now())
  on conflict (user_id, card_id) do update
    set box = excluded.box, reviews = public.flashcard_progress.reviews + 1,
        due_at = excluded.due_at, last_reviewed = excluded.last_reviewed;
end;
$$;

-- ----------------------------------------------------------------------------
-- Permissions on functions
-- ----------------------------------------------------------------------------
revoke all on function public._build_bank_quiz(uuid, text, text, text[], public.question_difficulty, int, text) from public, anon, authenticated;
revoke all on function public._check_quiz_rate(uuid) from public, anon, authenticated;
revoke all on function public._evaluate_strict_class(uuid) from public, anon, authenticated;

revoke all on function public.is_class_teacher(uuid)               from public, anon;
revoke all on function public.is_class_member(uuid)                from public, anon;
revoke all on function public.is_class_institution_owner(uuid)     from public, anon;
revoke all on function public.owns_quiz(uuid)                      from public, anon;
revoke all on function public.can_take_quiz(uuid)                  from public, anon;
revoke all on function public.can_view_attempt(uuid, uuid)         from public, anon;
revoke all on function public.can_view_attempt_id(uuid)            from public, anon;
revoke all on function public.teaches_student(uuid)                from public, anon;
revoke all on function public.owns_deck(uuid)                      from public, anon;
revoke all on function public.can_read_answer_key(uuid)            from public, anon;
revoke all on function public.generate_bank_quiz(text, text, text, int) from public, anon;
revoke all on function public.bank_catalog()                       from public, anon;
revoke all on function public.create_quiz(text, text, text, text, text, jsonb) from public, anon;
revoke all on function public.add_class_student(uuid, uuid)        from public, anon;
revoke all on function public.start_strict_session(text)           from public, anon;
revoke all on function public.submit_quiz_attempt(uuid, uuid, jsonb) from public, anon;
revoke all on function public.my_topic_stats()                     from public, anon;
revoke all on function public.class_progress(uuid)                 from public, anon;
revoke all on function public.class_topic_stats(uuid)              from public, anon;
revoke all on function public.review_flashcard(uuid, boolean)      from public, anon;

grant execute on function public.is_class_teacher(uuid)               to authenticated;
grant execute on function public.is_class_member(uuid)                to authenticated;
grant execute on function public.is_class_institution_owner(uuid)    to authenticated;
grant execute on function public.owns_quiz(uuid)                      to authenticated;
grant execute on function public.can_take_quiz(uuid)                  to authenticated;
grant execute on function public.can_view_attempt(uuid, uuid)         to authenticated;
grant execute on function public.can_view_attempt_id(uuid)            to authenticated;
grant execute on function public.teaches_student(uuid)                to authenticated;
grant execute on function public.owns_deck(uuid)                      to authenticated;
grant execute on function public.can_read_answer_key(uuid)            to authenticated;
grant execute on function public.generate_bank_quiz(text, text, text, int) to authenticated;
grant execute on function public.bank_catalog()                       to authenticated;
grant execute on function public.create_quiz(text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.add_class_student(uuid, uuid)        to authenticated;
grant execute on function public.start_strict_session(text)           to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, uuid, jsonb) to authenticated;
grant execute on function public.my_topic_stats()                     to authenticated;
grant execute on function public.class_progress(uuid)                 to authenticated;
grant execute on function public.class_topic_stats(uuid)              to authenticated;
grant execute on function public.review_flashcard(uuid, boolean)      to authenticated;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.classes            enable row level security;
alter table public.class_members      enable row level security;
alter table public.quizzes            enable row level security;
alter table public.quiz_questions     enable row level security;
alter table public.quiz_answer_keys   enable row level security;
alter table public.question_bank      enable row level security;
alter table public.assignments        enable row level security;
alter table public.quiz_attempts      enable row level security;
alter table public.attempt_answers    enable row level security;
alter table public.flashcard_decks    enable row level security;
alter table public.flashcards         enable row level security;
alter table public.flashcard_progress enable row level security;
alter table public.strict_plans       enable row level security;

-- classes
create policy classes_select on public.classes for select to authenticated
  using (teacher_id = auth.uid() or public.is_class_member(id) or public.is_institution_owner(institution_id));
create policy classes_insert on public.classes for insert to authenticated
  with check (teacher_id = auth.uid() and public.current_user_role() = 'teacher'
              and public.is_active_member(institution_id, 'teacher'));
create policy classes_update on public.classes for update to authenticated
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy classes_delete on public.classes for delete to authenticated
  using (teacher_id = auth.uid());

-- class_members (no insert policy: add_class_student() is the only way in)
create policy class_members_select on public.class_members for select to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(class_id) or public.is_class_institution_owner(class_id));
create policy class_members_delete on public.class_members for delete to authenticated
  using (student_id = auth.uid() or public.is_class_teacher(class_id));

-- quizzes and questions
create policy quizzes_select on public.quizzes for select to authenticated
  using (owner_id = auth.uid() or public.can_take_quiz(id));
create policy quizzes_delete on public.quizzes for delete to authenticated
  using (owner_id = auth.uid());
create policy quiz_questions_select on public.quiz_questions for select to authenticated
  using (public.can_take_quiz(quiz_id));
create policy quiz_answer_keys_select on public.quiz_answer_keys for select to authenticated
  using (public.can_read_answer_key(quiz_id));
-- question_bank: RLS on and NO policies: only the SECURITY DEFINER functions can read it.

-- assignments
create policy assignments_select on public.assignments for select to authenticated
  using (public.is_class_teacher(class_id) or public.is_class_member(class_id) or public.is_class_institution_owner(class_id));
create policy assignments_insert on public.assignments for insert to authenticated
  with check (created_by = auth.uid() and public.is_class_teacher(class_id) and public.owns_quiz(quiz_id));
create policy assignments_update on public.assignments for update to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy assignments_delete on public.assignments for delete to authenticated
  using (public.is_class_teacher(class_id));

-- attempts (read only for clients)
create policy quiz_attempts_select on public.quiz_attempts for select to authenticated
  using (public.can_view_attempt(user_id, assignment_id));
create policy attempt_answers_select on public.attempt_answers for select to authenticated
  using (public.can_view_attempt_id(attempt_id));

-- flashcards
create policy flashcard_decks_select on public.flashcard_decks for select to authenticated using (owner_id = auth.uid());
create policy flashcard_decks_insert on public.flashcard_decks for insert to authenticated with check (owner_id = auth.uid());
create policy flashcard_decks_update on public.flashcard_decks for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy flashcard_decks_delete on public.flashcard_decks for delete to authenticated using (owner_id = auth.uid());
create policy flashcards_select on public.flashcards for select to authenticated using (public.owns_deck(deck_id));
create policy flashcards_insert on public.flashcards for insert to authenticated with check (public.owns_deck(deck_id));
create policy flashcards_update on public.flashcards for update to authenticated
  using (public.owns_deck(deck_id)) with check (public.owns_deck(deck_id));
create policy flashcards_delete on public.flashcards for delete to authenticated using (public.owns_deck(deck_id));
create policy flashcard_progress_select on public.flashcard_progress for select to authenticated using (user_id = auth.uid());

-- strict plans: the student, and the teacher of one of their classes
create policy strict_plans_select on public.strict_plans for select to authenticated
  using (user_id = auth.uid() or public.teaches_student(user_id));

-- ----------------------------------------------------------------------------
-- Column-level privileges
-- ----------------------------------------------------------------------------
revoke all on public.classes, public.class_members, public.quizzes, public.quiz_questions,
              public.quiz_answer_keys, public.question_bank, public.assignments, public.quiz_attempts,
              public.attempt_answers, public.flashcard_decks, public.flashcards,
              public.flashcard_progress, public.strict_plans
  from anon, authenticated;

grant select on public.classes to authenticated;
grant insert (teacher_id, institution_id, name, grade_level, subject) on public.classes to authenticated;
grant update (name, grade_level, subject) on public.classes to authenticated;
grant delete on public.classes to authenticated;

grant select, delete on public.class_members to authenticated;

grant select, delete on public.quizzes to authenticated;
grant select (id, quiz_id, position, prompt, options, topic) on public.quiz_questions to authenticated;
grant select on public.quiz_answer_keys to authenticated;

grant select on public.assignments to authenticated;
grant insert (class_id, quiz_id, title, instructions, due_at, created_by) on public.assignments to authenticated;
grant update (title, instructions, due_at) on public.assignments to authenticated;
grant delete on public.assignments to authenticated;

grant select on public.quiz_attempts to authenticated;
grant select on public.attempt_answers to authenticated;

grant select on public.flashcard_decks to authenticated;
grant insert (owner_id, title, subject) on public.flashcard_decks to authenticated;
grant update (title, subject) on public.flashcard_decks to authenticated;
grant delete on public.flashcard_decks to authenticated;
grant select on public.flashcards to authenticated;
grant insert (deck_id, front, back) on public.flashcards to authenticated;
grant update (front, back) on public.flashcards to authenticated;
grant delete on public.flashcards to authenticated;
grant select on public.flashcard_progress to authenticated;

grant select on public.strict_plans to authenticated;

-- ----------------------------------------------------------------------------
-- Question bank seed (75 questions: Mathematics, Biology, Chemistry, Physics,
-- Geography, English, Kiswahili, Computer Studies)
-- ----------------------------------------------------------------------------
insert into public.question_bank (subject, topic, grade_level, difficulty, prompt, options, correct_index, explanation) values
  ('Mathematics', 'Algebra', 'Grade 8', 'easy'::public.question_difficulty, 'Solve for x: x + 7 = 15', '["6", "7", "8", "22"]'::jsonb, 2, 'Subtract 7 from both sides: x = 15 - 7 = 8.'),
  ('Mathematics', 'Algebra', 'Grade 8', 'easy'::public.question_difficulty, 'What is the value of 3x when x = 4?', '["7", "12", "34", "1"]'::jsonb, 1, 'Replace x with 4: 3 × 4 = 12.'),
  ('Mathematics', 'Algebra', 'Grade 8', 'medium'::public.question_difficulty, 'Solve: 2x - 5 = 11', '["3", "8", "6", "16"]'::jsonb, 1, 'Add 5 to both sides: 2x = 16. Divide by 2: x = 8.'),
  ('Mathematics', 'Algebra', 'Grade 8', 'medium'::public.question_difficulty, 'Simplify: 3a + 2a - a', '["4a", "5a", "6a", "3a"]'::jsonb, 0, 'Combine like terms: 3 + 2 - 1 = 4, so 4a.'),
  ('Mathematics', 'Algebra', 'Grade 9', 'hard'::public.question_difficulty, 'If 3(x - 2) = 2x + 1, what is x?', '["5", "7", "3", "9"]'::jsonb, 1, 'Expand: 3x - 6 = 2x + 1. Subtract 2x: x - 6 = 1. So x = 7.'),
  ('Mathematics', 'Algebra', 'Grade 9', 'hard'::public.question_difficulty, 'Expand and simplify: (x + 3)(x + 2)', '["x² + 5x + 6", "x² + 6x + 5", "x² + 5x + 5", "x² + x + 6"]'::jsonb, 0, 'x·x + 2x + 3x + 6 = x² + 5x + 6.'),
  ('Mathematics', 'Fractions', 'Grade 7', 'easy'::public.question_difficulty, 'What is 1/2 + 1/4?', '["2/6", "3/4", "1/6", "2/4"]'::jsonb, 1, 'Write 1/2 as 2/4. Then 2/4 + 1/4 = 3/4.'),
  ('Mathematics', 'Fractions', 'Grade 7', 'easy'::public.question_difficulty, 'Which fraction is equal to 2/4?', '["1/2", "1/4", "3/4", "2/3"]'::jsonb, 0, 'Divide top and bottom by 2: 2/4 = 1/2.'),
  ('Mathematics', 'Fractions', 'Grade 7', 'medium'::public.question_difficulty, 'What is 3/5 of 40?', '["8", "24", "12", "30"]'::jsonb, 1, '40 ÷ 5 = 8, and 8 × 3 = 24.'),
  ('Mathematics', 'Fractions', 'Grade 8', 'medium'::public.question_difficulty, 'What is 2/3 × 3/4?', '["1/2", "5/7", "6/7", "5/12"]'::jsonb, 0, 'Multiply tops and bottoms: 6/12 = 1/2.'),
  ('Mathematics', 'Fractions', 'Grade 8', 'hard'::public.question_difficulty, 'What is 3/4 ÷ 3/8?', '["2", "1/2", "9/32", "1"]'::jsonb, 0, 'Dividing by a fraction means multiplying by its flip: 3/4 × 8/3 = 24/12 = 2.'),
  ('Mathematics', 'Percentages', 'Grade 7', 'easy'::public.question_difficulty, 'What is 10% of 250?', '["2.5", "25", "10", "100"]'::jsonb, 1, '10% means one tenth: 250 ÷ 10 = 25.'),
  ('Mathematics', 'Percentages', 'Grade 8', 'medium'::public.question_difficulty, 'A shirt costs 800 shillings and is sold at a 25% discount. What is the new price?', '["200", "600", "775", "1000"]'::jsonb, 1, '25% of 800 is 200. So the price is 800 - 200 = 600.'),
  ('Mathematics', 'Percentages', 'Grade 8', 'medium'::public.question_difficulty, 'Increase 60 by 15%. What do you get?', '["69", "75", "66", "9"]'::jsonb, 0, '15% of 60 is 9. So 60 + 9 = 69.'),
  ('Mathematics', 'Percentages', 'Grade 9', 'hard'::public.question_difficulty, 'A price rises from 400 to 500. What is the percentage increase?', '["20%", "25%", "10%", "125%"]'::jsonb, 1, 'The increase is 100. 100 ÷ 400 = 0.25, which is 25%.'),
  ('Mathematics', 'Geometry', 'Grade 6', 'easy'::public.question_difficulty, 'How many degrees are in a right angle?', '["45", "90", "180", "360"]'::jsonb, 1, 'A right angle is a quarter turn: 90 degrees.'),
  ('Mathematics', 'Geometry', 'Grade 6', 'easy'::public.question_difficulty, 'What is the sum of the angles in a triangle?', '["90°", "180°", "270°", "360°"]'::jsonb, 1, 'The three angles of any triangle add up to 180 degrees.'),
  ('Mathematics', 'Geometry', 'Grade 7', 'medium'::public.question_difficulty, 'What is the area of a rectangle 8 cm long and 5 cm wide?', '["13 cm²", "26 cm²", "40 cm²", "80 cm²"]'::jsonb, 2, 'Area = length × width = 8 × 5 = 40 cm².'),
  ('Mathematics', 'Geometry', 'Grade 7', 'medium'::public.question_difficulty, 'What is the perimeter of a square with sides of 6 cm?', '["12 cm", "24 cm", "36 cm", "18 cm"]'::jsonb, 1, 'A square has 4 equal sides: 4 × 6 = 24 cm.'),
  ('Mathematics', 'Geometry', 'Grade 9', 'hard'::public.question_difficulty, 'A right-angled triangle has shorter sides of 6 cm and 8 cm. How long is the hypotenuse?', '["10 cm", "14 cm", "12 cm", "9 cm"]'::jsonb, 0, 'Pythagoras: 6² + 8² = 36 + 64 = 100, and the square root of 100 is 10.'),
  ('Biology', 'Cells', 'Grade 9', 'easy'::public.question_difficulty, 'Which part of a cell controls its activities?', '["Cell wall", "Nucleus", "Vacuole", "Chloroplast"]'::jsonb, 1, 'The nucleus contains the genetic material and controls what the cell does.'),
  ('Biology', 'Cells', 'Grade 9', 'easy'::public.question_difficulty, 'Which structure is found in plant cells but NOT in animal cells?', '["Cell membrane", "Mitochondria", "Cell wall", "Nucleus"]'::jsonb, 2, 'Plant cells have a cell wall for support; animal cells do not.'),
  ('Biology', 'Cells', 'Grade 9', 'medium'::public.question_difficulty, 'Where does photosynthesis take place in a plant cell?', '["Mitochondria", "Chloroplast", "Nucleus", "Ribosome"]'::jsonb, 1, 'Chloroplasts contain chlorophyll, which captures light for photosynthesis.'),
  ('Biology', 'Cells', 'Grade 9', 'medium'::public.question_difficulty, 'Which part of the cell releases energy from food during respiration?', '["Mitochondria", "Chloroplast", "Vacuole", "Cell wall"]'::jsonb, 0, 'Mitochondria are the sites of aerobic respiration.'),
  ('Biology', 'Cells', 'Grade 10', 'hard'::public.question_difficulty, 'Water moves from a dilute solution to a concentrated solution through a partially permeable membrane. What is this called?', '["Diffusion", "Osmosis", "Active transport", "Evaporation"]'::jsonb, 1, 'Osmosis is the movement of water across a partially permeable membrane from dilute to concentrated solution.'),
  ('Biology', 'Human body', 'Grade 8', 'easy'::public.question_difficulty, 'Which organ pumps blood around the body?', '["Lungs", "Heart", "Liver", "Kidney"]'::jsonb, 1, 'The heart is a muscular pump that circulates blood.'),
  ('Biology', 'Human body', 'Grade 8', 'easy'::public.question_difficulty, 'Which gas from the air does the body need for respiration?', '["Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"]'::jsonb, 1, 'Cells use oxygen to release energy from food.'),
  ('Biology', 'Human body', 'Grade 8', 'medium'::public.question_difficulty, 'Where does most absorption of digested food into the blood take place?', '["Stomach", "Small intestine", "Large intestine", "Oesophagus"]'::jsonb, 1, 'The small intestine has villi that give a large surface area for absorption.'),
  ('Biology', 'Human body', 'Grade 8', 'medium'::public.question_difficulty, 'Which blood cells help to fight infection?', '["Red blood cells", "White blood cells", "Platelets", "Plasma"]'::jsonb, 1, 'White blood cells destroy germs and make antibodies.'),
  ('Biology', 'Human body', 'Grade 9', 'hard'::public.question_difficulty, 'Which blood vessels carry blood away from the heart?', '["Veins", "Arteries", "Capillaries", "Venules"]'::jsonb, 1, 'Arteries carry blood away from the heart; veins carry it back.'),
  ('Chemistry', 'Atoms and bonding', 'Grade 10', 'easy'::public.question_difficulty, 'What is the charge of a proton?', '["Positive", "Negative", "Neutral", "It varies"]'::jsonb, 0, 'Protons are positively charged, electrons negatively, and neutrons have no charge.'),
  ('Chemistry', 'Atoms and bonding', 'Grade 10', 'easy'::public.question_difficulty, 'What is the chemical symbol for sodium?', '["S", "So", "Na", "N"]'::jsonb, 2, 'Sodium comes from the Latin "natrium", so its symbol is Na.'),
  ('Chemistry', 'Atoms and bonding', 'Grade 10', 'medium'::public.question_difficulty, 'A neutral atom has 11 protons. How many electrons does it have?', '["10", "11", "12", "22"]'::jsonb, 1, 'In a neutral atom the number of electrons equals the number of protons.'),
  ('Chemistry', 'Atoms and bonding', 'Grade 10', 'medium'::public.question_difficulty, 'What type of bond forms when atoms share pairs of electrons?', '["Ionic bond", "Covalent bond", "Metallic bond", "Hydrogen bond"]'::jsonb, 1, 'Sharing electrons makes a covalent bond.'),
  ('Chemistry', 'Atoms and bonding', 'Grade 10', 'hard'::public.question_difficulty, 'A sodium atom loses one electron to become an ion. What is the charge on the ion?', '["1-", "1+", "2+", "0"]'::jsonb, 1, 'Losing a negative electron leaves one more proton than electrons, so the charge is 1+.'),
  ('Chemistry', 'Acids and bases', 'Grade 9', 'easy'::public.question_difficulty, 'Which of these is an acid?', '["Lemon juice", "Soap solution", "Baking soda solution", "Pure water"]'::jsonb, 0, 'Lemon juice contains citric acid.'),
  ('Chemistry', 'Acids and bases', 'Grade 9', 'medium'::public.question_difficulty, 'What is the pH of a neutral solution such as pure water?', '["0", "7", "14", "1"]'::jsonb, 1, 'pH 7 is neutral; below 7 is acidic and above 7 is alkaline.'),
  ('Chemistry', 'Acids and bases', 'Grade 9', 'medium'::public.question_difficulty, 'Blue litmus paper turns red in which kind of solution?', '["Acidic", "Alkaline", "Neutral", "Salty"]'::jsonb, 0, 'Acids turn blue litmus paper red.'),
  ('Chemistry', 'Acids and bases', 'Grade 10', 'hard'::public.question_difficulty, 'Which products form when an acid reacts with an alkali?', '["Salt and water", "Salt and hydrogen", "Water and oxygen", "Acid and base"]'::jsonb, 0, 'Neutralisation: acid + alkali gives a salt and water.'),
  ('Physics', 'Motion and forces', 'Grade 9', 'easy'::public.question_difficulty, 'What is the SI unit of force?', '["Joule", "Newton", "Watt", "Pascal"]'::jsonb, 1, 'Force is measured in newtons (N).'),
  ('Physics', 'Motion and forces', 'Grade 9', 'easy'::public.question_difficulty, 'Speed is calculated using which formula?', '["distance × time", "distance ÷ time", "time ÷ distance", "mass ÷ time"]'::jsonb, 1, 'Speed = distance ÷ time.'),
  ('Physics', 'Motion and forces', 'Grade 9', 'medium'::public.question_difficulty, 'A car travels 150 km in 3 hours. What is its average speed?', '["50 km/h", "450 km/h", "153 km/h", "30 km/h"]'::jsonb, 0, '150 ÷ 3 = 50 km/h.'),
  ('Physics', 'Motion and forces', 'Grade 9', 'medium'::public.question_difficulty, 'Which force slows down a box sliding across a rough floor?', '["Gravity", "Friction", "Magnetism", "Upthrust"]'::jsonb, 1, 'Friction acts against motion between surfaces.'),
  ('Physics', 'Motion and forces', 'Grade 10', 'hard'::public.question_difficulty, 'A force of 20 N acts on a mass of 4 kg. What is the acceleration? (F = m × a)', '["5 m/s²", "80 m/s²", "16 m/s²", "0.2 m/s²"]'::jsonb, 0, 'a = F ÷ m = 20 ÷ 4 = 5 m/s².'),
  ('Physics', 'Electricity', 'Grade 10', 'easy'::public.question_difficulty, 'What is the unit of electric current?', '["Volt", "Ampere", "Ohm", "Watt"]'::jsonb, 1, 'Current is measured in amperes (amps).'),
  ('Physics', 'Electricity', 'Grade 10', 'medium'::public.question_difficulty, 'Which of these is a good electrical conductor?', '["Copper", "Rubber", "Plastic", "Glass"]'::jsonb, 0, 'Metals such as copper let electric current flow easily.'),
  ('Physics', 'Electricity', 'Grade 10', 'medium'::public.question_difficulty, 'Which equation is Ohm''s law?', '["V = I × R", "V = I ÷ R", "V = I + R", "V = R ÷ I"]'::jsonb, 0, 'Voltage = current × resistance.'),
  ('Physics', 'Electricity', 'Grade 11', 'hard'::public.question_difficulty, 'A 12 V battery drives a current of 3 A through a resistor. What is the resistance?', '["4 Ω", "36 Ω", "0.25 Ω", "9 Ω"]'::jsonb, 0, 'R = V ÷ I = 12 ÷ 3 = 4 Ω.'),
  ('Geography', 'Rivers and lakes', 'Grade 7', 'easy'::public.question_difficulty, 'Which is the largest lake in Africa by area?', '["Lake Victoria", "Lake Tanganyika", "Lake Turkana", "Lake Nakuru"]'::jsonb, 0, 'Lake Victoria is the largest lake in Africa by surface area.'),
  ('Geography', 'Rivers and lakes', 'Grade 7', 'easy'::public.question_difficulty, 'Which river is generally considered the longest in Africa?', '["Congo", "Nile", "Niger", "Zambezi"]'::jsonb, 1, 'The Nile is usually named as Africa''s longest river.'),
  ('Geography', 'Rivers and lakes', 'Grade 7', 'medium'::public.question_difficulty, 'Which of these countries shares Lake Victoria with Kenya?', '["Uganda", "Ethiopia", "Somalia", "Rwanda"]'::jsonb, 0, 'Lake Victoria is shared by Kenya, Uganda and Tanzania.'),
  ('Geography', 'Rivers and lakes', 'Grade 7', 'medium'::public.question_difficulty, 'Mount Kilimanjaro, the highest mountain in Africa, is in which country?', '["Kenya", "Tanzania", "Uganda", "Ethiopia"]'::jsonb, 1, 'Kilimanjaro is in northern Tanzania.'),
  ('Geography', 'Rivers and lakes', 'Grade 7', 'medium'::public.question_difficulty, 'Which ocean borders Kenya to the east?', '["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"]'::jsonb, 1, 'Kenya''s coast is on the Indian Ocean.'),
  ('Geography', 'Map skills', 'Grade 6', 'easy'::public.question_difficulty, 'Which instrument is used to find direction?', '["Compass", "Thermometer", "Barometer", "Ruler"]'::jsonb, 0, 'A compass needle points north.'),
  ('Geography', 'Map skills', 'Grade 7', 'medium'::public.question_difficulty, 'Lines of latitude run in which direction on a map?', '["North to south", "East to west", "Diagonally", "They have no direction"]'::jsonb, 1, 'Lines of latitude are parallel and run east to west.'),
  ('Geography', 'Map skills', 'Grade 7', 'medium'::public.question_difficulty, 'What is the latitude of the Equator?', '["0°", "90°", "23.5°", "180°"]'::jsonb, 0, 'The Equator is at 0 degrees latitude.'),
  ('English', 'Grammar', 'Grade 6', 'easy'::public.question_difficulty, 'Which word is a noun in: "The happy dog ran quickly."?', '["happy", "dog", "ran", "quickly"]'::jsonb, 1, 'A noun names a person, place or thing. "Dog" is the noun.'),
  ('English', 'Grammar', 'Grade 6', 'easy'::public.question_difficulty, 'Choose the correct word: "She ___ to school every day."', '["go", "goes", "going", "gone"]'::jsonb, 1, 'With "she" in the present tense we use "goes".'),
  ('English', 'Grammar', 'Grade 7', 'medium'::public.question_difficulty, 'Which sentence is in the past tense?', '["I eat lunch.", "I am eating lunch.", "I ate lunch.", "I will eat lunch."]'::jsonb, 2, '"Ate" is the past tense of "eat".'),
  ('English', 'Grammar', 'Grade 7', 'medium'::public.question_difficulty, 'Which word is the adverb in: "He spoke softly."?', '["He", "spoke", "softly", "None of them"]'::jsonb, 2, 'An adverb tells how something is done. "Softly" tells how he spoke.'),
  ('English', 'Grammar', 'Grade 8', 'hard'::public.question_difficulty, 'Choose the correct sentence.', '["Their going to the market.", "They''re going to the market.", "There going to the market.", "Thier going to the market."]'::jsonb, 1, '"They''re" means "they are". "Their" shows ownership and "there" shows place.'),
  ('English', 'Vocabulary', 'Grade 6', 'easy'::public.question_difficulty, 'What is the opposite of "ancient"?', '["Old", "Modern", "Broken", "Large"]'::jsonb, 1, '"Ancient" means very old, so the opposite is "modern".'),
  ('English', 'Vocabulary', 'Grade 7', 'medium'::public.question_difficulty, 'Which word means the same as "rapid"?', '["Slow", "Quick", "Heavy", "Quiet"]'::jsonb, 1, '"Rapid" and "quick" both mean fast.'),
  ('English', 'Vocabulary', 'Grade 8', 'medium'::public.question_difficulty, '"Benevolent" most nearly means:', '["Kind", "Angry", "Lazy", "Clever"]'::jsonb, 0, 'A benevolent person is kind and wants to do good.'),
  ('Kiswahili', 'Sarufi', 'Grade 6', 'easy'::public.question_difficulty, 'Neno "kitabu" ni aina gani ya neno?', '["Nomino", "Kitenzi", "Kivumishi", "Kielezi"]'::jsonb, 0, '"Kitabu" ni jina la kitu, kwa hiyo ni nomino.'),
  ('Kiswahili', 'Sarufi', 'Grade 6', 'easy'::public.question_difficulty, 'Neno "kula" ni aina gani ya neno?', '["Nomino", "Kitenzi", "Kivumishi", "Kiwakilishi"]'::jsonb, 1, '"Kula" ni tendo, kwa hiyo ni kitenzi.'),
  ('Kiswahili', 'Sarufi', 'Grade 7', 'easy'::public.question_difficulty, 'Wingi wa "kitabu" ni upi?', '["Kitabu", "Vitabu", "Mitabu", "Bitabu"]'::jsonb, 1, 'Wingi wa ki- ni vi-, kwa hiyo "vitabu".'),
  ('Kiswahili', 'Sarufi', 'Grade 7', 'medium'::public.question_difficulty, 'Ni neno gani ni kivumishi katika sentensi: "Mtoto mrefu anacheza"?', '["Mtoto", "mrefu", "anacheza", "Hakuna"]'::jsonb, 1, 'Kivumishi huelezea nomino. "Mrefu" huelezea mtoto.'),
  ('Computer Studies', 'Hardware and software', 'Grade 7', 'easy'::public.question_difficulty, 'Which part of a computer is often called its "brain"?', '["Monitor", "CPU", "Keyboard", "Mouse"]'::jsonb, 1, 'The CPU (central processing unit) carries out instructions.'),
  ('Computer Studies', 'Hardware and software', 'Grade 7', 'easy'::public.question_difficulty, 'Which of these is an input device?', '["Printer", "Monitor", "Keyboard", "Speaker"]'::jsonb, 2, 'A keyboard sends information into the computer.'),
  ('Computer Studies', 'Hardware and software', 'Grade 8', 'medium'::public.question_difficulty, 'Which memory loses its contents when the computer is switched off?', '["RAM", "Hard disk", "SSD", "USB flash drive"]'::jsonb, 0, 'RAM is temporary working memory.'),
  ('Computer Studies', 'Hardware and software', 'Grade 8', 'medium'::public.question_difficulty, 'Which of these is an operating system?', '["Windows", "Google Chrome", "Microsoft Word", "Calculator"]'::jsonb, 0, 'Windows manages the computer and runs other programs.'),
  ('Computer Studies', 'Spreadsheets', 'Grade 8', 'easy'::public.question_difficulty, 'In a spreadsheet, what is the box where a row and a column meet called?', '["Cell", "Table", "Sheet", "Range"]'::jsonb, 0, 'Each box in a spreadsheet is a cell.'),
  ('Computer Studies', 'Spreadsheets', 'Grade 8', 'medium'::public.question_difficulty, 'Which formula adds the values in cells A1 to A5?', '["=SUM(A1:A5)", "=ADD(A1,A5)", "=A1+A5", "=TOTAL(A1-A5)"]'::jsonb, 0, 'SUM(A1:A5) adds every cell from A1 down to A5.'),
  ('Computer Studies', 'Spreadsheets', 'Grade 8', 'hard'::public.question_difficulty, 'If A1 = 4 and B1 = 5, what does =A1*B1 return?', '["9", "20", "45", "1"]'::jsonb, 1, 'The * sign multiplies: 4 × 5 = 20.')
on conflict (prompt) do nothing;
