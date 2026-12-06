-- ============================================================================
-- Zuriora Phase 1: core schema
-- Tables: profiles, institutions, memberships, publishers
--
-- Security model
--   * Row Level Security (RLS) is enabled on every table.
--   * Column-level GRANTs stop users from changing sensitive columns
--     (role, is_admin, verified, join_code, membership role).
--   * Cross-user reads go through small SECURITY DEFINER helper functions so
--     policies never recurse into each other.
--   * Joining an institution happens only through join_institution(), so
--     users can never insert membership rows directly.
-- Apply with the Supabase CLI (supabase db push) or paste into the SQL editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Types
-- ----------------------------------------------------------------------------
create type public.user_role as enum ('student', 'teacher', 'institution', 'publisher');
create type public.membership_role as enum ('student', 'teacher');
create type public.membership_status as enum ('pending', 'active');

-- ----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- profiles: one row per auth user
-- ----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null,
  full_name   text not null check (char_length(full_name) between 2 and 100),
  grade_level text check (grade_level is null or char_length(grade_level) <= 40),
  bio         text check (bio is null or char_length(bio) <= 500),
  country     text check (country is null or char_length(country) <= 60),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- institutions: schools, colleges, training centres (one per institution account)
-- ----------------------------------------------------------------------------
create table public.institutions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null unique references public.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 120),
  type        text not null default 'school'
              check (type in ('school', 'college', 'university', 'training_center', 'other')),
  country     text check (country is null or char_length(country) <= 60),
  description text check (description is null or char_length(description) <= 1000),
  join_code   text not null unique
              default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger institutions_set_updated_at
  before update on public.institutions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- memberships: links students and teachers to institutions
-- ----------------------------------------------------------------------------
create table public.memberships (
  id             uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  role           public.membership_role not null,
  status         public.membership_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (institution_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_institution_id_idx on public.memberships (institution_id);

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- publishers: textbook publisher profiles (one per publisher account)
-- ----------------------------------------------------------------------------
create table public.publishers (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null unique references public.profiles (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 120),
  description   text check (description is null or char_length(description) <= 1000),
  website       text check (website is null or (char_length(website) <= 200 and website ~* '^https?://')),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  verified      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger publishers_set_updated_at
  before update on public.publishers
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so RLS policies cannot recurse)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_institution_owner(p_institution uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.institutions
    where id = p_institution and owner_id = auth.uid()
  );
$$;

-- Is the caller a member (of any status) of the institution?
create or replace function public.is_member(p_institution uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where institution_id = p_institution and user_id = auth.uid()
  );
$$;

-- Is the caller an ACTIVE member with the given role?
create or replace function public.is_active_member(p_institution uuid, p_role public.membership_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where institution_id = p_institution
      and user_id = auth.uid()
      and status = 'active'
      and role = p_role
  );
$$;

-- May the caller read the profile of `target`?
--   1. their own profile
--   2. owners can read people who joined or applied to their institution
--   3. active teachers can read active students of the same institution
create or replace function public.can_view_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    target = auth.uid()
    or exists (
      select 1
      from public.memberships m
      join public.institutions i on i.id = m.institution_id
      where m.user_id = target and i.owner_id = auth.uid()
    )
    or exists (
      select 1
      from public.memberships mine
      join public.memberships theirs on theirs.institution_id = mine.institution_id
      where mine.user_id = auth.uid()
        and mine.role = 'teacher' and mine.status = 'active'
        and theirs.user_id = target
        and theirs.role = 'student' and theirs.status = 'active'
    );
$$;

-- Create the profile automatically when someone signs up.
-- The requested role is validated here, so signing up can never create an admin.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text := coalesce(new.raw_user_meta_data ->> 'role', 'student');
  safe_role public.user_role;
  display_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  if requested in ('student', 'teacher', 'institution', 'publisher') then
    safe_role := requested::public.user_role;
  else
    safe_role := 'student';
  end if;

  if char_length(display_name) < 2 then
    display_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New user');
  end if;
  if char_length(display_name) < 2 then
    display_name := 'New user';
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, safe_role, left(display_name, 100));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Request to join an institution using its join code.
-- Creates a PENDING membership; the institution owner must approve it.
create or replace function public.join_institution(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  caller_role public.user_role;
  inst public.institutions%rowtype;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select role into caller_role from public.profiles where id = uid;
  if caller_role is null or caller_role not in ('student', 'teacher') then
    raise exception 'WRONG_ROLE';
  end if;

  select * into inst from public.institutions where join_code = upper(trim(p_code));
  if not found then
    raise exception 'INVALID_CODE';
  end if;

  if exists (
    select 1 from public.memberships
    where institution_id = inst.id and user_id = uid
  ) then
    raise exception 'ALREADY_MEMBER';
  end if;

  insert into public.memberships (institution_id, user_id, role, status)
  values (inst.id, uid, caller_role::text::public.membership_role, 'pending');

  return inst.name;
end;
$$;

-- Functions are executable by PUBLIC by default. Lock them down.
revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_institution_owner(uuid) from public, anon;
revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.is_active_member(uuid, public.membership_role) from public, anon;
revoke all on function public.can_view_profile(uuid) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.join_institution(text) from public, anon;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_institution_owner(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_active_member(uuid, public.membership_role) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.join_institution(text) to authenticated;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.institutions enable row level security;
alter table public.memberships enable row level security;
alter table public.publishers  enable row level security;

-- profiles --------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (public.can_view_profile(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- institutions ------------------------------------------------------------------
create policy institutions_select_owner on public.institutions
  for select to authenticated
  using (owner_id = auth.uid());

create policy institutions_select_member on public.institutions
  for select to authenticated
  using (public.is_member(id));

create policy institutions_insert_owner on public.institutions
  for insert to authenticated
  with check (owner_id = auth.uid() and public.current_user_role() = 'institution');

create policy institutions_update_owner on public.institutions
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- memberships -------------------------------------------------------------------
create policy memberships_select_own on public.memberships
  for select to authenticated
  using (user_id = auth.uid());

create policy memberships_select_owner on public.memberships
  for select to authenticated
  using (public.is_institution_owner(institution_id));

create policy memberships_select_teacher_roster on public.memberships
  for select to authenticated
  using (
    role = 'student'
    and status = 'active'
    and public.is_active_member(institution_id, 'teacher')
  );

create policy memberships_update_owner on public.memberships
  for update to authenticated
  using (public.is_institution_owner(institution_id))
  with check (public.is_institution_owner(institution_id));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using (user_id = auth.uid() or public.is_institution_owner(institution_id));

-- (no insert policy: memberships are created only by join_institution())

-- publishers --------------------------------------------------------------------
create policy publishers_select on public.publishers
  for select to authenticated
  using (owner_id = auth.uid() or verified = true);

create policy publishers_insert_owner on public.publishers
  for insert to authenticated
  with check (owner_id = auth.uid() and public.current_user_role() = 'publisher');

create policy publishers_update_owner on public.publishers
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Column-level privileges (defence in depth on top of RLS)
-- Supabase grants broad table privileges by default; remove them, then grant
-- back only what the application needs.
-- ----------------------------------------------------------------------------
revoke all on public.profiles     from anon, authenticated;
revoke all on public.institutions from anon, authenticated;
revoke all on public.memberships  from anon, authenticated;
revoke all on public.publishers   from anon, authenticated;

-- profiles: role and is_admin can never be changed or read by clients
grant select (id, role, full_name, grade_level, bio, country, created_at, updated_at)
  on public.profiles to authenticated;
grant update (full_name, grade_level, bio, country)
  on public.profiles to authenticated;

-- institutions: join_code is generated by the database and cannot be edited
grant select on public.institutions to authenticated;
grant insert (owner_id, name, type, country, description)
  on public.institutions to authenticated;
grant update (name, type, country, description)
  on public.institutions to authenticated;

-- memberships: owners change status; members and owners can delete
grant select on public.memberships to authenticated;
grant update (status) on public.memberships to authenticated;
grant delete on public.memberships to authenticated;

-- publishers: `verified` can only be set by an administrator (later phase)
grant select on public.publishers to authenticated;
grant insert (owner_id, name, description, website, contact_email)
  on public.publishers to authenticated;
grant update (name, description, website, contact_email)
  on public.publishers to authenticated;
