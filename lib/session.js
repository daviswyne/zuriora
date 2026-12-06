// Server-side session helpers. Every dashboard page and every server action
// calls these, so access control never depends on the browser.
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { DEMO_COOKIE, DEMO_MESSAGE, isDemoMode } from '@/lib/env';
import { DEMO_USERS } from '@/lib/demo-data';
import { dashboardPath, isValidRole } from '@/lib/roles';

// Returns { mode, user: { id, email }, profile } or null when signed out.
export const getSession = cache(async () => {
  if (isDemoMode()) {
    const store = await cookies();
    const role = store.get(DEMO_COOKIE)?.value;
    if (!isValidRole(role)) return null;
    const demo = DEMO_USERS[role];
    return { mode: 'demo', user: { id: demo.id, email: demo.email }, profile: demo.profile, isAdmin: false };
  }

  const supabase = await createClient();
  // getUser() verifies the token with Supabase; getSession() alone would trust the cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, full_name, grade_level, bio, country, created_at')
    .eq('id', user.id)
    .maybeSingle();
  if (!profile) return null;

  // is_admin is hidden from clients on purpose (column privileges); this
  // database function answers only for the signed-in caller.
  const { data: isAdmin } = await supabase.rpc('is_admin');

  return { mode: 'live', user: { id: user.id, email: user.email }, profile, isAdmin: isAdmin === true };
});

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect('/login');
  return session;
}

// Use at the top of a role-specific page. Signed-in users with a different
// role are sent to their own dashboard.
export async function requireRole(role) {
  const session = await requireSession();
  if (session.profile.role !== role) redirect(dashboardPath(session.profile.role));
  return session;
}

// Administrator-only pages. Everyone else is sent to their own dashboard.
export async function requireAdmin() {
  const session = await requireSession();
  if (!session.isAdmin) redirect(dashboardPath(session.profile.role));
  return session;
}

// Use at the top of a server action (actions are public endpoints, so they
// must authorize on their own). Returns { session } or { error }.
export async function getActionSession(allowedRoles) {
  if (isDemoMode()) return { error: DEMO_MESSAGE };
  const session = await getSession();
  if (!session) return { error: 'Your session has expired. Please sign in again.' };
  if (!allowedRoles.includes(session.profile.role)) {
    return { error: 'You do not have permission to do that.' };
  }
  return { session };
}

// Same idea for administrator-only actions.
export async function getAdminActionSession() {
  if (isDemoMode()) return { error: DEMO_MESSAGE };
  const session = await getSession();
  if (!session) return { error: 'Your session has expired. Please sign in again.' };
  if (!session.isAdmin) return { error: 'Only administrators can do that.' };
  return { session };
}
