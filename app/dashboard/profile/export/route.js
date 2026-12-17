import { createClient } from '@/lib/supabase/server';
import { getSession } from '@/lib/session';

// Sends the signed-in person's own data as a JSON file. Nobody else's data is included.
export async function GET() {
  const session = await getSession();
  if (!session || session.mode === 'demo') return new Response('Not found', { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('export_my_data');
  if (error || !data) return new Response('Could not prepare your data. Please try again.', { status: 500 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="my-zuriora-data.json"',
      'cache-control': 'no-store',
    },
  });
}
