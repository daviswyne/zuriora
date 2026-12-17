'use server';

import { LEGAL } from '@/lib/legal';
import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { DEMO_COOKIE, DEMO_MESSAGE, isDemoMode } from '@/lib/env';
import { dashboardPath, isValidRole, safeRedirectPath } from '@/lib/roles';
import {
  validateForgotPassword,
  validateLogin,
  validateRegistration,
  validateResetPassword,
} from '@/lib/validation';

// Prefer the configured site URL. Falling back to request headers is fine for
// local development, but production should set NEXT_PUBLIC_SITE_URL.
async function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

function signUpMessage(error) {
  switch (error?.code) {
    case 'weak_password':
      return 'That password is too weak. Try a longer one.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'email_address_invalid':
      return 'That email address cannot be used.';
    case 'user_already_exists':
    case 'email_exists':
      // Same wording as any other failure on purpose: we do not confirm which emails have accounts.
      return 'We could not create your account. If you may already have one, sign in, or use "Forgot password" to set a new password.';
    default:
      return 'We could not create your account. Please try again. If you may already have an account, sign in or use "Forgot password".';
  }
}

export async function registerAction(_prev, formData) {
  if (isDemoMode()) return { error: DEMO_MESSAGE };

  const result = validateRegistration({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
    agree: formData.get('agree'),
    guardian: formData.get('guardian'),
    under18: formData.get('under18'),
    organisation: formData.get('organisation'),
    phone: formData.get('phone'),
    note: formData.get('note'),
    proof: formData.get('proof'),
  });
  const { password, ...safeValues } = result.data; // never echo the password back
  if (!result.ok) return { errors: result.errors, values: safeValues };

  // Optional bot check (only when a Turnstile site key is configured).
  const captchaToken = formData.get('cf-turnstile-response');
  if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (typeof captchaToken !== 'string' || !captchaToken)) {
    return { error: 'Please complete the "I am a person" check, then try again.', values: safeValues };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: result.data.email,
    password,
    options: {
      ...(typeof captchaToken === 'string' && captchaToken ? { captchaToken } : {}),
      // The consent record (when and which version) is kept with the account.
      data: {
        full_name: result.data.fullName,
        // Only a REQUEST: the database always starts everyone as a student. An administrator approves the rest.
        role: result.data.role,
        under18: result.data.under18 ? 'true' : 'false',
        ...(result.data.role !== 'student'
          ? { organisation: result.data.organisation, phone: result.data.phone, note: result.data.note, proof_url: result.data.proof }
          : {}),
        terms_accepted_at: new Date().toISOString(),
        terms_version: LEGAL.lastUpdated,
      },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/dashboard`,
    },
  });
  if (error) {
    // Server-side log only (never shown to visitors): helps diagnose sign-up failures.
    console.error('signUp failed:', error.code, error.status, error.message);
    return { error: signUpMessage(error), values: safeValues };
  }

  // Email confirmation disabled: Supabase returns a session immediately.
  if (data.session) redirect('/dashboard');

  // Same message whether or not the email already exists (no account enumeration).
  return {
    success: result.data.role !== 'student'
      ? 'Almost there! Check your email for a confirmation link, then sign in. You will start as a Student. We will review your request for a ' + result.data.role + ' account and you will see the answer on your dashboard.'
      : 'Almost there! Check your email for a confirmation link, then sign in.',
    values: {},
  };
}

export async function loginAction(_prev, formData) {
  if (isDemoMode()) return { error: DEMO_MESSAGE };

  const result = validateLogin({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!result.ok) return { errors: result.errors, values: { email: result.data.email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: result.data.email,
    password: result.data.password,
  });
  if (error) {
    return {
      error:
        error.code === 'email_not_confirmed'
          ? 'Please confirm your email address before signing in.'
          : 'Invalid email or password.',
      values: { email: result.data.email },
    };
  }

  redirect(safeRedirectPath(formData.get('next')));
}

export async function logoutAction() {
  if (isDemoMode()) {
    (await cookies()).delete(DEMO_COOKIE);
  } else {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect('/');
}

export async function forgotPasswordAction(_prev, formData) {
  if (isDemoMode()) return { error: DEMO_MESSAGE };

  const result = validateForgotPassword({ email: formData.get('email') });
  if (!result.ok) return { errors: result.errors, values: result.data };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(result.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
  });

  // Always the same answer, so the form cannot be used to discover which emails have accounts.
  return {
    success: 'If an account exists for that email, a password reset link is on its way.',
    values: {},
  };
}

export async function resetPasswordAction(_prev, formData) {
  if (isDemoMode()) return { error: DEMO_MESSAGE };

  const result = validateResetPassword({
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  });
  if (!result.ok) return { errors: result.errors };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'This reset link has expired. Request a new one from the sign in page.' };
  }

  const { error } = await supabase.auth.updateUser({ password: result.data.password });
  if (error) {
    return {
      error:
        error.code === 'same_password'
          ? 'Choose a password you have not used before.'
          : 'We could not update your password. Please request a new reset link.',
    };
  }

  redirect('/dashboard');
}

// Demo mode only: pick a sample role without a database.
export async function demoLoginAction(formData) {
  if (!isDemoMode()) redirect('/login');

  const role = formData.get('role');
  if (!isValidRole(role)) redirect('/login');

  (await cookies()).set(DEMO_COOKIE, role, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
  redirect(dashboardPath(role));
}
