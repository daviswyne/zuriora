'use client';

import { buttonClasses } from '@/components/ui';

export default function GlobalError({ reset }) {
  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
      <p className="mt-2 text-slate-700">
        We could not load this page. This is usually temporary. Please try again.
      </p>
      <button type="button" onClick={() => reset()} className={buttonClasses('primary', 'mt-6')}>
        Try again
      </button>
    </main>
  );
}
