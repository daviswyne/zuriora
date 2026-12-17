'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { roleRequestErrorMessage } from '@/lib/roles';
import { validateRoleRequest } from '@/lib/validation';

// A student asks for a teacher, institution or publisher account. This only records a request;
// the database changes a role only when an administrator approves it.
export async function requestRoleAction(_prev, formData) {
  const actor = await getActionSession(['student']);
  if (actor.error) return { error: actor.error };

  const result = validateRoleRequest({
    role: formData.get('role'),
    organisation: formData.get('organisation'),
    phone: formData.get('phone'),
    note: formData.get('note'),
    proof: formData.get('proof'),
  });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  const { error } = await supabase.rpc('request_role', {
    p_role: result.data.role,
    p_organisation: result.data.organisation,
    p_phone: result.data.phone || null,
    p_note: result.data.note || null,
    p_proof: result.data.proof || null,
  });
  if (error) return { error: roleRequestErrorMessage(error), values: result.data };

  revalidatePath('/dashboard', 'layout');
  return { success: 'Request sent. An administrator will review it. You stay a Student until then.' };
}
