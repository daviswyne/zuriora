import Link from 'next/link';
import { LEGAL, LEGAL_LINKS } from '@/lib/legal';

// sections: [{ h: 'Heading', p: ['paragraph', ...], ul: ['bullet', ...] }]
export default function LegalPage({ title, intro, sections }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-slate-800">
      <nav className="mb-6 text-sm">
        <Link href="/" className="text-brand-700 underline">Home</Link>
      </nav>
      <h1 className="text-3xl font-bold text-brand-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">Last updated: {LEGAL.lastUpdated}</p>
      {intro && <p className="mt-4 leading-7">{intro}</p>}
      {sections.map((s) => (
        <section key={s.h} className="mt-8">
          <h2 className="text-xl font-semibold text-brand-800">{s.h}</h2>
          {(s.p || []).map((t, i) => (
            <p key={i} className="mt-2 leading-7">{t}</p>
          ))}
          {s.ul && (
            <ul className="mt-2 list-disc space-y-1 pl-6 leading-7">
              {s.ul.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          )}
        </section>
      ))}
      <hr className="my-10" />
      <p className="text-sm text-slate-600">
        Questions? Write to {LEGAL.email}. Other policies:{' '}
        {LEGAL_LINKS.map((l, i) => (
          <span key={l.href}>
            {i > 0 && ', '}
            <Link href={l.href} className="text-brand-700 underline">{l.label}</Link>
          </span>
        ))}
        .
      </p>
    </main>
  );
}
