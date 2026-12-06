'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { submitQuizAction } from '@/app/actions/learning';
import { Alert, buttonClasses } from '@/components/ui';
import { OPTION_LETTERS } from '@/lib/learning';

function Submit({ answered, total }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses('primary', 'w-full sm:w-auto')}>
      {pending ? 'Marking…' : answered < total ? `Submit (${total - answered} unanswered)` : 'Submit answers'}
    </button>
  );
}

// The questions carry no answers; marking happens in the database after submit.
export default function QuizTaker({ quiz, assignmentId }) {
  const [state, formAction] = useActionState(submitQuizAction, {});
  const [picked, setPicked] = useState({});
  const questions = quiz.quiz_questions;
  const answered = Object.keys(picked).length;

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="quizId" value={quiz.id} />
      {assignmentId ? <input type="hidden" name="assignmentId" value={assignmentId} /> : null}

      <div className="sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-white/95 px-4 py-2 text-sm text-slate-700 backdrop-blur sm:-mx-6 sm:px-6">
        <span aria-live="polite">
          {answered} of {questions.length} answered
        </span>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${(100 * answered) / questions.length}%` }} />
        </div>
      </div>

      {state?.error ? <Alert tone="error">{state.error}</Alert> : null}

      <ol className="space-y-6">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset className="rounded-2xl border border-slate-200 bg-white p-5">
              <legend className="px-1 text-base font-semibold text-slate-900">
                {i + 1}. {q.prompt}
              </legend>
              <div className="mt-3 space-y-2">
                {q.options.map((option, idx) => (
                  <label
                    key={idx}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                      picked[q.id] === idx ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q_${q.id}`}
                      value={idx}
                      checked={picked[q.id] === idx}
                      onChange={() => setPicked((p) => ({ ...p, [q.id]: idx }))}
                      className="mt-0.5 h-4 w-4 text-brand-600"
                    />
                    <span>
                      <span className="font-semibold">{OPTION_LETTERS[idx]}.</span> {option}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <Submit answered={answered} total={questions.length} />
    </form>
  );
}
