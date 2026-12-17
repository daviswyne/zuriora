import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Alert, Badge, Card, CardTitle, EmptyState, PageHeader } from '@/components/ui';
import { createProjectAction } from '@/app/actions/ksef';
import { getMyKsefProjects } from '@/lib/data';
import { JSS_CATEGORIES, KSEF_LEVELS, SENIOR_CATEGORIES } from '@/lib/ksef';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'My science projects' };

export default async function ProjectsPage() {
  const session = await requireRole('student');
  const projects = await getMyKsefProjects(session);
  const allCategories = [...new Set([...JSS_CATEGORIES, ...SENIOR_CATEGORIES])];
  return (
    <>
      <PageHeader title="My science projects" description="Write your KSEF project report section by section, check it against the 80-mark score sheet, and let your teacher read and score it." />
      <Alert tone="info">This is a practice workspace based on the public KSEF score sheet. Your school, county or national KSEF organisers make the real decisions and may use different forms.</Alert>
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle title="Your projects" description="You can have up to 5." />
          {projects.length === 0 ? <EmptyState title="No projects yet">Start one on the right.</EmptyState> : (
            <ul className="divide-y divide-slate-100">
              {projects.map((p) => (
                <li key={p.id} className="py-3">
                  <Link href={`/dashboard/projects/${p.id}`} className="font-semibold text-brand-700 hover:underline">{p.title}</Link>
                  <p className="text-sm text-slate-600"><Badge>{p.level === 'jss' ? 'JSS' : 'Senior'}</Badge> {p.category} · updated {formatDate(p.updated_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle title="Start a project" />
          <DemoLock what="Creating a project">
            <ActionForm action={createProjectAction} submitLabel="Create project" pendingLabel="Creating…"
              fields={[
                { name: 'title', label: 'Project title', type: 'text', required: true, maxLength: 150 },
                { name: 'level', label: 'Level', type: 'select', required: true, options: KSEF_LEVELS },
                { name: 'category', label: 'Category', type: 'select', required: true, help: 'JSS categories: the first six. Senior school: all 18.',
                  options: allCategories.map((c) => ({ value: c, label: c })) },
              ]} />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
