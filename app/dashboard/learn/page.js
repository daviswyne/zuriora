import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import Meter from '@/components/Meter';
import { Alert, Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader, StatCard } from '@/components/ui';
import { generatePracticeAction } from '@/app/actions/learning';
import { buildRecommendations } from '@/lib/ai';
import { getBankCatalog, getMyAssignments, getMyAttempts, getMyStrictPlan, getMyTopicStats } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { DIFFICULTIES, QUESTION_COUNTS, percentLabel, scoreTone, strictPlanSummary } from '@/lib/learning';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Learn' };

export default async function LearnPage() {
  const session = await requireRole('student');
  const [catalog, attempts, topics, plan, assignments] = await Promise.all([
    getBankCatalog(session),
    getMyAttempts(session, 8),
    getMyTopicStats(session),
    getMyStrictPlan(session),
    getMyAssignments(session),
  ]);

  const subjects = [...new Set(catalog.map((c) => c.subject))].sort();
  const topicNames = [...new Set(catalog.map((c) => c.topic))].sort();
  const average = attempts.length
    ? attempts.reduce((sum, a) => sum + Number(a.score_percent), 0) / attempts.length
    : null;
  const openAssignments = assignments.filter((a) => a.attempts === 0);
  const activePlan = plan?.status === 'active' ? plan : null;
  const recommendations = buildRecommendations({ topicStats: topics, plan, openAssignments: openAssignments.length });

  return (
    <>
      <PageHeader title="Learn" description="Practise with quizzes, review with flashcards and see how you are improving.">
        <LinkButton href="/dashboard/learn/flashcards" variant="secondary">Flashcards</LinkButton>
      </PageHeader>

      {activePlan ? (
        <div className="mb-6">
          <Alert tone="warning">
            <p className="font-semibold">Strict Class is active for you</p>
            <p className="mt-1">{strictPlanSummary(activePlan)}</p>
            <Link href="/dashboard/learn/strict" className="mt-2 inline-block font-semibold underline">
              Open my Strict Class plan
            </Link>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Quizzes taken" value={attempts.length >= 8 ? '8+' : attempts.length} hint="Your latest results" />
        <StatCard label="Recent average" value={percentLabel(average)} />
        <StatCard label="Assignments to do" value={openAssignments.length} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="What to do next" description="Suggestions based on your results." />
            <ul className="space-y-2 text-sm">
              {recommendations.map((r) => (
                <li key={r.text}>
                  <Link href={r.href} className="font-medium text-brand-700 underline">{r.text}</Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardTitle title="Assignments from your teachers" />
            {assignments.length === 0 ? (
              <EmptyState title="No assignments yet">When a teacher gives your class work, it appears here.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{a.title}</p>
                      <p className="text-sm text-slate-600">
                        {a.classes?.name}
                        {a.due_at ? ` · due ${formatDate(a.due_at)}` : ''} · {a.attempts} of 3 attempts
                        {a.best !== null ? ` · best ${percentLabel(a.best)}` : ''}
                      </p>
                    </div>
                    {a.attempts < 3 ? (
                      <LinkButton href={`/dashboard/learn/quiz/${a.quiz_id}?assignment=${a.id}`} variant={a.attempts ? 'secondary' : 'primary'}>
                        {a.attempts ? 'Try again' : 'Start'}
                      </LinkButton>
                    ) : (
                      <Badge tone="slate">No attempts left</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle title="Recent results" />
            {attempts.length === 0 ? (
              <EmptyState title="No quizzes yet">Make a practice quiz on the right to get started.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <li key={a.id}>
                    <Link href={`/dashboard/learn/attempts/${a.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                      <span>
                        <span className="block font-medium text-slate-900">{a.quiz_title}</span>
                        <span className="text-sm text-slate-600">
                          {formatDate(a.submitted_at)} · {a.correct_count} of {a.total}
                        </span>
                      </span>
                      <Badge tone={scoreTone(Number(a.score_percent))}>{percentLabel(a.score_percent)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle title="Your topics" description="Accuracy by topic across all your quizzes. Weakest first." />
            {topics.length === 0 ? (
              <EmptyState title="Nothing to show yet">Take a quiz and your topic results appear here.</EmptyState>
            ) : (
              <ul className="space-y-3">
                {topics.slice(0, 10).map((t) => (
                  <li key={`${t.subject}-${t.topic}`}>
                    <p className="mb-1 text-sm text-slate-800">
                      <span className="font-medium">{t.topic}</span>
                      <span className="text-slate-600"> · {t.subject} · {t.correct} of {t.answered} right</span>
                    </p>
                    <Meter value={t.percent} label={`${t.topic} accuracy`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card>
            <CardTitle title="Make a practice quiz" description="Questions come from our question bank and are marked for you automatically." />
            <DemoLock what="Practice quizzes">
              <ActionForm
                action={generatePracticeAction}
                submitLabel="Start quiz"
                pendingLabel="Preparing…"
                fields={[
                  {
                    name: 'subject',
                    label: 'Subject',
                    type: 'select',
                    required: true,
                    placeholder: 'Choose a subject',
                    options: subjects.map((s) => ({ value: s, label: s })),
                  },
                  {
                    name: 'topic',
                    label: 'Topic (optional)',
                    type: 'select',
                    placeholder: 'Any topic',
                    options: topicNames.map((t) => ({ value: t, label: t })),
                    help: 'If the topic does not belong to the subject, we will say there are no questions.',
                  },
                  { name: 'difficulty', label: 'Difficulty', type: 'select', defaultValue: '', options: DIFFICULTIES },
                  {
                    name: 'count',
                    label: 'Number of questions',
                    type: 'select',
                    defaultValue: '10',
                    options: QUESTION_COUNTS.map((n) => ({ value: String(n), label: String(n) })),
                  },
                ]}
              />
            </DemoLock>
          </Card>
        </div>
      </div>
    </>
  );
}
