import AiPanel from '@/components/AiPanel';
import DemoLock from '@/components/DemoLock';
import { Alert, Card, CardTitle, PageHeader } from '@/components/ui';
import { askHomeworkAction, askTutorAction, generateAiQuizAction } from '@/app/actions/ai';
import { AI_SUBJECTS, aiConfigured } from '@/lib/ai';
import { getMyPlan } from '@/lib/data';
import { FREE_LIMITS, PREMIUM_LIMITS } from '@/lib/plans';
import Link from 'next/link';
import { DIFFICULTIES } from '@/lib/learning';
import { requireSession } from '@/lib/session';
import { redirect } from 'next/navigation';

export const metadata = { title: 'AI helper' };

const subjectField = { name: 'subject', label: 'Subject', type: 'select', required: true, placeholder: 'Choose a subject', options: AI_SUBJECTS.map((s) => ({ value: s, label: s })) };

export default async function AiPage() {
  const session = await requireSession();
  if (!['student', 'teacher'].includes(session.profile.role)) redirect('/dashboard');
  const live = aiConfigured();
  const plan = await getMyPlan(session);
  const limits = plan.isPremium ? PREMIUM_LIMITS : FREE_LIMITS;

  return (
    <>
      <PageHeader title="AI helper" description="Get a clear explanation, a hint on homework, or a quick practice quiz." />
      {!live ? (
        <div className="mb-6">
          <Alert tone="info">
            The AI service is not connected yet, so you will see short built-in answers. The site owner can connect it by adding an AI key (see the README).
          </Alert>
        </div>
      ) : null}
      <div className="mb-6">
        <Alert tone="info">
          {plan.isPremium
            ? `Premium: up to ${limits.aiPerHour} questions an hour and ${limits.aiPerDay} a day, and ${limits.aiQuizPerDay} AI quizzes a day.`
            : `Free plan: up to ${limits.aiPerHour} questions an hour and ${limits.aiPerDay} a day, and ${limits.aiQuizPerDay} AI quiz a day. `}
          {!plan.isPremium ? <Link href="/dashboard/pricing" className="font-medium underline">See Premium</Link> : null}
        </Alert>
      </div>
      {!aiConfigured() ? (
        <div className="mb-6">
          <Alert tone="info">The AI helper is not switched on yet. AI quizzes use the built-in question bank until it is.</Alert>
        </div>
      ) : null}
      <div className="mb-6">
        <Alert tone="warning">
          Do not share your full name, phone number, address or passwords here. AI can make mistakes, so check important answers. You can ask a limited number of questions each hour.
        </Alert>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle title="AI Tutor" description="Ask about any topic and get a step-by-step explanation." />
          <DemoLock what="The AI Tutor">
            <AiPanel
              action={askTutorAction}
              submitLabel="Ask the tutor"
              fields={[subjectField, { name: 'question', label: 'Your question', type: 'textarea', required: true, rows: 4, maxLength: 1500, placeholder: 'e.g. Why does ice float on water?' }]}
            />
          </DemoLock>
        </Card>
        <Card>
          <CardTitle title="Homework Helper" description="Get hints, not just answers, so you really learn it." />
          <DemoLock what="The Homework Helper">
            <AiPanel
              action={askHomeworkAction}
              submitLabel="Get a hint"
              fields={[
                subjectField,
                { name: 'question', label: 'The homework question', type: 'textarea', required: true, rows: 3, maxLength: 1500 },
                { name: 'attempt', label: 'What you tried so far (optional)', type: 'textarea', rows: 3, maxLength: 1500, help: 'Sharing your attempt gets you better help.' },
              ]}
            />
          </DemoLock>
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle
            title="AI practice quiz"
            description="Makes a short quiz on any topic. AI quizzes are for practice only: they do not earn points. You can make 5 a day."
          />
          <DemoLock what="AI quizzes">
            <AiPanel
              action={generateAiQuizAction}
              submitLabel="Make my quiz"
              pendingLabel="Writing your quiz…"
              showAnswer={false}
              fields={[
                subjectField,
                { name: 'topic', label: 'Topic (optional)', maxLength: 100, placeholder: 'e.g. Photosynthesis' },
                { name: 'difficulty', label: 'Difficulty', type: 'select', defaultValue: '', options: DIFFICULTIES },
                { name: 'count', label: 'Questions', type: 'select', defaultValue: '5', options: [3, 5, 8, 10].map((n) => ({ value: String(n), label: String(n) })) },
              ]}
            />
          </DemoLock>
        </Card>
      </div>
    </>
  );
}
