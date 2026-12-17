'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getActionSession } from '@/lib/session';
import { validatePublisher } from '@/lib/validation';

// Create the publisher profile, or update it if it already exists.
export async function savePublisherAction(_prev, formData) {
  const actor = await getActionSession(['publisher']);
  if (actor.error) return { error: actor.error };
  const { session } = actor;

  const result = validatePublisher({
    name: formData.get('name'),
    description: formData.get('description'),
    website: formData.get('website'),
    contactEmail: formData.get('contactEmail'),
  });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const payload = {
    name: result.data.name,
    description: result.data.description || null,
    website: result.data.website || null,
    contact_email: result.data.contactEmail || null,
  };

  const supabase = await createClient();
  const { data: existing, error: lookupError } = await supabase
    .from('publishers')
    .select('id')
    .eq('owner_id', session.user.id)
    .maybeSingle();
  if (lookupError) return { error: 'We could not save your profile. Please try again.', values: result.data };

  const { error } = existing
    ? await supabase.from('publishers').update(payload).eq('id', existing.id)
    : await supabase.from('publishers').insert({ ...payload, owner_id: session.user.id });
  if (error) return { error: 'We could not save your profile. Please try again.', values: result.data };

  revalidatePath('/dashboard/publisher');
  return {
    success: existing ? 'Publisher profile updated.' : 'Publisher profile created.',
    values: result.data,
  };
}
