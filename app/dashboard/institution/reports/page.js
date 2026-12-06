import { Card, CardTitle, EmptyState, PageHeader } from '@/components/ui';
import { getInstitutionClasses } from '@/lib/data';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  const session = await requireRole('institution');
  const classes = await getInstitutionClasses(session);
  const students = classes.reduce((sum, c) => sum + (c.class_members?.[0]?.count ?? 0), 0);
  return (
    <>
      <PageHeader title="Reports" description="An overview of the classes your teachers run. Individual quiz answers stay with each student and their teacher." />
      <Card>
        <CardTitle title="Classes" description={`${classes.length} classes · ${students} class places`} />
        {classes.length === 0 ? (
          <EmptyState title="No classes yet">When your teachers create classes, they appear here.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th scope="col" className="py-2 pr-4 font-medium">Class</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Teacher</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Grade</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Subject</th>
                  <th scope="col" className="py-2 font-medium">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classes.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2.5 pr-4">{c.profiles?.full_name ?? '—'}</td>
                    <td className="py-2.5 pr-4">{c.grade_level || '—'}</td>
                    <td className="py-2.5 pr-4">{c.subject || '—'}</td>
                    <td className="py-2.5">{c.class_members?.[0]?.count ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
