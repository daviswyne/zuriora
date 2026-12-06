-- ============================================================================
-- Zuriora Phase 6: Premium plan (paywall)
--
-- Run AFTER the Phase 1 to 5 migrations.
--
-- Model
--   * One plan, "premium", with an end date. There is NO online payment yet:
--     an administrator switches Premium on (admin_grant_premium) after a person
--     pays outside the app. M-Pesa / Stripe can later write the same table.
--   * Clients can only READ their own plan. Nothing a browser sends can make a
--     person Premium; only the administrator functions below write it.
--   * What Premium unlocks (everything else, including Strict Class, quizzes,
--     flashcards, messaging and the free library, stays free):
--       - AI helper limits: free 3/hour and 5/day, 1 AI quiz/day
--                           Premium 15/hour and 50/day, 5 AI quizzes/day
--       - Books marked "paid" in the library
--       - Class progress reports (a class is covered when its teacher OR its
--         institution owner is Premium)
--   * Every grant and revoke is logged for the administrator.
-- ============================================================================

create table public.subscriptions (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  plan       text not null default 'premium' check (plan in ('premium')),
  status     text not null default 'active' check (status in ('active', 'cancelled')),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  source     text not null default 'manual' check (source in ('manual', 'mpesa', 'stripe')),
  note       text check (note is null or char_length(note) <= 200),
  granted_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.subscription_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  action     text not null check (action in ('grant', 'revoke')),
  days       integer,
  by_admin   uuid references public.profiles (id) on delete set null,
  note       text,
  created_at timestamptz not null default now()
);
create index subscription_events_user_idx on public.subscription_events (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------
create or replace function public._has_premium(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions
     where user_id = p_user and status = 'active' and ends_at > now()
  );
$$;

create or replace function public.has_premium() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public._has_premium(auth.uid());
$$;

create or replace function public.my_plan()
returns table (is_premium boolean, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select public._has_premium(auth.uid()),
         (select s.ends_at from public.subscriptions s
           where s.user_id = auth.uid() and s.status = 'active' and s.ends_at > now())
   where auth.uid() is not null;
$$;

-- A class is covered when its teacher or its institution owner is Premium.
create or replace function public._class_has_premium(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classes c
      left join public.institutions i on i.id = c.institution_id
     where c.id = p_class
       and (public._has_premium(c.teacher_id) or (i.owner_id is not null and public._has_premium(i.owner_id)))
  );
$$;

-- ----------------------------------------------------------------------------
-- Administrator functions
-- ----------------------------------------------------------------------------
-- Gives (or extends) Premium by whole days. Extends from the current end date.
create or replace function public.admin_grant_premium(p_email text, p_days int, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target uuid;
  mail text := lower(trim(coalesce(p_email, '')));
  base timestamptz;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if mail = '' or p_days is null or p_days < 1 or p_days > 366 then raise exception 'INVALID_INPUT'; end if;
  if p_note is not null and char_length(p_note) > 200 then raise exception 'INVALID_INPUT'; end if;

  select u.id into target from auth.users u where lower(u.email) = mail limit 1;
  if target is null or not exists (select 1 from public.profiles where id = target) then
    raise exception 'USER_NOT_FOUND';
  end if;

  select greatest(now(), coalesce((select s.ends_at from public.subscriptions s
                                    where s.user_id = target and s.status = 'active'), now()))
    into base;

  insert into public.subscriptions (user_id, status, starts_at, ends_at, source, note, granted_by, updated_at)
  values (target, 'active', now(), base + make_interval(days => p_days), 'manual', nullif(trim(p_note), ''), auth.uid(), now())
  on conflict (user_id) do update
     set status = 'active',
         starts_at = case when public.subscriptions.status = 'active' and public.subscriptions.ends_at > now()
                          then public.subscriptions.starts_at else now() end,
         ends_at = excluded.ends_at, source = 'manual', note = excluded.note,
         granted_by = auth.uid(), updated_at = now();

  insert into public.subscription_events (user_id, action, days, by_admin, note)
  values (target, 'grant', p_days, auth.uid(), nullif(trim(p_note), ''));
  return target;
end;
$$;

create or replace function public.admin_revoke_premium(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  update public.subscriptions
     set status = 'cancelled', ends_at = now(), updated_at = now()
   where user_id = p_user and status = 'active';
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.subscription_events (user_id, action, by_admin) values (p_user, 'revoke', auth.uid());
end;
$$;

create or replace function public.admin_list_premium()
returns table (user_id uuid, full_name text, email text, role public.user_role, status text, ends_at timestamptz, is_active boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
  select s.user_id, p.full_name, u.email::text, p.role, s.status, s.ends_at,
         (s.status = 'active' and s.ends_at > now())
    from public.subscriptions s
    join public.profiles p on p.id = s.user_id
    left join auth.users u on u.id = s.user_id
   order by s.ends_at desc
   limit 200;
end;
$$;

-- ----------------------------------------------------------------------------
-- AI limits by plan (replaces the Phase 5 function)
-- ----------------------------------------------------------------------------
create or replace function public.ai_reserve(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  role_now public.user_role;
  prem boolean;
  hour_cap int;
  day_cap int;
  quiz_cap int;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind is null or p_kind not in ('tutor', 'homework', 'quiz') then raise exception 'INVALID_INPUT'; end if;
  select role into role_now from public.profiles where id = uid;
  if role_now not in ('student', 'teacher') then raise exception 'WRONG_ROLE'; end if;

  prem := public._has_premium(uid);
  hour_cap := case when prem then 15 else 3 end;
  day_cap  := case when prem then 50 else 5 end;
  quiz_cap := case when prem then 5 else 1 end;

  if p_kind = 'quiz' then
    if (select count(*) from public.ai_usage where user_id = uid and kind = 'quiz' and created_at > now() - interval '1 day') >= quiz_cap then
      raise exception '%', case when prem then 'AI_LIMIT_DAY' else 'AI_LIMIT_FREE_DAY' end;
    end if;
  else
    if (select count(*) from public.ai_usage where user_id = uid and kind in ('tutor', 'homework') and created_at > now() - interval '1 hour') >= hour_cap then
      raise exception '%', case when prem then 'AI_LIMIT_HOUR' else 'AI_LIMIT_FREE_HOUR' end;
    end if;
    if (select count(*) from public.ai_usage where user_id = uid and kind in ('tutor', 'homework') and created_at > now() - interval '1 day') >= day_cap then
      raise exception '%', case when prem then 'AI_LIMIT_DAY' else 'AI_LIMIT_FREE_DAY' end;
    end if;
  end if;
  insert into public.ai_usage (user_id, kind) values (uid, p_kind);
end;
$$;

-- ----------------------------------------------------------------------------
-- Class reports need a Premium teacher or institution (replaces Phase 3 functions)
-- ----------------------------------------------------------------------------
create or replace function public.class_progress(p_class uuid)
returns table (student_id uuid, full_name text, attempts bigint, avg_percent numeric, last_percent numeric, weak_topics text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_class_teacher(p_class) or public.is_class_institution_owner(p_class)) then
    raise exception 'NOT_FOUND';
  end if;
  if not public._class_has_premium(p_class) then raise exception 'PREMIUM_REQUIRED'; end if;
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

create or replace function public.class_topic_stats(p_class uuid)
returns table (topic text, answered bigint, percent numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_class_teacher(p_class) or public.is_class_institution_owner(p_class)) then
    raise exception 'NOT_FOUND';
  end if;
  if not public._class_has_premium(p_class) then raise exception 'PREMIUM_REQUIRED'; end if;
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
-- Paid library books are readable by Premium members (replaces Phase 2 function)
-- ----------------------------------------------------------------------------
create or replace function public.can_read_book_file(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.books b
    where b.file_path = p_path
      and (
        b.owner_id = auth.uid()
        or public.is_admin()
        or (
          b.status = 'approved'
          and (
            b.access_type = 'free'
            or (b.access_type = 'restricted' and public.has_institution_access())
            or (b.access_type = 'paid' and public._has_premium(auth.uid()))
          )
        )
      )
  );
$$;

-- ----------------------------------------------------------------------------
-- Security
-- ----------------------------------------------------------------------------
alter table public.subscriptions        enable row level security;
alter table public.subscription_events  enable row level security;

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy subscription_events_select on public.subscription_events for select to authenticated
  using (public.is_admin());

revoke all on public.subscriptions, public.subscription_events from anon, authenticated;
grant select on public.subscriptions, public.subscription_events to authenticated;

revoke all on function public._has_premium(uuid)       from public, anon, authenticated;
revoke all on function public._class_has_premium(uuid) from public, anon, authenticated;

revoke all on function public.has_premium()                          from public, anon;
revoke all on function public.my_plan()                              from public, anon;
revoke all on function public.admin_grant_premium(text, int, text)   from public, anon;
revoke all on function public.admin_revoke_premium(uuid)             from public, anon;
revoke all on function public.admin_list_premium()                   from public, anon;
revoke all on function public.ai_reserve(text)                       from public, anon;
revoke all on function public.class_progress(uuid)                   from public, anon;
revoke all on function public.class_topic_stats(uuid)                from public, anon;
revoke all on function public.can_read_book_file(text)               from public, anon;

grant execute on function public.has_premium()                          to authenticated;
grant execute on function public.my_plan()                              to authenticated;
grant execute on function public.admin_grant_premium(text, int, text)   to authenticated;
grant execute on function public.admin_revoke_premium(uuid)             to authenticated;
grant execute on function public.admin_list_premium()                   to authenticated;
grant execute on function public.ai_reserve(text)                       to authenticated;
grant execute on function public.class_progress(uuid)                   to authenticated;
grant execute on function public.class_topic_stats(uuid)                to authenticated;
grant execute on function public.can_read_book_file(text)               to authenticated;
