-- Phase 12: make account requests easier to check.
--  * an applicant can add a link to proof (school website, staff page, letter in a shared folder)
--  * the admin queue shows whether the school name matches an institution already on Zuriora
--  * approving now needs a short "how I checked" note, kept for your records

alter table public.role_requests add column if not exists proof_url text
  check (proof_url is null or (char_length(proof_url) between 10 and 300 and proof_url ~* '^https?://[^\s]+$'));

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
  proof_in text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'proof_url', '')), '');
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
    insert into public.role_requests (user_id, requested_role, organisation, phone, note, proof_url)
    values (
      new.id, requested::public.user_role, org,
      case when phone_in is not null and char_length(phone_in) between 7 and 30 then phone_in end,
      case when note_in is not null then left(note_in, 500) end,
      case when proof_in is not null and char_length(proof_in) between 10 and 300 and proof_in ~* '^https?://[^\s]+$' then proof_in end
    );
  end if;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop function if exists public.request_role(text, text, text, text);
create or replace function public.request_role(p_role text, p_organisation text, p_phone text, p_note text, p_proof text default null)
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
  pr text := nullif(trim(coalesce(p_proof, '')), '');
  rid uuid;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select role into current_role_now from public.profiles where id = uid;
  if current_role_now is distinct from 'student' then raise exception 'WRONG_ROLE'; end if;
  if p_role is null or p_role not in ('teacher', 'institution', 'publisher') then raise exception 'INVALID_INPUT'; end if;
  if char_length(org) < 2 or char_length(org) > 150 then raise exception 'INVALID_INPUT'; end if;
  if ph is not null and char_length(ph) not between 7 and 30 then raise exception 'INVALID_INPUT'; end if;
  if nt is not null and char_length(nt) > 500 then raise exception 'INVALID_INPUT'; end if;
  if pr is not null and not (char_length(pr) between 10 and 300 and pr ~* '^https?://[^\s]+$') then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from public.role_requests where user_id = uid and status = 'pending') then
    raise exception 'ALREADY_PENDING';
  end if;
  if (select count(*) from public.role_requests where user_id = uid and created_at > now() - interval '30 days') >= 5 then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.role_requests (user_id, requested_role, organisation, phone, note, proof_url)
  values (uid, p_role::public.user_role, org, ph, nt, pr)
  returning id into rid;
  return rid;
end;
$$;
revoke all on function public.request_role(text, text, text, text, text) from public, anon;
grant execute on function public.request_role(text, text, text, text, text) to authenticated;

drop function if exists public.admin_list_role_requests();
create or replace function public.admin_list_role_requests()
returns table (id uuid, user_id uuid, full_name text, email text, requested_role public.user_role,
               organisation text, phone text, note text, proof_url text, school_match boolean,
               status text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
  select r.id, r.user_id, p.full_name, u.email::text, r.requested_role, r.organisation, r.phone, r.note, r.proof_url,
         exists (select 1 from public.institutions i where lower(trim(i.name)) = lower(trim(r.organisation))),
         r.status, r.created_at
    from public.role_requests r
    join public.profiles p on p.id = r.user_id
    left join auth.users u on u.id = r.user_id
   where r.status = 'pending'
   order by r.created_at asc
   limit 100;
end;
$$;
revoke all on function public.admin_list_role_requests() from public, anon;
grant execute on function public.admin_list_role_requests() to authenticated;

-- Approving also needs a note now: how you checked.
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
  if note_in is null then raise exception 'NOTE_REQUIRED'; end if;

  if p_approve is true then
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
revoke all on function public.admin_review_role_request(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_role_request(uuid, boolean, text) to authenticated;
