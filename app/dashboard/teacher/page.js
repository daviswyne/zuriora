import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import MinorConfirmations from '@/components/MinorConfirmations';
import QueryError from '@/components/QueryError';
import Roadmap from '@/components/Roadmap';
import { Card, CardTitle, EmptyState, PageHeader, StatCard, buttonClasses, statusBadge } from '@/components/ui';
import { joinInstitutionAction, leaveInstitutionAction } from '@/app/actions/institution';
import { respondToAssignmentAction } from '@/app/actions/streams';
import { getMinorsAwaiting, getMyMemberships, getMyStreamAssignments, getTeacherRoster } from '@/lib/data';
import { formatDate, institutionTypeLabel } from '@/lib/format';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Teacher dashboard' };

export default async function TeacherDashboard({ searchParams }) {
  const session = await requireRole('teacher');
  const params = await searchParams;
  const [memberships, roster, minors, assignments] = await Promise.all([getMyMemberships(session), getTeacherRoster(session), getMinorsAwaiting(session), getMyStreamAssignments(session)]);
  const active = memberships.filter((m) => m.status === 'active');

  return (
    <>
      <PageHeader
        title={`Welcome, ${session.profile.full_name}`}
        description="Join your institution to see the students you teach. Then create classes, write quizzes and follow your students' progress."
      />
      <QueryError code={params?.error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Institutions" value={active.length} />
        <StatCard label="Students you can see" value={roster.length} hint="Active students in your institutions" />
        <StatCard label="Pending requests" value={memberships.length - active.length} />
      </div>

      <div className="mt-6"><MinorConfirmations minors={minors} /></div>

      {assignments.length > 0 ? (
        <div className="mt-6">
          <Card>
            <CardTitle title="Your streams" description="Streams your school has assigned to you. Accept to confirm, or decline if this is not for you." />
            <ul className="divide-y divide-slate-100">
              {assignments.map((a) => (
                <li key={`${a.stream_id}-${a.role}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>
                    <span className="font-medium text-slate-900">{a.grade_name} {a.stream_name}</span>
                    <span className="block text-sm text-slate-600">{a.role === 'class_teacher' ? 'Class teacher' : 'Subject teacher'}</span>
                  </span>
                  {a.status === 'pending' ? (
                    <div className="flex gap-2">
                      <ActionForm action={respondToAssignmentAction} hidden={{ streamId: a.stream_id, accept: 'true' }} submitLabel="Accept" pendingLabel="Saving…" fields={[]} />
                      <ActionForm action={respondToAssignmentAction} hidden={{ streamId: a.stream_id, accept: 'false' }} submitLabel="Decline" pendingLabel="Saving…" fields={[]} />
                    </div>
                  ) : (
                    statusBadge(a.status)
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="Students" description="Students from institutions where you are an approved teacher." />
            {roster.length === 0 ? (
              <EmptyState title="No students to show yet">
                Once an institution approves you and its students join, they appear here.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th scope="col" className="py-2 pr-4 font-medium">Name</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Grade</th>
                      <th scope="col" className="py-2 font-medium">Institution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roster.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{row.profiles?.full_name}</td>
                        <td className="py-2.5 pr-4 text-slate-700">{row.profiles?.grade_level || '—'}</td>
                        <td className="py-2.5 text-slate-700">{row.institutions?.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardTitle title="My institutions" />
            {memberships.length === 0 ? (
              <EmptyState title="You have not joined an institution yet">
                Ask your institution for its join code, then enter it on the right.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {memberships.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{m.institutions?.name}</p>
                      <p className="text-sm text-slate-600">
                        {institutionTypeLabel(m.institutions?.type)} · Requested {formatDate(m.created_at)}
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
            <CardTitle title="Join an institution" description="Enter the 8-character code from your institution." />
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
          <Roadmap role="teacher" />
        </div>
      </div>
    </>
  );
}
