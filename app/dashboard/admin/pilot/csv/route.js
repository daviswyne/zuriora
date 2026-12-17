import { getSession } from '@/lib/session';
import { getPilotRows } from '@/lib/data';
import { pilotCsv } from '@/lib/pilot';

// Administrator only. Anonymous labels, no names or emails.
export async function GET() {
  const session = await getSession();
  if (!session || !session.isAdmin) return new Response('Not found', { status: 404 });
  const rows = await getPilotRows(session);
  return new Response(pilotCsv(rows), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="zuriora-pilot-results.csv"',
      'cache-control': 'no-store',
    },
  });
}
