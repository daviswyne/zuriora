-- Phase 10: nobody can choose a Teacher, Institution or Publisher account for themselves.
--
-- Before: sign-up copied the account type the person asked for. Anyone could make themselves
-- a teacher (and so create "teacher" quizzes that earn points, or see class tools) just by
-- sending role = 'teacher' to the sign-up service, even if the web form hid the choice.
--
-- Now: every new account starts as a student. Asking for another type only creates a REQUEST
-- with the person's school or organisation. An administrator reads it and approves or rejects.
-- Only the database function below can change a role, and only for an administrator.

create table if not exists public.role_requests (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  requested_role public.user_role not null check (requested_role in ('teacher', 'institution', 'publisher')),
  organisation   text not null check (char_length(organisation) between 2 and 150),
  phone          text check (phone is null or char_length(phone) between 7 and 30),
  note           text check (note is null or char_length(note) <= 500),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note    text check (review_note is null or char_length(review_note) <= 300),
  reviewed_by    uuid references public.profiles (id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now()
);

-- One open request per person.
create unique index if not exists role_requests_one_pending on public.role_requests (user_id) where status = 'pending';
create index if not exists role_requests_status_idx on public.role_requests (status, created_at);

alter table public.role_requests enable row level security;
revoke all on public.role_requests from anon, authenticated;
grant select on public.role_requests to authenticated;

-- People see their own requests; administrators see all. Nobody writes directly:
-- requests are created and reviewed only through the functions below.
create policy role_requests_select_own on public.role_requests
  for select to authenticated using (user_id = auth.uid());
create policy role_requests_select_admin on public.role_requests
  for select to authenticated using (public.is_admin());

-- Sign-up: ALWAYS a student. A requested type becomes a pending request, never a role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text := coalesce(new.raw_user_meta_data ->> 'role', 'student');
  display_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  org text := trim(coalesce(new.raw_user_meta_data ->> 'organisation', ''));
  phone_in text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'phone', '')), '');
  note_in text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'note', '')), '');
begin
  if char_length(display_name) < 2 then
    display_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New user');
  end if;
  if char_length(display_name) < 2 then
    display_name := 'New user';
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, 'student', left(display_name, 100));

  if requested in ('teacher', 'institution', 'publisher') and char_length(org) between 2 and 150 then
    insert into public.role_requests (user_id, requested_role, organisation, phone, note)
    values (
      new.id, requested::public.user_role, org,
      case when phone_in is not null and char_length(phone_in) between 7 and 30 then phone_in end,
      case when note_in is not null then left(note_in, 500) end
    );
  end if;
  return new;
end;
$$;

-- A signed-in student asks for another account type.
create or replace function public.request_role(p_role text, p_organisation text, p_phone text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_role_now public.user_role;
  org text := trim(coalesce(p_organisation, ''));
  ph text := nullif(trim(coalesce(p_phone, '')), '');
  nt text := nullif(trim(coalesce(p_note, '')), '');
  rid uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select role into current_role_now from public.profiles where id = uid;
  if current_role_now is distinct from 'student' then raise exception 'WRONG_ROLE'; end if;
  if p_role is null or p_role not in ('teacher', 'institution', 'publisher') then raise exception 'INVALID_INPUT'; end if;
  if char_length(org) < 2 or char_length(org) > 150 then raise exception 'INVALID_INPUT'; end if;
  if ph is not null and char_length(ph) not between 7 and 30 then raise exception 'INVALID_INPUT'; end if;
  if nt is not null and char_length(nt) > 500 then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from public.role_requests where user_id = uid and status = 'pending') then
    raise exception 'ALREADY_PENDING';
  end if;
  if (select count(*) from public.role_requests where user_id = uid and created_at > now() - interval '30 days') >= 5 then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.role_requests (user_id, requested_role, organisation, phone, note)
  values (uid, p_role::public.user_role, org, ph, nt)
  returning id into rid;
  return rid;
end;
$$;

-- Administrator: the queue, oldest first.
create or replace function public.admin_list_role_requests()
returns table (id uuid, user_id uuid, full_name text, email text, requested_role public.user_role,
               organisation text, phone text, note text, status text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
  select r.id, r.user_id, p.full_name, u.email::text, r.requested_role, r.organisation, r.phone, r.note, r.status, r.created_at
    from public.role_requests r
    join public.profiles p on p.id = r.user_id
    left join auth.users u on u.id = r.user_id
   where r.status = 'pending'
   order by r.created_at asc
   limit 100;
end;
$$;

-- Administrator: approve (changes the role) or reject.
create or replace function public.admin_review_role_request(p_request uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  req public.role_requests%rowtype;
  note_in text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if note_in is not null and char_length(note_in) > 300 then raise exception 'NOTE_TOO_LONG'; end if;
  select * into req from public.role_requests where id = p_request for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if req.status <> 'pending' then raise exception 'WRONG_STATUS'; end if;
  if req.user_id = auth.uid() then raise exception 'NOT_ALLOWED'; end if;
  if p_approve is not true and note_in is null then raise exception 'NOTE_REQUIRED'; end if;

  if p_approve is true then
    -- Someone already placed in classes or an institution as a student must be moved out first,
    -- so a person is never a student and a teacher in the same school at once.
    if not exists (select 1 from public.profiles where id = req.user_id and role = 'student') then
      raise exception 'WRONG_STATUS';
    end if;
    if exists (select 1 from public.class_members where student_id = req.user_id)
       or exists (select 1 from public.memberships where user_id = req.user_id) then
      raise exception 'HAS_STUDENT_LINKS';
    end if;
    update public.profiles set role = req.requested_role where id = req.user_id;
  end if;

  update public.role_requests
     set status = case when p_approve is true then 'approved' else 'rejected' end,
         review_note = note_in, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_request;
end;
$$;

revoke all on function public.request_role(text, text, text, text) from public, anon;
revoke all on function public.admin_list_role_requests() from public, anon;
revoke all on function public.admin_review_role_request(uuid, boolean, text) from public, anon;
grant execute on function public.request_role(text, text, text, text) to authenticated;
grant execute on function public.admin_list_role_requests() to authenticated;
grant execute on function public.admin_review_role_request(uuid, boolean, text) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
