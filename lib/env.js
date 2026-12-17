// Developer-only sample-data mode: active only when Supabase is not configured AND
// ZURIORA_ALLOW_DEMO=true. It never touches a database. Normal sites never use it.
export const DEMO_COOKIE = 'zuriora_demo_role';

export const DEMO_MESSAGE =
  'Demo mode is read-only: nothing can be saved without a database. Connect Supabase (see README) to enable this.';

export function getSupabaseEnv() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export function isConfigured() {
  const { url, anonKey } = getSupabaseEnv();
  return Boolean(url && anonKey);
}

// Sample-data mode is for developers only and is OFF unless ZURIORA_ALLOW_DEMO=true
// is set on purpose. Real visitors never see it.
export function isDemoMode() {
  return !isConfigured() && process.env.ZURIORA_ALLOW_DEMO === 'true';
}
