'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { ROLES } from '@/lib/roles';
import { validateProfile } from '@/lib/validation';

export async function updateProfileAction(_prev, formData) {
  const actor = await getActionSession(ROLES);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const result = validateProfile({
    fullName: formData.get('fullName'),
    gradeLevel: formData.get('gradeLevel'),
    country: formData.get('country'),
    bio: formData.get('bio'),
  });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const update = {
    full_name: result.data.fullName,
    country: result.data.country || null,
    bio: result.data.bio || null,
  };
  // Grade level only applies to students.
  if (session.profile.role === 'student') update.grade_level = result.data.gradeLevel || null;

  const supabase = await createClient();
  const { error } = await supabase.from('profiles').update(update).eq('id', session.user.id);
  if (error) return { error: 'We could not save your profile. Please try again.', values: result.data };

  revalidatePath('/dashboard', 'layout');
  return { success: 'Profile updated.', values: result.data };
}
