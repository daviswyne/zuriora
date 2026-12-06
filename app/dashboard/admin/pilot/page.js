import Link from 'next/link';
import Meter from '@/components/Meter';
import { Alert, Card, CardTitle, EmptyState, LinkButton, PageHeader, StatCard } from '@/components/ui';
import { getPilotRows } from '@/lib/data';
import { normaliseRows, summarizePilot } from '@/lib/pilot';
import { requireAdmin } from '@/lib/session';

export const metadata = { title: 'Pilot results' };

const dash = (v, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);

export default async function PilotPage() {
  const session = await requireAdmin();
  const raw = await getPilotRows(session);
  const rows = normaliseRows(raw);
  const s = summarizePilot(raw);

  return (
    <>
      <PageHeader
        title="Pilot results"
        description="Anonymous results from the students who tested Zuriora, for your project report and display board."
      >
        <LinkButton href="/dashboard/admin" variant="secondary">Back to Admin</LinkButton>
        {rows.length > 0 ? <LinkButton href="/dashboard/admin/pilot/csv" variant="secondary">Download CSV</LinkButton> : null}
      </PageHeader>

      <div className="mb-6">
        <Alert tone="info">
          Students appear as S1, S2, … with no names or emails. “Before” is the average of a student’s first 3 quizzes and “after” the average of their latest 3,
          shown only for students with 6 or more quizzes. These numbers show what happened in your pilot. They do not prove Zuriora caused it,
          because a small group with no comparison group cannot show that. Say so in your report.
        </Alert>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No student results yet">
            When students take quizzes, their anonymous results appear here. Plan the pilot in <Link href="/dashboard/admin" className="font-medium text-brand-700 underline">Admin</Link> and in docs/PILOT_PLAN.md.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Students" value={s.students} hint={`${s.quizzes} quizzes taken`} />
            <StatCard label="With before and after" value={s.pairedStudents} hint="6 or more quizzes" />
            <StatCard label="Average change" value={s.avgChange === null ? '—' : `${s.avgChange > 0 ? '+' : ''}${s.avgChange}`} hint="percentage points, after minus before" />
            <StatCard label="Improved" value={s.improvedShare === null ? '—' : `${s.improvedShare}%`} hint={`${s.improvedStudents} of ${s.pairedStudents} students`} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardTitle title="Before and after" description="Average score of the first 3 quizzes and of the latest 3." />
              {s.pairedStudents === 0 ? (
                <EmptyState title="Not enough quizzes yet">A student needs at least 6 quizzes to be compared.</EmptyState>
              ) : (
                <div className="space-y-3">
                  <div>
                    <p className="mb-1 text-sm font-medium text-slate-800">Before (first 3 quizzes)</p>
                    <Meter value={s.avgFirst3} label="Average score before" />
                  </div>
                  <div>
                    <p className="mb-1 text-sm font-medium text-slate-800">After (latest 3 quizzes)</p>
                    <Meter value={s.avgLast3} label="Average score after" />
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <CardTitle title="Strict Class" description="Students whose scores dropped and who were given a recovery plan." />
              {s.strictPlans === 0 ? (
                <EmptyState title="No Strict Class plans yet">Plans open when a student’s recent average is below 60% or drops sharply.</EmptyState>
              ) : (
                <>
                  <p className="text-sm text-slate-800">
                    {s.strictPlans} {s.strictPlans === 1 ? 'plan' : 'plans'} for {s.strictStudents} {s.strictStudents === 1 ? 'student' : 'students'};{' '}
                    {s.strictRecovered} recovered by passing the retest.
                  </p>
                  {s.retestedStudents > 0 ? (
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="mb-1 text-sm font-medium text-slate-800">Score that opened the plan</p>
                        <Meter value={s.avgBaseline} label="Average score when the plan opened" />
                      </div>
                      <div>
                        <p className="mb-1 text-sm font-medium text-slate-800">Best retest score</p>
                        <Meter value={s.avgBestRetest} label="Average best retest score" />
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </Card>
          </div>

          <div className="mt-6">
            <Card>
              <CardTitle title="Each student" description="Anonymous labels only." />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th scope="col" className="py-2 pr-4 font-medium">Student</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Quizzes</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Before</th>
                      <th scope="col" className="py-2 pr-4 font-medium">After</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Change</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Strict plans</th>
                      <th scope="col" className="py-2 font-medium">Recovered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.label}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{r.label}</td>
                        <td className="py-2.5 pr-4">{r.attempts}</td>
                        <td className="py-2.5 pr-4">{dash(r.first3, '%')}</td>
                        <td className="py-2.5 pr-4">{dash(r.last3, '%')}</td>
                        <td className="py-2.5 pr-4">{r.change === null ? '—' : `${r.change > 0 ? '+' : ''}${r.change}`}</td>
                        <td className="py-2.5 pr-4">{r.plans}</td>
                        <td className="py-2.5">{r.recovered}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
