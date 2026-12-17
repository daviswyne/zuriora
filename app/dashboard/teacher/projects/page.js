import Link from 'next/link';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui';
import { getTeacherKsefProjects } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Student science projects' };

export default async function TeacherProjectsPage() {
  const session = await requireRole('teacher');
  const projects = await getTeacherKsefProjects(session);
  return (
    <>
      <PageHeader title="Student science projects" description="KSEF project reports from students in your classes. Open one to read it and give a score and feedback." />
      <Card>
        {projects.length === 0 ? <EmptyState title="No projects yet">Projects from students in your classes appear here.</EmptyState> : (
          <ul className="divide-y divide-slate-100">
            {projects.map((p) => (
              <li key={p.id} className="py-3">
                <Link href={`/dashboard/projects/${p.id}`} className="font-semibold text-brand-700 hover:underline">{p.title}</Link>
                <p className="text-sm text-slate-600">{p.student_name} · <Badge>{p.level === 'jss' ? 'JSS' : 'Senior'}</Badge> {p.category} · updated {formatDate(p.updated_at)} · {p.teacher_total == null ? 'not scored yet' : `your score ${p.teacher_total}/80`}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
