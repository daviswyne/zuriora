'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getAdminActionSession } from '@/lib/session';
import { workflowErrorMessage } from '@/lib/library';
import { isUuid, validateReview, validateRoleDecision } from '@/lib/validation';
import { roleRequestErrorMessage } from '@/lib/roles';
import { planErrorMessage, validateGrant } from '@/lib/plans';

// Administrator: approve or reject a submitted book. The database function
// enforces the same rule again, so this check is only the first of two.
export async function reviewBookAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };

  const bookId = formData.get('bookId');
  if (!isUuid(bookId)) return { error: 'We could not find that book.' };

  const result = validateReview({ decision: formData.get('decision'), note: formData.get('note') });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  const { error } = await supabase.rpc('review_book', {
    p_book: bookId,
    p_approve: result.data.decision === 'approve',
    p_note: result.data.note || null,
  });
  if (error) return { error: workflowErrorMessage(error), values: result.data };

  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard/library');
  revalidatePath(`/dashboard/library/${bookId}`);
  return { success: result.data.decision === 'approve' ? 'Approved and published.' : 'Sent back to the publisher with your note.' };
}

export async function verifyPublisherAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };

  const publisherId = formData.get('publisherId');
  const verified = formData.get('verified') === 'true';
  if (!isUuid(publisherId)) return { error: 'We could not find that publisher.' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('set_publisher_verified', { p_publisher: publisherId, p_verified: verified });
  if (error) return { error: workflowErrorMessage(error) };

  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard/publisher');
  return { success: verified ? 'Publisher verified.' : 'Verification removed.' };
}

// Administrator: switch Premium on (or extend it) after a person has paid.
// The database function checks the administrator again.
export async function grantPremiumAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };

  const result = validateGrant({ email: formData.get('email'), days: formData.get('days'), note: formData.get('note') });
  if (!result.ok) return { errors: result.errors, values: { email: result.data.email, days: formData.get('days'), note: result.data.note } };

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_grant_premium', {
    p_email: result.data.email,
    p_days: result.data.days,
    p_note: result.data.note || null,
  });
  if (error) return { error: planErrorMessage(error), values: { email: result.data.email, days: String(result.data.days), note: result.data.note } };

  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard/pricing');
  return { success: `Premium is on for ${result.data.email} (${result.data.days} days added).` };
}

export async function revokePremiumAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };

  const userId = formData.get('userId');
  if (!isUuid(userId)) return { error: 'We could not find that person.' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_revoke_premium', { p_user: userId });
  if (error) return { error: planErrorMessage(error) };

  revalidatePath('/dashboard/admin');
  revalidatePath('/dashboard/pricing');
  return { success: 'Premium ended.' };
}

// Administrator: approve or reject a request for a teacher, institution or publisher account.
// Approving is the ONLY way a role changes. The database function checks the caller again.
export async function reviewRoleRequestAction(_prev, formData) {
  const actor = await getAdminActionSession();
  if (actor.error) return { error: actor.error };

  const requestId = formData.get('requestId');
  if (!isUuid(requestId)) return { error: 'We could not find that request.' };

  const result = validateRoleDecision({ decision: formData.get('decision'), note: formData.get('note') });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_review_role_request', {
    p_request: requestId,
    p_approve: result.data.decision === 'approve',
    p_note: result.data.note || null,
  });
  if (error) return { error: roleRequestErrorMessage(error), values: result.data };

  revalidatePath('/dashboard/admin');
  return { success: result.data.decision === 'approve' ? 'Approved. They now have that account type.' : 'Rejected, with your reason saved.' };
}
