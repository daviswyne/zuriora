'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const KEY = 'zuriora_tour_done_v1';

const STEPS = {
  student: [
    'Start with Learn: take a quiz or practise flashcards.',
    'Join your school from your dashboard so your teacher can see your progress.',
    'If a quiz score is low, Strict Class gives you a plan to recover. It is free and always kind.',
    'Need help? Try the AI helper, and check important answers with your teacher.',
  ],
  teacher: [
    'Make a class, then invite your students.',
    'Create a quiz and set it as an assignment.',
    'Class reports show who needs help (Premium).',
    'Message your students from Messages.',
  ],
  institution: [
    'Approve the teachers and students who ask to join.',
    'See school-wide progress in Reports.',
    'Browse the Library for books for your learners.',
  ],
  publisher: [
    'Add your first book with the upload form.',
    'Confirm you have the rights to every book you upload.',
    'An administrator reviews each book before it goes live.',
  ],
};

// A short welcome that shows once, on the person's own dashboard home page.
export default function WelcomeTour({ role, home }) {
  const pathname = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(window.localStorage.getItem(KEY) !== '1');
    } catch {
      setShow(true);
    }
  }, []);

  const steps = STEPS[role];
  if (!show || !steps || pathname !== home) return null;

  function close() {
    try {
      window.localStorage.setItem(KEY, '1');
    } catch {
      // Remembering is a convenience only.
    }
    setShow(false);
  }

  return (
    <section aria-label="Welcome" className="mb-6 rounded-xl border border-brand-200 bg-brand-50 p-4 text-slate-900">
      <h2 className="font-semibold text-brand-900">Welcome to Zuriora. Here is where to start:</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
        {steps.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <button type="button" onClick={close} className="mt-3 text-sm font-semibold text-brand-700 underline">
        Got it, hide this
      </button>
    </section>
  );
}
