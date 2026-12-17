// Runs before every request: refreshes the Supabase session cookie and keeps
// signed-out visitors out of /dashboard. Role checks happen again on the server
// inside each page and action, and in the database through RLS.
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { DEMO_COOKIE, getSupabaseEnv } from '@/lib/env';

function needsAuth(pathname) {
  return pathname === '/dashboard' || pathname.startsWith('/dashboard/');
}

function loginRedirect(request) {
  const url = request.nextUrl.clone();
  const target = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', target);
  return NextResponse.redirect(url);
}

export async function middleware(request) {
  const { url, anonKey } = getSupabaseEnv();

  // Demo mode: a plain cookie picks the sample role.
  if (!url || !anonKey) {
    if (needsAuth(request.nextUrl.pathname) && !request.cookies.get(DEMO_COOKIE)?.value) {
      return loginRedirect(request);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && needsAuth(request.nextUrl.pathname)) {
    const redirect = loginRedirect(request);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
