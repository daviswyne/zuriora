import Link from 'next/link';
import Logo from '@/components/Logo';
import { Alert, Badge, Card, LinkButton } from '@/components/ui';
import LanguageSwitch from '@/components/LanguageSwitch';
import { isDemoMode } from '@/lib/env';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';
import { getSession } from '@/lib/session';
import { ROLES, dashboardPath } from '@/lib/roles';

const WORKS_TODAY = [
  'Accounts for students, teachers, institutions and publishers',
  'Sign in, sign out, password reset and profile editing',
  'Separate dashboards with server-side role checks',
  'Institutions with join codes, approvals and rosters',
  'Publisher profiles',
];

const COMING = [
  ['Digital textbook library and publisher uploads', 'Built, in testing'],
  ['Assignments, quizzes, flashcards and Strict Class', 'Built, in testing'],
  ['Messaging, competitions, points and daily motivation', 'Built, in testing'],
  ['AI Tutor and Homework Helper', 'Built, in testing'],
  ['Premium plan (switched on by an administrator)', 'Built, in testing'],
  ['Online payment (M-Pesa or card)', 'Not built (off until authorized)'],
];

export default async function HomePage() {
  const session = await getSession();
  const lang = await getLang();
  const T = (k) => tr(lang, k);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo />
          <nav aria-label="Account" className="flex items-center gap-2">
            <LanguageSwitch back="/" />
            {session ? (
              <LinkButton href={dashboardPath(session.profile.role)}>{T('home.dashboard')}</LinkButton>
            ) : (
              <>
                <LinkButton href="/login" variant="secondary">
                  {T('home.signin')}
                </LinkButton>
                <LinkButton href="/register" className="hidden sm:inline-flex">
                  {T('home.create')}
                </LinkButton>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="bg-gradient-to-b from-brand-50 to-white">
          <div className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6 sm:py-20">
            {isDemoMode() ? (
              <div className="mx-auto mb-8 max-w-xl text-left">
                <Alert tone="warning">
                  <strong>Demo mode.</strong> Supabase is not configured, so Zuriora is showing sample data. Pick a
                  role on the sign in page to explore.
                </Alert>
              </div>
            ) : null}
            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              {T('home.title')}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-700">
              {T('home.sub')}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <LinkButton href="/register" className="px-6 py-3 text-base">
                {T('home.cta')}
              </LinkButton>
              <LinkButton href="/login" variant="secondary" className="px-6 py-3 text-base">
                {isDemoMode() ? 'Explore the demo' : T('home.signin')}
              </LinkButton>
              <a href="/tour.html" className="inline-flex items-center rounded-lg px-4 py-3 text-base font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-800">
                {T('home.tour')}
              </a>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="roles-heading">
          <h2 id="roles-heading" className="text-2xl font-bold text-slate-900">
            {T('home.choose')}
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((role) => (
              <Card key={role} className="flex flex-col">
                <h3 className="text-lg font-semibold text-brand-800">{T(`role.${role}`)}</h3>
                <p className="mt-2 flex-1 text-sm text-slate-700">{T(`roledesc.${role}`)}</p>
                <Link
                  href={`/register?role=${role}`}
                  className="mt-4 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline"
                >
                  {T('home.join')} {T(`role.${role}`).toLowerCase()} →
                </Link>
              </Card>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6" aria-labelledby="status-heading">
          <h2 id="status-heading" className="text-2xl font-bold text-slate-900">
            Where Zuriora is today
          </h2>
          <p className="mt-2 text-slate-700">Zuriora is being built in stages. This is an honest look at each one.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900">Available now</h3>
                <Badge tone="green">Phase 1</Badge>
              </div>
              <ul className="space-y-2 text-sm text-slate-800">
                {WORKS_TODAY.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden="true" className="text-green-600">✓</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900">Progress</h3>
                <Badge tone="slate">Built in testing, payments off</Badge>
              </div>
              <ul className="space-y-2 text-sm text-slate-800">
                {COMING.map(([label, phase]) => (
                  <li key={label} className="flex items-start justify-between gap-3">
                    <span>{label}</span>
                    <Badge tone="slate">{phase}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-600">
        © {new Date().getFullYear()} Zuriora
      </footer>
    </div>
  );
}
