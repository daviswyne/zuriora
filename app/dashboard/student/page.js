import ActionForm from '@/components/ActionForm';
import DailyEncouragement from '@/components/DailyEncouragement';
import DemoLock from '@/components/DemoLock';
import QueryError from '@/components/QueryError';
import Roadmap from '@/components/Roadmap';
import { Card, CardTitle, EmptyState, LinkButton, PageHeader, StatCard, buttonClasses, statusBadge } from '@/components/ui';
import { joinInstitutionAction, leaveInstitutionAction } from '@/app/actions/institution';
import { getMyMemberships } from '@/lib/data';
import { formatDate, institutionTypeLabel } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';

export const metadata = { title: 'Student dashboard' };

export default async function StudentDashboard({ searchParams }) {
  const session = await requireRole('student');
  const params = await searchParams;
  const memberships = await getMyMemberships(session);
  const active = memberships.filter((m) => m.status === 'active').length;
  const lang = await getLang();
  const firstName = session.profile.full_name.split(' ')[0];

  return (
    <>
      <PageHeader
        title={`${tr(lang, 'student.welcome')} ${firstName}`}
        description="Practise with quizzes and flashcards, browse the digital library, and join your school to connect with your teachers."
      >
        <LinkButton href="/dashboard/learn">Start learning</LinkButton>
      </PageHeader>
      <QueryError code={params?.error} />
      <DailyEncouragement session={session} />

      <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
        Are you a teacher, a school or a publisher?{' '}
        <a href="/dashboard/apply" className="font-semibold text-brand-700 underline">Ask for the right account type</a>
        . An administrator checks each request.
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Grade level" value={session.profile.grade_level || '—'} hint="Edit this on your profile" />
        <StatCard label="Institutions joined" value={active} />
        <StatCard
          label="Pending requests"
          value={memberships.length - active}
          hint="Waiting for an institution to approve"
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="My institutions" description="Schools and colleges you have joined or asked to join." />
            {memberships.length === 0 ? (
              <EmptyState title="You have not joined an institution yet">
                Ask your school for its join code, then enter it on the right.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {memberships.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{m.institutions?.name}</p>
                      <p className="text-sm text-slate-600">
                        {institutionTypeLabel(m.institutions?.type)}
                        {m.institutions?.country ? ` · ${m.institutions.country}` : ''} · Requested{' '}
                        {formatDate(m.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {statusBadge(m.status)}
                      {session.mode === 'live' ? (
                        <form action={leaveInstitutionAction}>
                          <input type="hidden" name="membershipId" value={m.id} />
                          <button type="submit" className={buttonClasses('secondary', 'px-3 py-1.5')}>
                            {m.status === 'active' ? 'Leave' : 'Cancel request'}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardTitle title="Join an institution" description="Enter the 8-character code your school gave you." />
            <DemoLock what="Joining an institution">
              <ActionForm
                action={joinInstitutionAction}
                submitLabel="Request to join"
                pendingLabel="Sending…"
                fields={[
                  {
                    name: 'code',
                    label: 'Join code',
                    type: 'text',
                    required: true,
                    maxLength: 8,
                    placeholder: 'e.g. A1B2C3D4',
                    autoComplete: 'off',
                  },
                ]}
              />
            </DemoLock>
          </Card>
          <Roadmap role="student" />
        </div>
      </div>
    </>
  );
}
