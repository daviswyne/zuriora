-- ============================================================================
-- Zuriora Phase 5: AI usage limits
--
-- Run AFTER the Phase 1 to 4 migrations.
--
-- The AI provider key lives only on the server (never in the browser, never in
-- git). This table keeps only a COUNT of requests per person, never the text of
-- questions or answers, so nothing a learner types is stored by Zuriora.
-- ai_reserve() is called by the server before every AI request and refuses
-- when the person has used their allowance, which also caps the bill.
--   * tutor / homework: 15 per hour and 50 per day, shared
--   * quiz generation:  5 per day
-- ============================================================================

create table public.ai_usage (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('tutor', 'homework', 'quiz')),
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;
create policy ai_usage_select on public.ai_usage for select to authenticated using (user_id = auth.uid());

revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

create or replace function public.ai_reserve(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  role_now public.user_role;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind is null or p_kind not in ('tutor', 'homework', 'quiz') then raise exception 'INVALID_INPUT'; end if;
  select role into role_now from public.profiles where id = uid;
  if role_now not in ('student', 'teacher') then raise exception 'WRONG_ROLE'; end if;

  if p_kind = 'quiz' then
    if (select count(*) from public.ai_usage where user_id = uid and kind = 'quiz' and created_at > now() - interval '1 day') >= 5 then
      raise exception 'AI_LIMIT_DAY';
    end if;
  else
    if (select count(*) from public.ai_usage where user_id = uid and kind in ('tutor', 'homework') and created_at > now() - interval '1 hour') >= 15 then
      raise exception 'AI_LIMIT_HOUR';
    end if;
    if (select count(*) from public.ai_usage where user_id = uid and kind in ('tutor', 'homework') and created_at > now() - interval '1 day') >= 50 then
      raise exception 'AI_LIMIT_DAY';
    end if;
  end if;
  insert into public.ai_usage (user_id, kind) values (uid, p_kind);
end;
$$;

revoke all on function public.ai_reserve(text) from public, anon;
grant execute on function public.ai_reserve(text) to authenticated;
