-- A teacher can review a shared KSEF project only while they are an active teacher
-- member of the institution that runs the class. Removing a teacher from the
-- institution therefore cuts off their access to shared projects.

create or replace function public._ksef_can_review(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ksef_projects k
      join public.class_members cm on cm.student_id = k.owner_id
      join public.classes c on c.id = cm.class_id
     where k.id = p_project and k.shared_with_teacher and c.teacher_id = auth.uid()
       and exists (select 1 from public.profiles t where t.id = auth.uid() and t.role = 'teacher')
       and public.is_active_member(c.institution_id, 'teacher'));
$$;
