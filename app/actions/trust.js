'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession, getAdminActionSession } from '@/lib/session';
import { isUuid } from '@/lib/validation';

const MESSAGES = {
  NOT_ALLOWED: 'You can only do that for your own students or your own school.',
  NOT_FOUND: 'We could not find that.',
  WRONG_ROLE: 'Your account type cannot do that.',
  WRONG_STATUS: 'That request is no longer waiting.',
  PUBLIC_DOMAIN: 'That is a public email service (like Gmail). Only a school or organisation domain can be approved.',
  INVALID_INPUT: 'Enter a domain like stmarys.sc.ke.',
  NOT_AUTHENTICATED: 'Your session has expired. Please sign in again.',
};
function message(error) {
  const key = Object.keys(MESSAGES).find((k) => String(error?.message ?? '').includes(k));
  return key ? MESSAGES[key] : 'Something went wrong. Please try again.';
}

// A teacher or school confirms that an under-18 student may use private messages.
export async function confirmMinorAction(_prev, formData) {
  const actor = await getActionSession(['teacher', 'institution']);
  if (actor.error) return { error: actor.error };
  const studentId = formData.get('studentId');
  if (!isUuid(studentId)) return { error: 'We could not find that student.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('confirm_minor_messaging', { p_student: studentId });
  if (error) return { error: message(error) };
  revalidatePath('/dashboard', 'layout');
  return { success: 'Confirmed. The student can now use private messages with their teachers.' };
}

// A school says it knows this teacher. The administrator still decides.
export async function vouchTeacherAction(_prev, formData) {
  const actor = await getActionSession(['institution']);
  if (actor.error) return { error: actor.error };
  const requestId = formData.get('requestId');
  if (!isUuid(requestId)) return { error: 'We could not find that request.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('vouch_teacher_request', { p_request: requestId });
  if (error) return { error: message(error) };
  revalidatePath('/dashboard/institution');
  return { success: 'Thank you. The administrator will see that your school vouched for this teacher.' };
}

export async function addSchoolDomainAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };
  const domain = String(formData.get('domain') ?? '').slice(0, 120);
  const note = String(formData.get('note') ?? '').slice(0, 200);
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_add_school_domain', { p_domain: domain, p_note: note || null });
  if (error) return { error: message(error) };
  revalidatePath('/dashboard/admin');
  return { success: 'Domain added. Teachers who confirm an email on it are approved automatically.' };
}

export async function removeSchoolDomainAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };
  const domain = String(formData.get('domain') ?? '').slice(0, 120);
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_remove_school_domain', { p_domain: domain });
  if (error) return { error: message(error) };
  revalidatePath('/dashboard/admin');
  return { success: 'Domain removed.' };
}
