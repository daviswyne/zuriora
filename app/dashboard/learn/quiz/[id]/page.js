import { notFound } from 'next/navigation';
import QuizTaker from '@/components/QuizTaker';
import { Alert, Badge, PageHeader } from '@/components/ui';
import { getQuizForTaking } from '@/lib/data';
import { isUuid } from '@/lib/validation';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Quiz' };

export default async function QuizPage({ params, searchParams }) {
  const session = await requireSession();
  const { id } = await params;
  const query = await searchParams;
  if (session.mode === 'demo') {
    return <Alert tone="warning">Quizzes are turned off in demo mode because there is no database. Connect Supabase to use them.</Alert>;
  }
  const quiz = await getQuizForTaking(session, id);
  if (!quiz || quiz.quiz_questions.length === 0) notFound();
  const assignmentId = isUuid(query?.assignment) ? query.assignment : null;

  return (
    <>
      <PageHeader title={quiz.title} description={`${quiz.quiz_questions.length} questions · ${quiz.subject}${quiz.topic ? ` · ${quiz.topic}` : ''}`}>
        {quiz.source === 'strict' ? <Badge tone="amber">Strict Class</Badge> : null}
      </PageHeader>
      <QuizTaker quiz={quiz} assignmentId={assignmentId} />
    </>
  );
}
