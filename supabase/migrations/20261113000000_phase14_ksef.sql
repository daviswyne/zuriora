-- Phase 14: KSEF project workspace. A student writes the project report section by section,
-- scores it against the 80-mark score sheet, and a teacher of theirs can read it and score it too.

create table public.ksef_rubric (
  key        text primary key,
  part       text not null check (part in ('A', 'B', 'C')),
  label      text not null,
  max_points int  not null check (max_points between 1 and 10)
);
alter table public.ksef_rubric enable row level security;
revoke all on public.ksef_rubric from anon, authenticated;
grant select on public.ksef_rubric to authenticated;
create policy ksef_rubric_read on public.ksef_rubric for select to authenticated using (true);

insert into public.ksef_rubric (key, part, label, max_points)
select 'A' || g, 'A', 'Written communication ' || g, 2 from generate_series(1, 15) g
union all select 'B' || g, 'B', 'Oral communication ' || g, case when g <= 5 then 1 else 2 end from generate_series(1, 10) g
union all select 'C' || c.n, 'C', 'Scientific thought ' || c.n, c.m
  from (values (1,2),(2,2),(3,3),(4,3),(5,2),(6,3),(7,2),(8,2),(9,7),(10,2),(11,3),(12,2),(13,2)) as c(n, m);

create table public.ksef_projects (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 3 and 150),
  level      text not null check (level in ('jss', 'senior')),
  category   text not null check (char_length(category) between 2 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ksef_projects_owner_idx on public.ksef_projects (owner_id);
create trigger ksef_projects_set_updated_at before update on public.ksef_projects
  for each row execute function public.set_updated_at();

create table public.ksef_sections (
  project_id uuid not null references public.ksef_projects (id) on delete cascade,
  key        text not null check (key in ('cover','declaration','plagiarism','abstract','acknowledgements','ch1','ch2','ch3','ch4','ch5','references')),
  body       text not null default '' check (char_length(body) <= 8000),
  done       boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (project_id, key)
);

create table public.ksef_scores (
  project_id uuid not null references public.ksef_projects (id) on delete cascade,
  kind       text not null check (kind in ('self', 'teacher')),
  scorer_id  uuid not null references public.profiles (id) on delete cascade,
  scores     jsonb not null default '{}'::jsonb,
  total      int not null default 0 check (total between 0 and 80),
  feedback   text check (feedback is null or char_length(feedback) <= 1500),
  updated_at timestamptz not null default now(),
  primary key (project_id, kind)
);

-- A teacher may read (never edit) the project of a student in one of their classes.
create or replace function public._ksef_can_review(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ksef_projects k
      join public.class_members cm on cm.student_id = k.owner_id
      join public.classes c on c.id = cm.class_id
     where k.id = p_project and c.teacher_id = auth.uid()
       and exists (select 1 from public.profiles t where t.id = auth.uid() and t.role = 'teacher'));
$$;
-- Checks only the signed-in caller, so it is safe to let policies call it.
revoke all on function public._ksef_can_review(uuid) from public, anon;
grant execute on function public._ksef_can_review(uuid) to authenticated;

alter table public.ksef_projects enable row level security;
alter table public.ksef_sections enable row level security;
alter table public.ksef_scores enable row level security;
revoke all on public.ksef_projects, public.ksef_sections, public.ksef_scores from anon, authenticated;
grant select on public.ksef_projects, public.ksef_sections, public.ksef_scores to authenticated;
grant delete on public.ksef_projects to authenticated;

create policy ksef_projects_read on public.ksef_projects for select to authenticated
  using (owner_id = auth.uid() or public._ksef_can_review(id));
create policy ksef_projects_delete on public.ksef_projects for delete to authenticated
  using (owner_id = auth.uid());
create policy ksef_sections_read on public.ksef_sections for select to authenticated
  using (exists (select 1 from public.ksef_projects k where k.id = project_id
                  and (k.owner_id = auth.uid() or public._ksef_can_review(k.id))));
create policy ksef_scores_read on public.ksef_scores for select to authenticated
  using (exists (select 1 from public.ksef_projects k where k.id = project_id
                  and (k.owner_id = auth.uid() or public._ksef_can_review(k.id))));

-- All writes go through these functions.
create or replace function public.create_ksef_project(p_title text, p_level text, p_category text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.profiles where id = uid and role = 'student') then raise exception 'NOT_ALLOWED'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 150
     or p_level not in ('jss', 'senior')
     or char_length(trim(coalesce(p_category, ''))) not between 2 and 80 then raise exception 'INVALID_INPUT'; end if;
  if (select count(*) from public.ksef_projects where owner_id = uid) >= 5 then raise exception 'LIMIT'; end if;
  insert into public.ksef_projects (owner_id, title, level, category)
  values (uid, trim(p_title), p_level, trim(p_category)) returning id into pid;
  return pid;
end;
$$;

create or replace function public.save_ksef_section(p_project uuid, p_key text, p_body text, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.ksef_projects where id = p_project and owner_id = uid) then raise exception 'NOT_FOUND'; end if;
  if p_key not in ('cover','declaration','plagiarism','abstract','acknowledgements','ch1','ch2','ch3','ch4','ch5','references')
     or char_length(coalesce(p_body, '')) > 8000 then raise exception 'INVALID_INPUT'; end if;
  insert into public.ksef_sections (project_id, key, body, done)
  values (p_project, p_key, coalesce(p_body, ''), coalesce(p_done, false))
  on conflict (project_id, key) do update set body = excluded.body, done = excluded.done, updated_at = now();
  update public.ksef_projects set updated_at = now() where id = p_project;
end;
$$;

-- kind 'self': the owner. kind 'teacher': a teacher of the student. Unknown keys or too many marks are refused.
create or replace function public.save_ksef_scores(p_project uuid, p_kind text, p_scores jsonb, p_feedback text) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); kv record; total int := 0; fb text := nullif(trim(coalesce(p_feedback, '')), '');
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind not in ('self', 'teacher') or jsonb_typeof(coalesce(p_scores, 'null'::jsonb)) <> 'object' then raise exception 'INVALID_INPUT'; end if;
  if p_kind = 'self' then
    if not exists (select 1 from public.ksef_projects where id = p_project and owner_id = uid) then raise exception 'NOT_FOUND'; end if;
  else
    if not public._ksef_can_review(p_project) then raise exception 'NOT_ALLOWED'; end if;
  end if;
  if fb is not null and char_length(fb) > 1500 then raise exception 'INVALID_INPUT'; end if;
  for kv in select key, value from jsonb_each(p_scores) loop
    if jsonb_typeof(kv.value) <> 'number' or (kv.value #>> '{}') !~ '^[0-9]+$' then raise exception 'INVALID_INPUT'; end if;
    if not exists (select 1 from public.ksef_rubric r where r.key = kv.key and (kv.value #>> '{}')::int <= r.max_points) then raise exception 'INVALID_INPUT'; end if;
    total := total + (kv.value #>> '{}')::int;
  end loop;
  insert into public.ksef_scores (project_id, kind, scorer_id, scores, total, feedback)
  values (p_project, p_kind, uid, p_scores, total, fb)
  on conflict (project_id, kind) do update
    set scorer_id = excluded.scorer_id, scores = excluded.scores, total = excluded.total, feedback = excluded.feedback, updated_at = now();
  return total;
end;
$$;

-- Teacher view: projects of students in the teacher's classes.
create or replace function public.teacher_ksef_projects()
returns table (id uuid, title text, level text, category text, student_name text, updated_at timestamptz, teacher_total int)
language sql stable security definer set search_path = public as $$
  select k.id, k.title, k.level, k.category, p.full_name, k.updated_at,
         (select s.total from public.ksef_scores s where s.project_id = k.id and s.kind = 'teacher')
    from public.ksef_projects k join public.profiles p on p.id = k.owner_id
   where auth.uid() is not null and public._ksef_can_review(k.id)
   order by k.updated_at desc limit 200;
$$;

revoke all on function public.create_ksef_project(text, text, text) from public, anon;
revoke all on function public.save_ksef_section(uuid, text, text, boolean) from public, anon;
revoke all on function public.save_ksef_scores(uuid, text, jsonb, text) from public, anon;
revoke all on function public.teacher_ksef_projects() from public, anon;
grant execute on function public.create_ksef_project(text, text, text) to authenticated;
grant execute on function public.save_ksef_section(uuid, text, text, boolean) to authenticated;
grant execute on function public.save_ksef_scores(uuid, text, jsonb, text) to authenticated;
grant execute on function public.teacher_ksef_projects() to authenticated;
