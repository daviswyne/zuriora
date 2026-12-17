import Link from 'next/link';
import Logo from '@/components/Logo';
import WelcomeTour from '@/components/WelcomeTour';
import NavLinks from '@/components/NavLinks';
import { Badge, buttonClasses } from '@/components/ui';
import { planNotice } from '@/lib/plans';
import { ROLE_LABELS, dashboardPath } from '@/lib/roles';
import { logoutAction } from '@/app/actions/auth';
import { getMyPlan, getMyRoleRequest, getUnreadCount } from '@/lib/data';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';
import LanguageSwitch from '@/components/LanguageSwitch';

export default async function DashboardShell({ session, children }) {
  const { profile } = session;
  const lang = await getLang();
  const T = (k) => tr(lang, k);
  const canMessage = ['student', 'teacher', 'institution'].includes(profile.role);
  const unread = canMessage ? await getUnreadCount(session) : 0;
  const plan = canMessage ? await getMyPlan(session) : { isPremium: false };
  const notice = canMessage ? planNotice(plan) : null;
  const roleRequest = profile.role === 'student' ? await getMyRoleRequest(session) : null;
  const links = [
    { href: dashboardPath(profile.role), label: T('nav.overview'), exact: true },
    ...(profile.role === 'student' ? [{ href: '/dashboard/learn', label: T('nav.learn') }] : []),
    ...(profile.role === 'teacher'
      ? [
          { href: '/dashboard/teacher/classes', label: T('nav.classes') },
          { href: '/dashboard/teacher/quizzes', label: T('nav.quizzes') },
        ]
      : []),
    ...(profile.role === 'institution' ? [{ href: '/dashboard/institution/reports', label: T('nav.reports') }] : []),
    ...(profile.role === 'student' ? [{ href: '/dashboard/projects', label: 'Projects' }] : []),
    ...(profile.role === 'teacher' ? [{ href: '/dashboard/teacher/projects', label: 'Projects' }] : []),
    ...(profile.role === 'student' ? [{ href: '/dashboard/rewards', label: T('nav.rewards') }] : []),
    ...(['student', 'teacher'].includes(profile.role) ? [{ href: '/dashboard/ai', label: T('nav.ai') }] : []),
    { href: '/dashboard/library', label: T('nav.library') },
    ...(canMessage ? [{ href: '/dashboard/messages', label: unread > 0 ? `${T('nav.messages')} (${unread})` : T('nav.messages') }] : []),
    ...(profile.role === 'publisher' ? [{ href: '/dashboard/publisher/books', label: T('nav.mybooks') }] : []),
    ...(canMessage ? [{ href: '/dashboard/pricing', label: plan.isPremium ? T('nav.premiumOn') : T('nav.premium') }] : []),
    ...(session.isAdmin ? [{ href: '/dashboard/admin', label: T('nav.admin') }] : []),
    { href: '/dashboard/profile', label: T('nav.profile') },
  ];

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only rounded-lg bg-white px-4 py-2 font-medium text-brand-800 focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
      >
        {T('nav.skip')}
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Logo href={dashboardPath(profile.role)} />
          <div className="order-3 w-full sm:order-none sm:w-auto">
            <NavLinks links={links} />
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[12rem] truncate text-sm text-slate-700 md:inline">{profile.full_name}</span>
            <Badge>{ROLE_LABELS[profile.role]}</Badge>
            <LanguageSwitch back={dashboardPath(profile.role)} />
            <form action={logoutAction}>
              <button type="submit" className={buttonClasses('secondary', 'px-3 py-1.5')}>
                {T('nav.signout')}
              </button>
            </form>
          </div>
        </div>
      </header>

      {notice?.tone === 'warning' ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          {notice.text}
        </div>
      ) : null}

      {roleRequest?.status === 'pending' ? (
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-center text-sm text-blue-900">
          Your request for a {ROLE_LABELS[roleRequest.requested_role]} account is waiting for review. Until then you are a Student.
        </div>
      ) : null}
      {roleRequest?.status === 'approved' && profile.role === 'student' ? null : null}

      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <WelcomeTour role={profile.role} home={dashboardPath(profile.role)} />
        {children}
        <p className="mt-10 text-center text-sm text-slate-600">
          {T('shell.problem')}{' '}
          <Link href="/contact" className="font-semibold text-brand-700 underline">{T('shell.report')}</Link>
        </p>
      </main>
    </div>
  );
}
