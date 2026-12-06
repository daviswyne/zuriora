import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import DailyEncouragement from '@/components/DailyEncouragement';
import { Badge, Card, CardTitle, EmptyState, PageHeader, StatCard } from '@/components/ui';
import { saveCommunitySettingsAction } from '@/app/actions/community';
import { getCommunitySettings, getCompetitions, getMyAchievements, getMyPoints } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { ACHIEVEMENTS } from '@/lib/community';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Rewards' };

export default async function RewardsPage() {
  const session = await requireRole('student');
  const [points, earned, settings, competitions] = await Promise.all([
    getMyPoints(session),
    getMyAchievements(session),
    getCommunitySettings(session),
    getCompetitions(session),
  ]);
  const earnedKeys = new Map(earned.map((e) => [e.key, e.earned_at]));
  const now = Date.now();

  return (
    <>
      <PageHeader title="Rewards" description="Points and achievements for learning. They never affect your marks." />
      <DailyEncouragement session={session} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total points" value={points.total} hint="From quizzes and Strict Class" />
        <StatCard label="Earned in the last 24 hours" value={points.today} hint="Up to 100 a day from quizzes" />
        <StatCard label="Day streak" value={points.streak} hint="Days in a row with a quiz" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="Achievements" description={`${earned.length} of ${ACHIEVEMENTS.length} earned`} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const when = earnedKeys.get(a.key);
                return (
                  <li key={a.key} className={`rounded-xl border p-4 ${when ? 'border-green-200 bg-green-50' : 'border-slate-200 bg-slate-50'}`}>
                    <p className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                      {a.title}
                      {when ? <Badge tone="green">Earned</Badge> : <Badge tone="slate">Locked</Badge>}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">{a.description}</p>
                    {when ? <p className="mt-1 text-xs text-slate-600">{formatDate(when)}</p> : null}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardTitle title="Class competitions" />
            {competitions.length === 0 ? (
              <EmptyState title="No competitions yet">When a teacher starts one for your class, it appears here.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {competitions.map((c) => {
                  const live = new Date(c.starts_at).getTime() <= now && new Date(c.ends_at).getTime() >= now;
                  return (
                    <li key={c.id}>
                      <Link href={`/dashboard/competitions/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                        <span>
                          <span className="block font-medium text-slate-900">{c.title}</span>
                          <span className="text-sm text-slate-600">{c.classes?.name} · ends {formatDate(c.ends_at)}</span>
                        </span>
                        <Badge tone={live ? 'green' : 'slate'}>{live ? 'Live' : new Date(c.ends_at).getTime() < now ? 'Finished' : 'Upcoming'}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardTitle title="My settings" description="You choose what you see and what others see." />
          <DemoLock what="Settings">
            <ActionForm
              action={saveCommunitySettingsAction}
              submitLabel="Save settings"
              pendingLabel="Saving…"
              fields={[
                { name: 'encouragement', type: 'checkbox', label: 'Show a short encouragement each day', defaultValue: settings.encouragement },
                {
                  name: 'dailyVerse',
                  type: 'checkbox',
                  label: 'Also show a Bible verse each day (optional)',
                  defaultValue: settings.daily_verse,
                  help: 'Off unless you choose it. A verse is encouragement only. It never says anything about your marks.',
                },
                {
                  name: 'leaderboardName',
                  type: 'checkbox',
                  label: 'Show my first name on class leaderboards',
                  defaultValue: settings.leaderboard_name,
                  help: 'If you turn this off, classmates see “A learner”. Your teacher still sees your name.',
                },
              ]}
            />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
