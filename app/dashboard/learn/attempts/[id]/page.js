import { notFound } from 'next/navigation';
import { Alert, Badge, Card, LinkButton, PageHeader } from '@/components/ui';
import { getAttempt } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { OPTION_LETTERS, percentLabel, scoreMessage, scoreTone } from '@/lib/learning';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Quiz result' };

export default async function AttemptPage({ params }) {
  const session = await requireSession();
  const { id } = await params;
  if (session.mode === 'demo') return <Alert tone="warning">Results are not available in demo mode.</Alert>;
  const attempt = await getAttempt(session, id);
  if (!attempt) notFound();
  const percent = Number(attempt.score_percent);
  const mine = attempt.user_id === session.user.id;

  return (
    <>
      <PageHeader title={attempt.quiz_title} description={`Taken ${formatDate(attempt.submitted_at)}`}>
        {mine ? <LinkButton href="/dashboard/learn" variant="secondary">Back to Learn</LinkButton> : null}
      </PageHeader>

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-4xl font-bold text-brand-700">{percentLabel(percent)}</p>
          <Badge tone={scoreTone(percent)}>
            {attempt.correct_count} of {attempt.total} correct
          </Badge>
        </div>
        {mine ? <p className="mt-3 text-slate-700">{scoreMessage(percent)}</p> : null}
      </Card>

      <ol className="space-y-4">
        {attempt.attempt_answers.map((a, i) => (
          <li key={a.id}>
            <Card>
              <p className="flex items-start justify-between gap-3 font-semibold text-slate-900">
                <span>{i + 1}. {a.prompt}</span>
                <Badge tone={a.is_correct ? 'green' : 'amber'}>{a.is_correct ? 'Correct' : 'Review'}</Badge>
              </p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {a.options.map((option, idx) => {
                  const right = idx === a.correct_index;
                  const chosen = idx === a.chosen_index;
                  return (
                    <li
                      key={idx}
                      className={`rounded-lg border px-3 py-2 ${
                        right ? 'border-green-300 bg-green-50' : chosen ? 'border-amber-300 bg-amber-50' : 'border-slate-200'
                      }`}
                    >
                      <span className="font-semibold">{OPTION_LETTERS[idx]}.</span> {option}
                      {right ? <span className="ml-2 font-medium text-green-800">Correct answer</span> : null}
                      {chosen && !right ? <span className="ml-2 font-medium text-amber-900">Your answer</span> : null}
                    </li>
                  );
                })}
              </ul>
              {a.chosen_index === null ? <p className="mt-2 text-sm text-slate-600">You did not answer this question.</p> : null}
              {a.explanation ? <p className="mt-3 text-sm text-slate-700"><span className="font-medium">Why:</span> {a.explanation}</p> : null}
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}
