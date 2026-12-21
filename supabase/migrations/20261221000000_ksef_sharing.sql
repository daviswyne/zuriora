-- Projects are private to their owner until the owner shares them with their class teacher.
-- Students no longer score their own projects: only the class teacher writes scores.

alter table public.ksef_projects add column if not exists shared_with_teacher boolean not null default false;

create or replace function public._ksef_can_review(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ksef_projects k
      join public.class_members cm on cm.student_id = k.owner_id
      join public.classes c on c.id = cm.class_id
     where k.id = p_project and k.shared_with_teacher and c.teacher_id = auth.uid()
       and exists (select 1 from public.profiles t where t.id = auth.uid() and t.role = 'teacher'));
$$;

-- The owner turns sharing on or off. Returns the new setting.
create or replace function public.set_ksef_sharing(p_project uuid, p_shared boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); new_value boolean := coalesce(p_shared, false);
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from public.ksef_projects where id = p_project and owner_id = uid) then raise exception 'NOT_FOUND'; end if;
  update public.ksef_projects set shared_with_teacher = new_value where id = p_project;
  return new_value;
end;
$$;
revoke all on function public.set_ksef_sharing(uuid, boolean) from public, anon;
grant execute on function public.set_ksef_sharing(uuid, boolean) to authenticated;

-- Only the class teacher can write a score now. Self-scores are refused.
create or replace function public.save_ksef_scores(p_project uuid, p_kind text, p_scores jsonb, p_feedback text) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); kv record; total int := 0; fb text := nullif(trim(coalesce(p_feedback, '')), '');
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind is distinct from 'teacher' then raise exception 'NOT_ALLOWED'; end if;
  if jsonb_typeof(coalesce(p_scores, 'null'::jsonb)) <> 'object' then raise exception 'INVALID_INPUT'; end if;
  if not public._ksef_can_review(p_project) then raise exception 'NOT_ALLOWED'; end if;
  if fb is not null and char_length(fb) > 1500 then raise exception 'INVALID_INPUT'; end if;
  for kv in select key, value from jsonb_each(p_scores) loop
    if jsonb_typeof(kv.value) <> 'number' or (kv.value #>> '{}') !~ '^[0-9]+$' then raise exception 'INVALID_INPUT'; end if;
    if not exists (select 1 from public.ksef_rubric r where r.key = kv.key and (kv.value #>> '{}')::int <= r.max_points) then raise exception 'INVALID_INPUT'; end if;
    total := total + (kv.value #>> '{}')::int;
  end loop;
  insert into public.ksef_scores (project_id, kind, scorer_id, scores, total, feedback)
  values (p_project, 'teacher', uid, p_scores, total, fb)
  on conflict (project_id, kind) do update
    set scorer_id = excluded.scorer_id, scores = excluded.scores, total = excluded.total, feedback = excluded.feedback, updated_at = now();
  return total;
end;
$$;
