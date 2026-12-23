-- Institutions list their grades and streams (for example Grade 10, stream G)
-- and assign a class teacher to each stream and a grade coordinator to each grade.
-- Teachers accept or decline a stream assignment. Writes go only through the
-- functions below, so the rules cannot be skipped.

create table public.school_streams (
  id             uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  grade_name     text not null check (char_length(grade_name) between 1 and 30),
  stream_name    text not null check (char_length(stream_name) between 1 and 30),
  created_at     timestamptz not null default now(),
  unique (institution_id, grade_name, stream_name)
);
create index school_streams_institution_idx on public.school_streams (institution_id);

create table public.stream_teachers (
  stream_id   uuid not null references public.school_streams (id) on delete cascade,
  teacher_id  uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('class_teacher', 'subject_teacher')),
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  assigned_at timestamptz not null default now(),
  primary key (stream_id, teacher_id, role)
);
-- One class teacher per stream.
create unique index stream_one_class_teacher on public.stream_teachers (stream_id) where role = 'class_teacher';
create index stream_teachers_teacher_idx on public.stream_teachers (teacher_id);

create table public.grade_coordinators (
  institution_id uuid not null references public.institutions (id) on delete cascade,
  grade_name     text not null check (char_length(grade_name) between 1 and 30),
  teacher_id     uuid not null references public.profiles (id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending', 'accepted')),
  assigned_at    timestamptz not null default now(),
  primary key (institution_id, grade_name)
);
create index grade_coordinators_teacher_idx on public.grade_coordinators (teacher_id);

alter table public.school_streams enable row level security;
alter table public.stream_teachers enable row level security;
alter table public.grade_coordinators enable row level security;

-- The owner and anyone at the school see its streams; nobody writes them directly.
create policy school_streams_select on public.school_streams for select to authenticated
  using (public.is_institution_owner(institution_id) or public.is_member(institution_id));
-- The owner and the teacher themselves see an assignment.
create policy stream_teachers_select on public.stream_teachers for select to authenticated
  using (teacher_id = auth.uid()
         or exists (select 1 from public.school_streams s
                    where s.id = stream_id and public.is_institution_owner(s.institution_id)));
create policy grade_coordinators_select on public.grade_coordinators for select to authenticated
  using (teacher_id = auth.uid() or public.is_institution_owner(institution_id));

grant select on public.school_streams, public.stream_teachers, public.grade_coordinators to authenticated;

-- Owner creates a stream under a grade.
create or replace function public.create_school_stream(p_institution uuid, p_grade text, p_stream text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g text := nullif(trim(coalesce(p_grade, '')), ''); s text := nullif(trim(coalesce(p_stream, '')), ''); new_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.is_institution_owner(p_institution) then raise exception 'NOT_ALLOWED'; end if;
  if g is null or s is null or char_length(g) > 30 or char_length(s) > 30 then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from public.school_streams where institution_id = p_institution and grade_name = g and stream_name = s) then
    raise exception 'ALREADY_EXISTS';
  end if;
  insert into public.school_streams (institution_id, grade_name, stream_name)
  values (p_institution, g, s) returning id into new_id;
  return new_id;
end;
$$;

-- Owner assigns a teacher as class teacher. A new assignment replaces the old class teacher.
-- The teacher must be an active teacher at the same institution.
create or replace function public.assign_class_teacher(p_stream uuid, p_teacher uuid)
returns void language plpgsql security definer set search_path = public as $$
declare inst uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select institution_id into inst from public.school_streams where id = p_stream;
  if inst is null or not public.is_institution_owner(inst) then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.memberships m
                  where m.institution_id = inst and m.user_id = p_teacher and m.role = 'teacher' and m.status = 'active') then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.stream_teachers where stream_id = p_stream and role = 'class_teacher';
  insert into public.stream_teachers (stream_id, teacher_id, role, status)
  values (p_stream, p_teacher, 'class_teacher', 'pending');
end;
$$;

-- Owner assigns a grade coordinator for a grade. A new assignment replaces the old one.
create or replace function public.assign_grade_coordinator(p_institution uuid, p_grade text, p_teacher uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g text := nullif(trim(coalesce(p_grade, '')), '');
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.is_institution_owner(p_institution) then raise exception 'NOT_ALLOWED'; end if;
  if g is null or char_length(g) > 30 then raise exception 'INVALID_INPUT'; end if;
  if not exists (select 1 from public.memberships m
                  where m.institution_id = p_institution and m.user_id = p_teacher and m.role = 'teacher' and m.status = 'active') then
    raise exception 'NOT_ALLOWED';
  end if;
  insert into public.grade_coordinators (institution_id, grade_name, teacher_id, status)
  values (p_institution, g, p_teacher, 'pending')
  on conflict (institution_id, grade_name) do update
    set teacher_id = excluded.teacher_id, status = 'pending', assigned_at = now();
end;
$$;

-- The assigned teacher accepts or declines their own stream assignment.
create or replace function public.respond_to_stream_assignment(p_stream uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.stream_teachers where stream_id = p_stream and teacher_id = auth.uid()) then
    raise exception 'NOT_FOUND';
  end if;
  if coalesce(p_accept, false) then
    update public.stream_teachers set status = 'accepted' where stream_id = p_stream and teacher_id = auth.uid();
    return 'accepted';
  end if;
  delete from public.stream_teachers where stream_id = p_stream and teacher_id = auth.uid();
  return 'declined';
end;
$$;

-- The caller's own stream assignments.
create or replace function public.my_stream_assignments()
returns table (stream_id uuid, institution_id uuid, grade_name text, stream_name text, role text, status text)
language sql stable security definer set search_path = public as $$
  select s.id, s.institution_id, s.grade_name, s.stream_name, st.role, st.status
    from public.stream_teachers st
    join public.school_streams s on s.id = st.stream_id
   where st.teacher_id = auth.uid()
   order by s.grade_name, s.stream_name;
$$;

revoke all on function public.create_school_stream(uuid, text, text) from public, anon;
revoke all on function public.assign_class_teacher(uuid, uuid) from public, anon;
revoke all on function public.assign_grade_coordinator(uuid, text, uuid) from public, anon;
revoke all on function public.respond_to_stream_assignment(uuid, boolean) from public, anon;
revoke all on function public.my_stream_assignments() from public, anon;
grant execute on function public.create_school_stream(uuid, text, text) to authenticated;
grant execute on function public.assign_class_teacher(uuid, uuid) to authenticated;
grant execute on function public.assign_grade_coordinator(uuid, text, uuid) to authenticated;
grant execute on function public.respond_to_stream_assignment(uuid, boolean) to authenticated;
grant execute on function public.my_stream_assignments() to authenticated;
