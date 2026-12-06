import { notFound } from 'next/navigation';
import { Alert, Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { getCompetition, getLeaderboard } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { percentLabel } from '@/lib/learning';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Competition' };

export default async function CompetitionPage({ params }) {
  const session = await requireSession();
  const { id } = await params;
  if (session.mode === 'demo') return <Alert tone="warning">Competitions are not available in demo mode.</Alert>;
  const competition = await getCompetition(session, id);
  if (!competition) notFound();
  const rows = await getLeaderboard(session, id);
  const now = Date.now();
  const live = new Date(competition.starts_at).getTime() <= now && new Date(competition.ends_at).getTime() >= now;
  const isStudent = session.profile.role === 'student';

  return (
    <>
      <PageHeader
        title={competition.title}
        description={`${competition.classes?.name ?? 'Class'} · ${formatDate(competition.starts_at)} to ${formatDate(competition.ends_at)}`}
      >
        <Badge tone={live ? 'green' : 'slate'}>{live ? 'Live' : new Date(competition.ends_at).getTime() < now ? 'Finished' : 'Upcoming'}</Badge>
        {isStudent && live ? (
          <LinkButton href={`/dashboard/learn/quiz/${competition.quiz_id}?assignment=${competition.assignment_id}`}>Take part</LinkButton>
        ) : null}
      </PageHeader>

      <Card>
        <CardTitle
          title="Leaderboard"
          description="Your best of 3 attempts counts. Only attempts made while the competition is open are included. Ties go to whoever reached the score first."
        />
        {rows.length === 0 ? (
          <EmptyState title="No scores yet">Be the first to take part.</EmptyState>
        ) : (
          <ol className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={`${r.rank}-${r.display_name}`} className={`flex items-center justify-between gap-3 py-3 ${r.is_me ? 'font-semibold' : ''}`}>
                <span className="flex items-center gap-3">
                  <span className="w-8 text-right text-slate-500">{r.rank}</span>
                  <span className="text-slate-900">{r.display_name}</span>
                </span>
                <span className="text-sm text-slate-700">
                  {percentLabel(r.best_percent)} · {r.attempts} attempt{Number(r.attempts) === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
