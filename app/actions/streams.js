'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { isUuid } from '@/lib/validation';

const STREAM_ERRORS = {
  NOT_ALLOWED: 'Only the institution owner can do that, and the teacher must be an active teacher at your school.',
  ALREADY_EXISTS: 'That stream already exists for this grade.',
  INVALID_INPUT: 'Please check the grade and stream names. Keep each under 30 characters.',
  NOT_FOUND: 'We could not find that assignment.',
  NOT_AUTHENTICATED: 'Your session has expired. Please sign in again.',
};

function streamErrorMessage(error) {
  return STREAM_ERRORS[error?.message?.match(/NOT_ALLOWED|ALREADY_EXISTS|INVALID_INPUT|NOT_FOUND|NOT_AUTHENTICATED/)?.[0]]
    ?? 'Something went wrong. Please try again.';
}

function nameOf(formData, key) {
  return String(formData.get(key) ?? '').trim();
}

export async function createStreamAction(_prev, formData) {
  const actor = await getActionSession(['institution']);
  if (actor.error) return { error: actor.error };
  const institutionId = formData.get('institutionId');
  const grade = nameOf(formData, 'grade');
  const stream = nameOf(formData, 'stream');
  if (!isUuid(institutionId)) return { error: 'We could not find your institution.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('create_school_stream', { p_institution: institutionId, p_grade: grade, p_stream: stream });
  if (error) return { error: streamErrorMessage(error), values: { grade, stream } };
  revalidatePath('/dashboard/institution');
  return { success: `Added ${grade} ${stream}.` };
}

export async function assignClassTeacherAction(_prev, formData) {
  const actor = await getActionSession(['institution']);
  if (actor.error) return { error: actor.error };
  const streamId = formData.get('streamId');
  const teacherId = formData.get('teacherId');
  if (!isUuid(streamId) || !isUuid(teacherId)) return { error: 'Please choose a teacher.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('assign_class_teacher', { p_stream: streamId, p_teacher: teacherId });
  if (error) return { error: streamErrorMessage(error) };
  revalidatePath('/dashboard/institution');
  revalidatePath('/dashboard/teacher');
  return { success: 'Class teacher assigned. They will be asked to accept.' };
}

export async function assignGradeCoordinatorAction(_prev, formData) {
  const actor = await getActionSession(['institution']);
  if (actor.error) return { error: actor.error };
  const institutionId = formData.get('institutionId');
  const grade = nameOf(formData, 'grade');
  const teacherId = formData.get('teacherId');
  if (!isUuid(institutionId) || !isUuid(teacherId)) return { error: 'Please choose a teacher.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('assign_grade_coordinator', { p_institution: institutionId, p_grade: grade, p_teacher: teacherId });
  if (error) return { error: streamErrorMessage(error) };
  revalidatePath('/dashboard/institution');
  revalidatePath('/dashboard/teacher');
  return { success: `Grade coordinator for ${grade} assigned. They will be asked to accept.` };
}

export async function respondToAssignmentAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const streamId = formData.get('streamId');
  if (!isUuid(streamId)) return { error: 'We could not find that assignment.' };
  const accept = formData.get('accept') === 'true';
  const supabase = await createClient();
  const { error } = await supabase.rpc('respond_to_stream_assignment', { p_stream: streamId, p_accept: accept });
  if (error) return { error: streamErrorMessage(error) };
  revalidatePath('/dashboard/teacher');
  revalidatePath('/dashboard/institution');
  return { success: accept ? 'Accepted. This stream is now yours.' : 'Declined. The institution can assign someone else.' };
}
