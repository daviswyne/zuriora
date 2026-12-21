'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { isUuid } from '@/lib/validation';
import { SECTION_KEYS, SECTION_MAX_LENGTH, ksefErrorMessage, parseScores, validateProject } from '@/lib/ksef';

export async function createProjectAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };
  const result = validateProject({ title: formData.get('title'), level: formData.get('level'), category: formData.get('category') });
  if (!result.ok) return { errors: result.errors, values: result.data };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_ksef_project', {
    p_title: result.data.title, p_level: result.data.level, p_category: result.data.category,
  });
  if (error) return { error: ksefErrorMessage(error), values: result.data };
  redirect(`/dashboard/projects/${data}`);
}

export async function saveSectionAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };
  const projectId = formData.get('projectId');
  const key = String(formData.get('key') ?? '');
  const body = String(formData.get('body') ?? '');
  if (!isUuid(projectId) || !SECTION_KEYS.includes(key)) return { error: 'We could not find that section.' };
  if (body.length > SECTION_MAX_LENGTH) return { error: `Please keep this section under ${SECTION_MAX_LENGTH} characters.`, values: { body } };
  const supabase = await createClient();
  const { error } = await supabase.rpc('save_ksef_section', { p_project: projectId, p_key: key, p_body: body, p_done: formData.get('done') === 'on' });
  if (error) return { error: ksefErrorMessage(error), values: { body } };
  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: 'Saved.' };
}

// Only the class teacher scores a project. The database also checks the link to the class.
export async function saveScoresAction(_prev, formData) {
  const actor = await getActionSession(['teacher']);
  if (actor.error) return { error: actor.error };
  const projectId = formData.get('projectId');
  if (!isUuid(projectId)) return { error: 'We could not find that project.' };
  const parsed = parseScores(formData);
  if (parsed.error) return { error: parsed.error };
  const feedback = String(formData.get('feedback') ?? '').slice(0, 1500);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('save_ksef_scores', {
    p_project: projectId, p_kind: 'teacher',
    p_scores: parsed.scores, p_feedback: feedback || null,
  });
  if (error) return { error: ksefErrorMessage(error) };
  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: `Saved. Total so far: ${data} out of 80.` };
}

// The owner shares the project with their class teacher, or takes sharing back.
export async function setSharingAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };
  const projectId = formData.get('projectId');
  if (!isUuid(projectId)) return { error: 'We could not find that project.' };
  const shared = formData.get('shared') === 'on';
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_ksef_sharing', { p_project: projectId, p_shared: shared });
  if (error) return { error: ksefErrorMessage(error) };
  revalidatePath(`/dashboard/projects/${projectId}`);
  return { success: shared ? 'Shared with your teacher.' : 'Sharing is off. Your teacher can no longer see this project.' };
}

export async function deleteProjectAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };
  const projectId = formData.get('projectId');
  if (!isUuid(projectId)) return { error: 'We could not find that project.' };
  const supabase = await createClient();
  const { error } = await supabase.from('ksef_projects').delete().eq('id', projectId);
  if (error) return { error: 'Could not delete the project.' };
  redirect('/dashboard/projects');
}
