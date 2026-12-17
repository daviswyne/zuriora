import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Card, CardTitle, EmptyState, LinkButton, PageHeader } from '@/components/ui';
import { createQuizAction } from '@/app/actions/learning';
import { getMyQuizzes } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { SUBJECTS } from '@/lib/library';
import { requireRole } from '@/lib/session';

export const metadata = { title: 'Quizzes' };

const EXAMPLE = `What is 2 + 2?
A) 3
B) 4
C) 5
Answer: B
Topic: Addition
Why: Two plus two makes four.

Which is a prime number?
A) 9
B) 15
C) 7
Answer: C`;

export default async function TeacherQuizzesPage() {
  const session = await requireRole('teacher');
  const quizzes = await getMyQuizzes(session);
  return (
    <>
      <PageHeader title="My quizzes" description="Write multiple-choice quizzes. Students never see the answers until they have submitted.">
        <LinkButton href="/dashboard/teacher/classes" variant="secondary">Classes</LinkButton>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardTitle title="Saved quizzes" />
          {quizzes.length === 0 ? (
            <EmptyState title="No quizzes yet">Write your first one on the right.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {quizzes.map((q) => (
                <li key={q.id} className="py-3">
                  <p className="font-medium text-slate-900">{q.title}</p>
                  <p className="text-sm text-slate-600">
                    {q.subject} · {q.quiz_questions?.[0]?.count ?? 0} questions · {formatDate(q.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="lg:col-span-3">
          <CardTitle title="New quiz" description="Separate questions with a blank line. Each needs options A, B, C… and a line “Answer: B”. Topic and Why are optional." />
          <DemoLock what="Quiz writing">
            <ActionForm
              action={createQuizAction}
              submitLabel="Save quiz"
              pendingLabel="Saving…"
              fields={[
                { name: 'title', label: 'Quiz title', required: true, maxLength: 150 },
                { name: 'subject', label: 'Subject', type: 'select', required: true, placeholder: 'Choose', options: SUBJECTS.map((s) => ({ value: s, label: s })) },
                { name: 'topic', label: 'Topic (optional)', maxLength: 100 },
                { name: 'questions', label: 'Questions', type: 'textarea', rows: 14, required: true, placeholder: EXAMPLE, help: 'You can save up to 50 questions per quiz.' },
              ]}
            />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
