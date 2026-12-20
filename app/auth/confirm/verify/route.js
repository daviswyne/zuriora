// Verifies the one-time token when the person presses the button on /auth/confirm.
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/roles';
import { CONFIRM_TYPES } from '@/lib/authlink';

export async function POST(request) {
  const { origin } = new URL(request.url);
  const form = await request.formData();
  const tokenHash = String(form.get('token_hash') || '').slice(0, 300);
  const type = String(form.get('type') || '');
  const next = safeRedirectPath(String(form.get('next') || ''), '/dashboard');

  if (tokenHash && CONFIRM_TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`, 303);
  }
  return NextResponse.redirect(`${origin}/login?error=link`, 303);
}
