'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession, getAdminActionSession } from '@/lib/session';
import { REPORT_REASONS, communityErrorMessage, trimMessage } from '@/lib/community';
import { isUuid } from '@/lib/validation';

const PEOPLE = ['student', 'teacher', 'institution'];

export async function startConversationAction(_prev, formData) {
  const actor = await getActionSession(PEOPLE);
  if (actor.error) return { error: actor.error };
  const other = formData.get('personId');
  if (!isUuid(other)) return { errors: { personId: 'Choose a person.' } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_conversation', { p_other: other });
  if (error || !isUuid(data)) return { error: communityErrorMessage(error) };
  redirect(`/dashboard/messages/${data}`);
}

export async function sendMessageAction(_prev, formData) {
  const actor = await getActionSession(PEOPLE);
  if (actor.error) return { error: actor.error };
  const conversationId = formData.get('conversationId');
  if (!isUuid(conversationId)) return { error: 'We could not find that conversation.' };
  const body = trimMessage(formData.get('body'));
  if (!body) return { errors: { body: 'Write a message first.' }, values: { body: '' } };
  const supabase = await createClient();
  const { error } = await supabase.rpc('send_message', { p_conversation: conversationId, p_body: body });
  if (error) return { error: communityErrorMessage(error), values: { body } };
  revalidatePath(`/dashboard/messages/${conversationId}`);
  revalidatePath('/dashboard/messages');
  return { values: { body: '' } };
}

export async function blockUserAction(_prev, formData) {
  const actor = await getActionSession(PEOPLE);
  if (actor.error) return { error: actor.error };
  const person = formData.get('personId');
  if (!isUuid(person)) return { error: 'We could not find that person.' };
  const supabase = await createClient();
  const unblock = formData.get('unblock') === 'yes';
  const { error } = await supabase.rpc(unblock ? 'unblock_user' : 'block_user', { p_user: person });
  if (error) return { error: communityErrorMessage(error) };
  revalidatePath('/dashboard/messages', 'layout');
  return { success: unblock ? 'Unblocked.' : 'Blocked. No new messages can be sent between you.' };
}

export async function reportMessageAction(_prev, formData) {
  const actor = await getActionSession(PEOPLE);
  if (actor.error) return { error: actor.error };
  const messageId = formData.get('messageId');
  const reason = formData.get('reason');
  const details = typeof formData.get('details') === 'string' ? formData.get('details').trim().slice(0, 500) : '';
  if (!isUuid(messageId)) return { error: 'We could not find that message.' };
  if (!REPORT_REASONS.some((r) => r.value === reason)) return { errors: { reason: 'Choose a reason.' }, values: { reason, details } };
  const supabase = await createClient();
  const { error } = await supabase.rpc('report_message', { p_message: messageId, p_reason: reason, p_details: details || null });
  if (error) return { error: communityErrorMessage(error), values: { reason, details } };
  revalidatePath('/dashboard/messages', 'layout');
  return { success: 'Reported, and the sender is blocked. An administrator will review the message.' };
}

export async function reviewReportAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };
  const reportId = formData.get('reportId');
  if (!isUuid(reportId)) return { error: 'We could not find that report.' };
  const note = typeof formData.get('note') === 'string' ? formData.get('note').trim().slice(0, 500) : '';
  const supabase = await createClient();
  const { error } = await supabase.rpc('review_report', {
    p_report: reportId,
    p_dismiss: formData.get('decision') === 'dismiss',
    p_note: note || null,
  });
  if (error) return { error: communityErrorMessage(error) };
  revalidatePath('/dashboard/admin');
  return { success: 'Report closed.' };
}

export async function saveCommunitySettingsAction(_prev, formData) {
  const actor = await getActionSession(['student', 'teacher', 'institution', 'publisher']);
  if (actor.error) return { error: actor.error };
  const on = (name) => formData.get(name) === 'on';
  const supabase = await createClient();
  const { error } = await supabase.rpc('save_community_settings', {
    p_leaderboard: on('leaderboardName'),
    p_encouragement: on('encouragement'),
    p_verse: on('dailyVerse'),
  });
  if (error) return { error: 'We could not save your settings. Please try again.' };
  revalidatePath('/dashboard', 'layout');
  return { success: 'Settings saved.' };
}

export async function createCompetitionAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const classId = formData.get('classId');
  const quizId = formData.get('quizId');
  const title = typeof formData.get('title') === 'string' ? formData.get('title').trim().slice(0, 100) : '';
  const startDate = formData.get('startDate');
  const endDate = formData.get('endDate');
  const values = { quizId, title, startDate, endDate };
  if (!isUuid(classId)) return { error: 'We could not find that class.', values };
  if (!isUuid(quizId)) return { errors: { quizId: 'Choose a quiz.' }, values };
  if (title.length < 2) return { errors: { title: 'Give the competition a name (2 characters or more).' }, values };
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(startDate ?? '')) return { errors: { startDate: 'Enter a start date.' }, values };
  if (!re.test(endDate ?? '')) return { errors: { endDate: 'Enter an end date.' }, values };
  // Start at the beginning of the first day, finish at the end of the last day (UTC).
  const starts = new Date(`${startDate}T00:00:00Z`);
  const ends = new Date(`${endDate}T23:59:59Z`);
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime())) return { error: 'Enter valid dates.', values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_competition', {
    p_class: classId,
    p_quiz: quizId,
    p_title: title,
    p_starts: starts.toISOString(),
    p_ends: ends.toISOString(),
  });
  if (error || !isUuid(data)) return { error: communityErrorMessage(error), values };
  revalidatePath(`/dashboard/teacher/classes/${classId}`);
  redirect(`/dashboard/competitions/${data}`);
}
