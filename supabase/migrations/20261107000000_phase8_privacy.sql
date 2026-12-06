-- ============================================================================
-- Zuriora Phase 8: download my data, delete my account
-- ============================================================================
-- Both functions only ever act on the signed-in person (auth.uid()).
-- Nothing here lets anyone read or delete another person's data.

-- ----------------------------------------------------------------------------
-- Download my data: one JSON document with the person's own records.
-- Answer keys, other people's messages and other people's results are NOT included.
-- ----------------------------------------------------------------------------
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at) from auth.users u where u.id = me),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = me),
    'memberships', (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from public.memberships m where m.user_id = me),
    'classes_joined', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.class_members c where c.student_id = me),
    'quiz_attempts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.submitted_at), '[]'::jsonb) from public.quiz_attempts a where a.user_id = me),
    'strict_plans', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb) from public.strict_plans s where s.user_id = me),
    'points', (select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at), '[]'::jsonb) from public.points_ledger l where l.user_id = me),
    'achievements', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.user_achievements x where x.user_id = me),
    'flashcard_progress', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from public.flashcard_progress f where f.user_id = me),
    'community_settings', (select to_jsonb(cs) from public.community_settings cs where cs.user_id = me),
    'messages_sent', (select coalesce(jsonb_agg(jsonb_build_object('sent_at', g.created_at, 'body', g.body) order by g.created_at), '[]'::jsonb) from public.messages g where g.sender_id = me),
    'quizzes_created', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'created_at', q.created_at)), '[]'::jsonb) from public.quizzes q where q.owner_id = me),
    'plan', (select to_jsonb(sub) - 'granted_by' from public.subscriptions sub where sub.user_id = me),
    'ai_requests_last_30_days', (select count(*) from public.ai_usage au where au.user_id = me and au.created_at > now() - interval '30 days')
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Delete my account. Everything linked to it is removed by the database
-- (every table cascades from the profile).
-- Safety rules, so deleting one account never damages other people or leaves files behind:
--   * administrators cannot delete themselves here (an administrator removes that by hand)
--   * publishers and institutions must contact support (they have uploaded files and school data)
--   * a teacher must have no classes first (their students would lose them)
-- ----------------------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  prof public.profiles;
begin
  if me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into prof from public.profiles where id = me;
  if not found then raise exception 'NOT_FOUND'; end if;
  if prof.is_admin then raise exception 'ADMIN_ACCOUNT'; end if;
  if prof.role in ('publisher', 'institution') then raise exception 'CONTACT_SUPPORT'; end if;
  if prof.role = 'teacher' and exists (select 1 from public.classes where teacher_id = me) then
    raise exception 'HAS_CLASSES';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.export_my_data() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
