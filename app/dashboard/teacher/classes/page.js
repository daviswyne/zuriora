import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Alert, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { createClassAction } from '@/app/actions/learning';
import { getMyClasses, getMyMemberships } from '@/lib/data';
import { GRADES, SUBJECTS } from '@/lib/library';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Classes' };

export default async function ClassesPage() {
  const session = await requireRole('teacher');
  const [classes, memberships] = await Promise.all([getMyClasses(session), getMyMemberships(session)]);
  const active = memberships.filter((m) => m.status === 'active' && m.institutions);

  return (
    <>
      <PageHeader title="Classes" description="Group your students, give them quiz assignments and follow their progress.">
        <LinkButton href="/dashboard/teacher/quizzes" variant="secondary">My quizzes</LinkButton>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle title="My classes" />
          {classes.length === 0 ? (
            <EmptyState title="No classes yet">Create your first class on the right.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {classes.map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/teacher/classes/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                    <span>
                      <span className="block font-medium text-slate-900">{c.name}</span>
                      <span className="text-sm text-slate-600">
                        {[c.grade_level, c.subject, c.institutions?.name].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="text-sm text-slate-600">{c.class_members?.[0]?.count ?? 0} students</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle title="New class" />
          {active.length === 0 ? (
            <Alert tone="info">Join an institution first (on your Overview page). Classes belong to an approved institution.</Alert>
          ) : (
            <DemoLock what="Creating classes">
              <ActionForm
                action={createClassAction}
                submitLabel="Create class"
                pendingLabel="Creating…"
                fields={[
                  { name: 'name', label: 'Class name', required: true, maxLength: 100, placeholder: 'e.g. Grade 9 Maths' },
                  {
                    name: 'institutionId',
                    label: 'Institution',
                    type: 'select',
                    required: true,
                    defaultValue: active.length === 1 ? active[0].institutions.id : '',
                    placeholder: 'Choose',
                    options: active.map((m) => ({ value: m.institutions.id, label: m.institutions.name })),
                  },
                  { name: 'gradeLevel', label: 'Grade (optional)', type: 'select', placeholder: 'Any', options: GRADES.map((g) => ({ value: g, label: g })) },
                  { name: 'subject', label: 'Subject (optional)', type: 'select', placeholder: 'Any', options: SUBJECTS.map((s) => ({ value: s, label: s })) },
                ]}
              />
            </DemoLock>
          )}
        </Card>
      </div>
    </>
  );
}
