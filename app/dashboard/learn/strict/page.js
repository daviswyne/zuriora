import Link from 'next/link';
import ActionButton from '@/components/ActionButton';
import { Alert, Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { startStrictSessionAction } from '@/app/actions/learning';
import { getMyStrictPlan } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { percentLabel, strictPlanSummary } from '@/lib/learning';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Strict Class' };

export default async function StrictPage() {
  const session = await requireRole('student');
  const plan = await getMyStrictPlan(session);
  const active = plan?.status === 'active';

  return (
    <>
      <PageHeader
        title="Strict Class"
        description="A firm, fair plan that opens when recent scores drop. It is about getting back on track, not about blame."
      >
        <LinkButton href="/dashboard/learn" variant="secondary">Back to Learn</LinkButton>
      </PageHeader>

      {!plan ? (
        <EmptyState title="You are not in Strict Class">
          It opens only if your last three quiz scores average below 60%, or drop sharply. Keep practising and you will
          probably never see it.
        </EmptyState>
      ) : active ? (
        <div className="space-y-6">
          <Alert tone="warning">{strictPlanSummary(plan)}</Alert>

          <Card>
            <CardTitle title="Your plan" />
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-600">Where you started</dt>
                <dd className="text-xl font-semibold text-slate-900">{percentLabel(plan.baseline_percent)}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Target to finish</dt>
                <dd className="text-xl font-semibold text-slate-900">{percentLabel(plan.target_percent)}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Best retest so far</dt>
                <dd className="text-xl font-semibold text-slate-900">{percentLabel(plan.best_retest)}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <p className="text-sm font-medium text-slate-800">Topics to strengthen</p>
              <p className="mt-1 flex flex-wrap gap-2">
                {plan.weak_topics.length ? plan.weak_topics.map((t) => <Badge key={t} tone="amber">{t}</Badge>) : 'None found yet'}
              </p>
            </div>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardTitle title="Step 1: Practise" description="A set of questions on your weak topics. Take it as often as you like." />
              <ActionButton action={startStrictSessionAction} hidden={{ kind: 'practice' }} label="Start practice set" pendingLabel="Preparing…" variant="primary" />
              {plan.practice_quiz_id ? (
                <p className="mt-3 text-sm">
                  <Link className="font-medium text-brand-700 underline" href={`/dashboard/learn/quiz/${plan.practice_quiz_id}`}>Continue your last practice set</Link>
                </p>
              ) : null}
            </Card>
            <Card>
              <CardTitle title="Step 2: Retest" description={`Score ${plan.target_percent}% or more to finish Strict Class. You can retest again if you miss it.`} />
              <ActionButton action={startStrictSessionAction} hidden={{ kind: 'retest' }} label="Start retest" pendingLabel="Preparing…" variant="primary" />
              <p className="mt-3 text-sm text-slate-600">Retests taken: {plan.retests_taken}</p>
              {plan.retest_quiz_id ? (
                <p className="mt-1 text-sm">
                  <Link className="font-medium text-brand-700 underline" href={`/dashboard/learn/quiz/${plan.retest_quiz_id}`}>Open your waiting retest</Link>
                </p>
              ) : null}
            </Card>
          </div>
        </div>
      ) : (
        <Alert tone="success">
          You finished Strict Class on {formatDate(plan.recovered_at)} with a retest score of {percentLabel(plan.best_retest)}. Well
          done. That took real effort.
        </Alert>
      )}
    </>
  );
}
