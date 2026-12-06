import { notFound } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import ActionForm from '@/components/ActionForm';
import Meter from '@/components/Meter';
import UpgradeNotice from '@/components/UpgradeNotice';
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { addClassStudentAction, createAssignmentAction, removeClassStudentAction } from '@/app/actions/learning';
import { createCompetitionAction } from '@/app/actions/community';
import {
  getAddableStudents,
  getClass,
  getClassAssignments,
  getClassProgress,
  getClassRoster,
  getClassTopicStats,
  getCompetitions,
  getMyQuizzes,
} from '@/lib/data';
import { formatDate } from '@/lib/format';
import { percentLabel } from '@/lib/learning';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Class' };

export default async function ClassPage({ params }) {
  const session = await requireRole('teacher');
  const { id } = await params;
  const cls = await getClass(session, id);
  if (!cls || cls.teacher_id !== session.user.id) notFound();

  const [progressRaw, topicsRaw, assignments, addable, quizzes, competitions] = await Promise.all([
    getClassProgress(session, id),
    getClassTopicStats(session, id),
    getClassAssignments(session, id),
    getAddableStudents(session, cls),
    getMyQuizzes(session),
    getCompetitions(session, id),
  ]);

  // null means the progress report is locked (free plan). The class list still works.
  const locked = progressRaw === null || topicsRaw === null;
  const progress = locked ? await getClassRoster(session, id) : progressRaw;
  const topics = locked ? [] : topicsRaw;

  return (
    <>
      <PageHeader
        title={cls.name}
        description={[cls.grade_level, cls.subject, cls.institutions?.name].filter(Boolean).join(' · ')}
      >
        <LinkButton href="/dashboard/teacher/classes" variant="secondary">All classes</LinkButton>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle title="Students and progress" description="Results from assignments only. Private practice is not shown to you." />
            {locked ? (
              <div className="mb-4">
                <UpgradeNotice title="Progress reports are a Premium feature">
                  Your class list below stays free. Premium (for you or your institution) shows averages, latest scores and the topics each student needs help with.
                </UpgradeNotice>
              </div>
            ) : null}
            {progress.length === 0 ? (
              <EmptyState title="No students in this class">Add students from the list on the right.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th scope="col" className="py-2 pr-3 font-medium">Student</th>
                      {locked ? null : (
                        <>
                          <th scope="col" className="py-2 pr-3 font-medium">Attempts</th>
                          <th scope="col" className="py-2 pr-3 font-medium">Average</th>
                          <th scope="col" className="py-2 pr-3 font-medium">Latest</th>
                          <th scope="col" className="py-2 font-medium">Needs help with</th>
                        </>
                      )}
                      <th scope="col" className="py-2 pl-3 font-medium"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {progress.map((p) => (
                      <tr key={p.student_id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900">{p.full_name}</td>
                        {locked ? null : (
                          <>
                            <td className="py-2.5 pr-3">{p.attempts}</td>
                            <td className="py-2.5 pr-3">{percentLabel(p.avg_percent)}</td>
                            <td className="py-2.5 pr-3">{percentLabel(p.last_percent)}</td>
                            <td className="py-2.5">{p.weak_topics?.length ? p.weak_topics.join(', ') : '—'}</td>
                          </>
                        )}
                        <td className="py-2.5 pl-3">
                          <ActionButton action={removeClassStudentAction} hidden={{ classId: cls.id, studentId: p.student_id }} label="Remove" variant="danger" confirm="Remove this student from the class?" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardTitle title="Topics to re-teach" description="Class accuracy by topic, weakest first." />
            {locked ? (
              <UpgradeNotice title="Topic results are a Premium feature" />
            ) : topics.length === 0 ? (
              <EmptyState title="No results yet">Topic results appear after students finish an assignment.</EmptyState>
            ) : (
              <ul className="space-y-3">
                {topics.map((t) => (
                  <li key={t.topic}>
                    <p className="mb-1 text-sm font-medium text-slate-800">
                      {t.topic} <span className="font-normal text-slate-600">· {t.answered} answers</span>
                    </p>
                    <Meter value={t.percent} label={`${t.topic} class accuracy`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle title="Assignments" />
            {assignments.length === 0 ? (
              <EmptyState title="No assignments yet">Create one on the right.</EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="font-medium text-slate-900">{a.title}</span>
                    <span className="text-sm text-slate-600">
                      {a.quizzes?.title}
                      {a.due_at ? ` · due ${formatDate(a.due_at)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardTitle title="Add a student" description="Only active students of this institution can be added." />
            {addable.length === 0 ? (
              <p className="text-sm text-slate-600">Every active student is already in this class (or none have joined yet).</p>
            ) : (
              <ActionForm
                action={addClassStudentAction}
                hidden={{ classId: cls.id }}
                submitLabel="Add student"
                pendingLabel="Adding…"
                fields={[
                  {
                    name: 'studentId',
                    label: 'Student',
                    type: 'select',
                    required: true,
                    placeholder: 'Choose a student',
                    options: addable.map((m) => ({
                      value: m.user_id,
                      label: `${m.profiles?.full_name ?? 'Student'}${m.profiles?.grade_level ? ` (${m.profiles.grade_level})` : ''}`,
                    })),
                  },
                ]}
              />
            )}
          </Card>

          <Card>
            <CardTitle title="Competitions" description="A friendly leaderboard on one of your quizzes. Best of 3 attempts counts." />
            {competitions.length > 0 ? (
              <ul className="mb-4 divide-y divide-slate-100 text-sm">
                {competitions.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                    <a className="font-medium text-brand-700 underline" href={`/dashboard/competitions/${c.id}`}>{c.title}</a>
                    <span className="text-slate-600">ends {formatDate(c.ends_at)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {quizzes.length === 0 ? (
              <p className="text-sm text-slate-600">Write a quiz first to start a competition.</p>
            ) : (
              <ActionForm
                action={createCompetitionAction}
                hidden={{ classId: cls.id }}
                submitLabel="Start competition"
                pendingLabel="Starting…"
                fields={[
                  { name: 'title', label: 'Name', required: true, maxLength: 100, placeholder: 'e.g. Fractions Cup' },
                  { name: 'quizId', label: 'Quiz', type: 'select', required: true, placeholder: 'Choose a quiz', options: quizzes.map((q) => ({ value: q.id, label: q.title })) },
                  { name: 'startDate', label: 'First day', type: 'date', required: true },
                  { name: 'endDate', label: 'Last day', type: 'date', required: true, help: 'At most 60 days after the first day.' },
                ]}
              />
            )}
          </Card>

          <Card>
            <CardTitle title="Give an assignment" description="Students get 3 attempts. Marking is automatic." />
            {quizzes.length === 0 ? (
              <p className="text-sm text-slate-600">
                Write a quiz first on the <a className="font-medium text-brand-700 underline" href="/dashboard/teacher/quizzes">quizzes page</a>.
              </p>
            ) : (
              <ActionForm
                action={createAssignmentAction}
                hidden={{ classId: cls.id }}
                submitLabel="Assign"
                pendingLabel="Assigning…"
                fields={[
                  { name: 'quizId', label: 'Quiz', type: 'select', required: true, placeholder: 'Choose a quiz', options: quizzes.map((q) => ({ value: q.id, label: `${q.title} (${q.quiz_questions?.[0]?.count ?? 0} questions)` })) },
                  { name: 'title', label: 'Assignment title', required: true, maxLength: 150 },
                  { name: 'instructions', label: 'Instructions (optional)', type: 'textarea', rows: 3, maxLength: 1000 },
                  { name: 'dueAt', label: 'Due date (optional)', type: 'date' },
                ]}
              />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
