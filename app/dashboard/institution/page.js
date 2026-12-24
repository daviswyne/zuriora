import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import MinorConfirmations from '@/components/MinorConfirmations';
import QueryError from '@/components/QueryError';
import Roadmap from '@/components/Roadmap';
import StreamsCard from '@/components/StreamsCard';
import { Alert, Badge, Card, CardTitle, EmptyState, PageHeader, StatCard, buttonClasses, statusBadge } from '@/components/ui';
import { approveMemberAction, removeMemberAction, saveInstitutionAction } from '@/app/actions/institution';
import { vouchTeacherAction } from '@/app/actions/trust';
import { getInstitutionMembers, getMinorsAwaiting, getOwnedInstitution, getSchoolStreams, getTeacherRequestsForMySchool } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/session';
import { INSTITUTION_TYPES } from '@/lib/validation';

export const metadata = { title: 'Institution dashboard' };

function institutionFields(institution) {
  return [
    {
      name: 'name',
      label: 'Institution name',
      type: 'text',
      required: true,
      maxLength: 120,
      defaultValue: institution?.name ?? '',
    },
    {
      name: 'type',
      label: 'Type',
      type: 'select',
      required: true,
      defaultValue: institution?.type ?? 'school',
      options: INSTITUTION_TYPES,
    },
    { name: 'country', label: 'Country', type: 'text', maxLength: 60, defaultValue: institution?.country ?? '' },
    {
      name: 'description',
      label: 'Description',
      type: 'textarea',
      maxLength: 1000,
      rows: 4,
      defaultValue: institution?.description ?? '',
    },
  ];
}

function MemberRow({ member, isLive }) {
  return (
    <tr>
      <td className="py-2.5 pr-4 font-medium text-slate-900">{member.profiles?.full_name}</td>
      <td className="py-2.5 pr-4 capitalize text-slate-700">{member.role}</td>
      <td className="py-2.5 pr-4 text-slate-700">{member.profiles?.grade_level || '—'}</td>
      <td className="py-2.5 pr-4">{statusBadge(member.status)}</td>
      <td className="py-2.5">
        {isLive ? (
          <div className="flex gap-2">
            {member.status === 'pending' ? (
              <form action={approveMemberAction}>
                <input type="hidden" name="membershipId" value={member.id} />
                <button type="submit" className={buttonClasses('primary', 'px-3 py-1.5')}>
                  Approve
                </button>
              </form>
            ) : null}
            <form action={removeMemberAction}>
              <input type="hidden" name="membershipId" value={member.id} />
              <button type="submit" className={buttonClasses('danger', 'px-3 py-1.5')}>
                {member.status === 'pending' ? 'Reject' : 'Remove'}
              </button>
            </form>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
    </tr>
  );
}

export default async function InstitutionDashboard({ searchParams }) {
  const session = await requireRole('institution');
  const params = await searchParams;
  const institution = await getOwnedInstitution(session);

  if (!institution) {
    return (
      <>
        <PageHeader
          title="Set up your institution"
          description="Create your institution profile to get a join code for your teachers and students."
        />
        <QueryError code={params?.error} />
        <div className="max-w-xl">
          <Card>
            <DemoLock what="Creating an institution">
              <ActionForm
                action={saveInstitutionAction}
                submitLabel="Create institution"
                pendingLabel="Creating…"
                fields={institutionFields(null)}
              />
            </DemoLock>
          </Card>
        </div>
      </>
    );
  }

  const [members, minors, teacherRequests, streamData] = await Promise.all([
    getInstitutionMembers(session, institution.id),
    getMinorsAwaiting(session),
    getTeacherRequestsForMySchool(session),
    getSchoolStreams(session, institution.id),
  ]);
  const isLive = session.mode === 'live';
  const pending = members.filter((m) => m.status === 'pending');
  const countActive = (role) => members.filter((m) => m.role === role && m.status === 'active').length;

  return (
    <>
      <PageHeader title={institution.name} description="Manage who belongs to your institution.">
        <Badge>{institution.type.replace('_', ' ')}</Badge>
      </PageHeader>
      <QueryError code={params?.error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active students" value={countActive('student')} />
        <StatCard label="Active teachers" value={countActive('teacher')} />
        <StatCard label="Waiting for approval" value={pending.length} />
      </div>

      <div className="mt-6 space-y-6">
        <MinorConfirmations minors={minors} />
        {teacherRequests.length > 0 ? (
          <Card>
            <CardTitle
              title="People who say they teach at your school"
              description="If you know them, vouch for them. This tells the Zuriora administrator that your school knows them. The administrator still makes the final decision."
            />
            <ul className="divide-y divide-slate-100">
              {teacherRequests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium text-slate-900">{r.full_name}</span>
                    <span className="block text-sm text-slate-600">asked {formatDate(r.created_at)}{r.note ? ` · “${r.note}”` : ''}</span>
                  </span>
                  {r.vouched ? <Badge>You vouched</Badge> : (
                    <ActionForm action={vouchTeacherAction} hidden={{ requestId: r.id }} submitLabel="I know this teacher" pendingLabel="Saving…" fields={[]} />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle
              title="Join code"
              description="Share this code with teachers and students. They still need your approval before they join."
            />
            <p
              className="select-all rounded-xl bg-brand-50 px-4 py-4 text-center font-mono text-3xl font-bold tracking-widest text-brand-800"
              aria-label={`Join code ${institution.join_code.split('').join(' ')}`}
            >
              {institution.join_code}
            </p>
          </Card>

          <StreamsCard
            institutionId={institution.id}
            streams={streamData.streams}
            coordinators={streamData.coordinators}
            teachers={members.filter((m) => m.role === 'teacher' && m.status === 'active')}
            isLive={isLive}
          />

          <Card>
            <CardTitle title="Members" description="Teachers and students who joined or asked to join." />
            {!isLive ? (
              <div className="mb-4">
                <Alert tone="warning">Approving and removing members is turned off in demo mode.</Alert>
              </div>
            ) : null}
            {members.length === 0 ? (
              <EmptyState title="Nobody has joined yet">Share your join code to get started.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th scope="col" className="py-2 pr-4 font-medium">Name</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Role</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Grade</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                      <th scope="col" className="py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((member) => (
                      <MemberRow key={member.id} member={member} isLive={isLive} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">Last updated {formatDate(new Date().toISOString())}</p>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardTitle title="Institution profile" />
            <DemoLock what="Editing the profile">
              <ActionForm
                action={saveInstitutionAction}
                submitLabel="Save changes"
                fields={institutionFields(institution)}
              />
            </DemoLock>
          </Card>
          <Roadmap role="institution" />
        </div>
      </div>
    </>
  );
}
