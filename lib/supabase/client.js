'use client';
// Browser-side Supabase client, used ONLY to upload book files straight to
// storage (files can be up to 50 MB, too large to pass through the server).
// It runs with the signed-in user's own session, so the storage policies in the
// database decide what is allowed. It never holds a secret key.
import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
