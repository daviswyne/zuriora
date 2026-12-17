'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { dashboardPath } from '@/lib/roles';
import { isUuid, validateInstitution, validateJoinCode } from '@/lib/validation';

const JOIN_ERRORS = {
  INVALID_CODE: 'That join code was not found. Check it and try again.',
  ALREADY_MEMBER: 'You have already joined, or already asked to join, this institution.',
  WRONG_ROLE: 'Only student and teacher accounts can join an institution.',
  RATE_LIMIT: 'You already have several requests waiting. Wait for a reply before asking again.',
  NOT_AUTHENTICATED: 'Your session has expired. Please sign in again.',
};

// Create the institution profile, or update it if it already exists.
export async function saveInstitutionAction(_prev, formData) {
  const actor = await getActionSession(['institution']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const result = validateInstitution({
    name: formData.get('name'),
    type: formData.get('type'),
    country: formData.get('country'),
    description: formData.get('description'),
  });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const payload = {
    name: result.data.name,
    type: result.data.type,
    country: result.data.country || null,
    description: result.data.description || null,
  };

  const supabase = await createClient();
  const { data: existing, error: lookupError } = await supabase
    .from('institutions')
    .select('id')
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (lookupError) return { error: 'We could not save your institution. Please try again.', values: result.data };

  const { error } = existing
    ? await supabase.from('institutions').update(payload).eq('id', existing.id)
    : await supabase.from('institutions').insert({ ...payload, owner_id: session.user.id });
  if (error) return { error: 'We could not save your institution. Please try again.', values: result.data };

  revalidatePath('/dashboard/institution');
  return {
    success: existing ? 'Institution updated.' : 'Institution created.',
    values: result.data,
  };
}

// Owner approves a pending student or teacher.
export async function approveMemberAction(formData) {
  const actor = await getActionSession(['institution']);
  const membershipId = formData.get('membershipId');
  if (actor.error || !isUuid(membershipId)) redirect('/dashboard/institution?error=action_failed');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('memberships')
    .update({ status: 'active' })
    .eq('id', membershipId)
    .select('id');
  if (error || !data?.length) redirect('/dashboard/institution?error=action_failed');

  revalidatePath('/dashboard/institution');
}

// Owner rejects a request or removes a member.
export async function removeMemberAction(formData) {
  const actor = await getActionSession(['institution']);
  const membershipId = formData.get('membershipId');
  if (actor.error || !isUuid(membershipId)) redirect('/dashboard/institution?error=action_failed');

  const supabase = await createClient();
  const { data, error } = await supabase.from('memberships').delete().eq('id', membershipId).select('id');
  if (error || !data?.length) redirect('/dashboard/institution?error=action_failed');

  revalidatePath('/dashboard/institution');
}

// Student or teacher asks to join an institution using its join code.
export async function joinInstitutionAction(_prev, formData) {
  const actor = await getActionSession(['student', 'teacher']);
  if (actor.error) return { error: actor.error };

  const result = validateJoinCode({ code: formData.get('code') });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  const { data: institutionName, error } = await supabase.rpc('join_institution', {
    p_code: result.data.code,
  });
  if (error) {
    return {
      error: JOIN_ERRORS[error.message] ?? 'We could not send your request. Please try again.',
      values: result.data,
    };
  }

  revalidatePath('/dashboard', 'layout');
  return {
    success: `Request sent to ${institutionName}. You will have access once the institution approves it.`,
    values: {},
  };
}

// Student or teacher withdraws a request or leaves an institution.
export async function leaveInstitutionAction(formData) {
  const actor = await getActionSession(['student', 'teacher']);
  const membershipId = formData.get('membershipId');
  const home = actor.session ? dashboardPath(actor.session.profile.role) : '/dashboard';
  if (actor.error || !isUuid(membershipId)) redirect(`${home}?error=action_failed`);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('memberships')
    .delete()
    .eq('id', membershipId)
    .eq('user_id', actor.session.user.id)
    .select('id');
  if (error || !data?.length) redirect(`${home}?error=action_failed`);

  revalidatePath('/dashboard', 'layout');
}
