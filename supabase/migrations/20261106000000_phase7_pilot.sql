-- ============================================================================
-- Zuriora Phase 7: pilot results for the project report
--
-- Run AFTER the Phase 1 to 6 migrations.
--
-- One administrator-only function that returns ONE ROW PER STUDENT with no name,
-- email or id: students are labelled S1, S2, ... in a stable but arbitrary order
-- (by a hash of their id), so the numbers can go on a display board or into a
-- report without identifying anyone. It reads results only; it changes nothing.
-- ============================================================================
create or replace function public.pilot_summary()
returns table (
  label       text,
  attempts    bigint,
  first3      numeric,   -- average of the first 3 quizzes (only when the student has 6 or more)
  last3       numeric,   -- average of the latest 3 quizzes (only when the student has 6 or more)
  change      numeric,   -- last3 - first3
  plans       bigint,    -- Strict Class plans opened
  recovered   bigint,    -- plans closed by passing the retest
  baseline    numeric,   -- score that opened the first plan
  best_retest numeric
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return query
  with att as (
    select qa.user_id, qa.score_percent,
           row_number() over (partition by qa.user_id order by qa.submitted_at, qa.id) as rn,
           count(*) over (partition by qa.user_id) as n
      from public.quiz_attempts qa
      join public.profiles p on p.id = qa.user_id and p.role = 'student'
  ),
  per as (
    select a.user_id,
           max(a.n) as attempts,
           case when max(a.n) >= 6 then round(avg(a.score_percent) filter (where a.rn <= 3), 1) end as first3,
           case when max(a.n) >= 6 then round(avg(a.score_percent) filter (where a.rn > a.n - 3), 1) end as last3
      from att a group by a.user_id
  ),
  sp as (
    select s.user_id,
           count(*) as plans,
           count(*) filter (where s.status = 'recovered') as recovered,
           (array_agg(s.baseline_percent order by s.created_at))[1] as baseline,
           max(s.best_retest) as best_retest
      from public.strict_plans s group by s.user_id
  ),
  numbered as (
    select row_number() over (order by md5(per.user_id::text)) as num, per.*
      from per
  )
  select 'S' || nb.num::text, nb.attempts, nb.first3, nb.last3, nb.last3 - nb.first3,
         coalesce(sp.plans, 0), coalesce(sp.recovered, 0), sp.baseline, sp.best_retest
    from numbered nb
    left join sp on sp.user_id = nb.user_id
   order by nb.num;
end;
$$;

revoke all on function public.pilot_summary() from public, anon;
grant execute on function public.pilot_summary() to authenticated;
