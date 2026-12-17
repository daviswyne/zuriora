-- Phase 11: audit hardening.
-- 1) Trigger helper functions must not be callable by anyone over the API.
revoke all on function public.enforce_card_limit()  from public, anon, authenticated;
revoke all on function public.enforce_class_limit() from public, anon, authenticated;
revoke all on function public.enforce_deck_limit()  from public, anon, authenticated;
revoke all on function public.set_updated_at()      from public, anon, authenticated;

-- 2) Joining schools: cap open (pending) requests per person so the join code
--    cannot be guessed by firing endless requests that each leave a row.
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

  if (select count(*) from public.memberships where user_id = uid and status = 'pending') >= 5 then
    raise exception 'RATE_LIMIT';
  end if;

  select * into inst from public.institutions where join_code = upper(trim(p_code));
  if not found then
    raise exception 'INVALID_CODE';
  end if;

  if exists (select 1 from public.memberships where institution_id = inst.id and user_id = uid) then
    raise exception 'ALREADY_MEMBER';
  end if;

  insert into public.memberships (institution_id, user_id, role, status)
  values (inst.id, uid, caller_role::text::public.membership_role, 'pending');

  return inst.name;
end;
$$;
revoke all on function public.join_institution(text) from public, anon;
grant execute on function public.join_institution(text) to authenticated;
