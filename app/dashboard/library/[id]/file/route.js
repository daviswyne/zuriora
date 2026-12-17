import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getBook } from '@/lib/data';
import { FILE_KINDS } from '@/lib/library';
import { getSession } from '@/lib/session';

// Opens a book file. The browser never sees a permanent link: after checking
// the sign-in, we ask storage for a link that works for 60 seconds. Storage
// applies the database access rules itself, so a book the person may not read
// simply returns no link.
export async function GET(request, { params }) {
  const { id } = await params;
  const origin = request.nextUrl.origin;
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL('/login', origin));
  if (session.mode === 'demo') return NextResponse.redirect(new URL(`/dashboard/library/${id}`, origin));

  const kind = request.nextUrl.searchParams.get('kind') === 'preview' ? 'preview' : 'file';
  const spec = FILE_KINDS[kind];

  const book = await getBook(session, id);
  const path = book?.[spec.column];
  const back = new URL(`/dashboard/library/${id}?notice=locked`, origin);
  if (!book || !path) return NextResponse.redirect(back);

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(spec.bucket).createSignedUrl(path, 60);
  if (error || !data?.signedUrl) return NextResponse.redirect(back);

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
