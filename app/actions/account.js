'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { accountErrorMessage, validateDeleteConfirm } from '@/lib/privacy';

// Deletes the signed-in person's own account. The database function does the real work
// and applies its own safety rules. Nothing here can touch anyone else's account.
export async function deleteAccountAction(_prev, formData) {
  const actor = await getActionSession();
  if (actor.error) return { error: actor.error };

  const check = validateDeleteConfirm(formData.get('confirm'));
  if (!check.ok) return { errors: { confirm: check.error } };

  const supabase = await createClient();
  const { error } = await supabase.rpc('delete_my_account');
  if (error) return { error: accountErrorMessage(error) };

  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // The account is already gone; clearing the cookie is best-effort.
  }
  redirect('/');
}
