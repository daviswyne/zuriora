-- Phase 13: trust and safety.
--  A) Under-18 students cannot message anyone until a teacher or school confirms them.
--  B) A school (institution account) can vouch for a teacher who names that school.
--  C) Teachers whose confirmed email is on an approved school domain are approved automatically.

-- ---------------------------------------------------------------- A) under-18 confirmation
alter table public.profiles
  add column if not exists is_minor boolean not null default false,
  add column if not exists messaging_confirmed_at timestamptz,
  add column if not exists messaging_confirmed_by uuid references public.profiles (id) on delete set null;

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
  minor_in boolean := coalesce(new.raw_user_meta_data ->> 'under18', '') = 'true';
begin
  if char_length(display_name) < 2 then
    display_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New user');
  end if;
  if char_length(display_name) < 2 then
    display_name := 'New user';
  end if;

  insert into public.profiles (id, role, full_name, is_minor)
  values (new.id, 'student', left(display_name, 100), minor_in);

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

-- Nobody who is an unconfirmed minor can start or continue a conversation.
create or replace function public._has_relationship(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a <> b
    and not exists (select 1 from public.profiles p
                     where p.id in (a, b) and p.is_minor and p.messaging_confirmed_at is null)
    and (
    exists (select 1 from public.class_members cm join public.classes c on c.id = cm.class_id
             where (c.teacher_id = a and cm.student_id = b) or (c.teacher_id = b and cm.student_id = a))
    or exists (select 1 from public.institutions i join public.memberships m on m.institution_id = i.id
                where m.status = 'active'
                  and ((i.owner_id = a and m.user_id = b) or (i.owner_id = b and m.user_id = a)))
    or exists (select 1 from public.memberships m1 join public.memberships m2 on m2.institution_id = m1.institution_id
                where m1.user_id = a and m2.user_id = b
                  and m1.role = 'teacher' and m2.role = 'teacher' and m1.status = 'active' and m2.status = 'active')
  );
$$;
revoke all on function public._has_relationship(uuid, uuid) from public, anon, authenticated;

-- Who can confirm a minor: their teacher (student is in one of their classes), the school owner
-- (student is an active member), or an administrator.
create or replace function public._can_confirm_minor(p_actor uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.class_members cm join public.classes c on c.id = cm.class_id
                  where c.teacher_id = p_actor and cm.student_id = p_student)
      or exists (select 1 from public.institutions i join public.memberships m on m.institution_id = i.id
                  where i.owner_id = p_actor and m.user_id = p_student and m.status = 'active');
$$;
revoke all on function public._can_confirm_minor(uuid, uuid) from public, anon, authenticated;

create or replace function public.minors_awaiting_confirmation()
returns table (student_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name
    from public.profiles p
   where p.is_minor and p.messaging_confirmed_at is null and p.role = 'student'
     and auth.uid() is not null
     and public._can_confirm_minor(auth.uid(), p.id)
   order by p.full_name
   limit 200;
$$;

create or replace function public.confirm_minor_messaging(p_student uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_student is null or p_student = uid then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.profiles where id = p_student and is_minor and role = 'student') then
    raise exception 'NOT_FOUND';
  end if;
  if not public._can_confirm_minor(uid, p_student) then raise exception 'NOT_ALLOWED'; end if;
  update public.profiles
     set messaging_confirmed_at = now(), messaging_confirmed_by = uid
   where id = p_student and messaging_confirmed_at is null;
end;
$$;

create or replace function public.my_messaging_status()
returns table (is_minor boolean, confirmed boolean)
language sql stable security definer set search_path = public as $$
  select p.is_minor, (p.messaging_confirmed_at is not null) from public.profiles p where p.id = auth.uid();
$$;

revoke all on function public.minors_awaiting_confirmation() from public, anon;
revoke all on function public.confirm_minor_messaging(uuid) from public, anon;
revoke all on function public.my_messaging_status() from public, anon;
grant execute on function public.minors_awaiting_confirmation() to authenticated;
grant execute on function public.confirm_minor_messaging(uuid) to authenticated;
grant execute on function public.my_messaging_status() to authenticated;

-- ---------------------------------------------------------------- B) a school vouches for a teacher
alter table public.role_requests
  add column if not exists vouched_by uuid references public.profiles (id) on delete set null,
  add column if not exists vouched_at timestamptz;

create or replace function public.institution_list_teacher_requests()
returns table (id uuid, full_name text, note text, created_at timestamptz, vouched boolean)
language sql stable security definer set search_path = public as $$
  select r.id, p.full_name, r.note, r.created_at, (r.vouched_by is not null)
    from public.role_requests r
    join public.profiles p on p.id = r.user_id
    join public.institutions i on i.owner_id = auth.uid()
   where auth.uid() is not null
     and public.current_user_role() = 'institution'
     and r.status = 'pending' and r.requested_role = 'teacher'
     and lower(trim(r.organisation)) = lower(trim(i.name))
   order by r.created_at
   limit 100;
$$;

create or replace function public.vouch_teacher_request(p_request uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inst_name text; req public.role_requests%rowtype;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if public.current_user_role() <> 'institution' then raise exception 'WRONG_ROLE'; end if;
  select name into inst_name from public.institutions where owner_id = uid;
  if inst_name is null then raise exception 'NOT_ALLOWED'; end if;
  select * into req from public.role_requests where id = p_request for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if req.status <> 'pending' or req.requested_role <> 'teacher' then raise exception 'WRONG_STATUS'; end if;
  if lower(trim(req.organisation)) <> lower(trim(inst_name)) then raise exception 'NOT_ALLOWED'; end if;
  update public.role_requests set vouched_by = uid, vouched_at = now() where id = p_request;
end;
$$;
revoke all on function public.institution_list_teacher_requests() from public, anon;
revoke all on function public.vouch_teacher_request(uuid) from public, anon;
grant execute on function public.institution_list_teacher_requests() to authenticated;
grant execute on function public.vouch_teacher_request(uuid) to authenticated;

-- ---------------------------------------------------------------- C) approved school email domains
create table if not exists public.school_domains (
  domain     text primary key check (domain = lower(domain) and domain ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$'
                                   and char_length(domain) <= 100),
  note       text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.school_domains enable row level security;
revoke all on public.school_domains from anon, authenticated;

create or replace function public.admin_add_school_domain(p_domain text, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare d text := lower(trim(coalesce(p_domain, '')));
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  d := regexp_replace(d, '^.*@', '');
  if d in ('gmail.com','googlemail.com','yahoo.com','ymail.com','outlook.com','hotmail.com','live.com','msn.com',
           'icloud.com','me.com','aol.com','proton.me','protonmail.com','mail.com','gmx.com','zoho.com','yandex.com') then
    raise exception 'PUBLIC_DOMAIN';
  end if;
  if d !~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$' or char_length(d) > 100 then raise exception 'INVALID_INPUT'; end if;
  insert into public.school_domains (domain, note, created_by)
  values (d, left(nullif(trim(coalesce(p_note, '')), ''), 200), auth.uid())
  on conflict (domain) do nothing;
end;
$$;

create or replace function public.admin_remove_school_domain(p_domain text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  delete from public.school_domains where domain = lower(trim(coalesce(p_domain, '')));
end;
$$;

create or replace function public.admin_list_school_domains()
returns table (domain text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query select d.domain, d.note, d.created_at from public.school_domains d order by d.domain;
end;
$$;
revoke all on function public.admin_add_school_domain(text, text) from public, anon;
revoke all on function public.admin_remove_school_domain(text) from public, anon;
revoke all on function public.admin_list_school_domains() from public, anon;
grant execute on function public.admin_add_school_domain(text, text) to authenticated;
grant execute on function public.admin_remove_school_domain(text) to authenticated;
grant execute on function public.admin_list_school_domains() to authenticated;

-- Fires only at the moment an email address is FIRST confirmed (the person clicked the link in their
-- inbox), never at sign-up, so a typed-in address that was never proven can approve nothing.
-- Only the Teacher type can be approved this way.
create or replace function public._auto_approve_teacher()
returns trigger
language plpgsql security definer set search_path = public as $$
declare req public.role_requests%rowtype; dom text;
begin
  if old.email_confirmed_at is not null or new.email_confirmed_at is null or new.email is null then return new; end if;
  dom := lower(split_part(new.email, '@', 2));
  if not exists (select 1 from public.school_domains where domain = dom) then return new; end if;
  select * into req from public.role_requests
   where user_id = new.id and status = 'pending' and requested_role = 'teacher' for update;
  if not found then return new; end if;
  if not exists (select 1 from public.profiles where id = new.id and role = 'student') then return new; end if;
  if exists (select 1 from public.class_members where student_id = new.id)
     or exists (select 1 from public.memberships where user_id = new.id) then return new; end if;
  update public.profiles set role = 'teacher' where id = new.id;
  update public.role_requests
     set status = 'approved', review_note = 'Automatic: confirmed email on approved school domain ' || dom,
         reviewed_at = now()
   where id = req.id;
  return new;
end;
$$;
revoke all on function public._auto_approve_teacher() from public, anon, authenticated;
drop trigger if exists on_auth_email_confirmed on auth.users;
create trigger on_auth_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function public._auto_approve_teacher();

-- The admin queue now also shows who vouched and whether the email domain is approved.
drop function if exists public.admin_list_role_requests();
create or replace function public.admin_list_role_requests()
returns table (id uuid, user_id uuid, full_name text, email text, requested_role public.user_role,
               organisation text, phone text, note text, proof_url text, school_match boolean,
               vouched_by_name text, domain_approved boolean,
               status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
  select r.id, r.user_id, p.full_name, u.email::text, r.requested_role, r.organisation, r.phone, r.note, r.proof_url,
         exists (select 1 from public.institutions i where lower(trim(i.name)) = lower(trim(r.organisation))),
         (select i2.name from public.institutions i2 where i2.owner_id = r.vouched_by),
         exists (select 1 from public.school_domains d where d.domain = lower(split_part(coalesce(u.email::text, ''), '@', 2))),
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
