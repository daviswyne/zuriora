import Link from 'next/link';
import { redirect } from 'next/navigation';
import ActionForm from '@/components/ActionForm';
import AuthShell from '@/components/AuthShell';
import { Alert, buttonClasses } from '@/components/ui';
import { demoLoginAction, loginAction } from '@/app/actions/auth';
import { isDemoMode } from '@/lib/env';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';
import LanguageSwitch from '@/components/LanguageSwitch';
import { getSession } from '@/lib/session';
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, dashboardPath, safeRedirectPath } from '@/lib/roles';

export const metadata = { title: 'Sign in' };

const PAGE_ERRORS = {
  link: 'That email link is invalid, has expired, or was already used. If you already confirmed your email, just sign in below. Otherwise ask for a new link.',
  profile: 'We could not load your profile. Please sign in again.',
};

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const session = await getSession();
  if (session) redirect(dashboardPath(session.profile.role));

  const lang = await getLang();
  const T = (k) => tr(lang, k);
  const next = safeRedirectPath(params?.next);
  const pageError = PAGE_ERRORS[params?.error];

  if (isDemoMode()) {
    return (
      <AuthShell title="Explore the demo" subtitle="Choose a role to look around with sample data.">
        <div className="mb-4">
          <Alert tone="warning">
            Demo mode is on because Supabase is not configured. Nothing you do here is saved.
          </Alert>
        </div>
        <ul className="space-y-3">
          {ROLES.map((role) => (
            <li key={role}>
              <form action={demoLoginAction}>
                <input type="hidden" name="role" value={role} />
                <button
                  type="submit"
                  className={buttonClasses('secondary', 'w-full flex-col items-start gap-0 !px-4 !py-3 text-left')}
                >
                  <span className="text-base text-brand-800">{ROLE_LABELS[role]}</span>
                  <span className="text-xs font-normal text-slate-600">{ROLE_DESCRIPTIONS[role]}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={T('login.title')}
      subtitle={T('login.sub')}
      footer={
        <>
          {T('login.new')}{' '}
          <Link href="/register" className="font-semibold text-brand-700 hover:underline">
            {T('login.create')}
          </Link>
        </>
      }
    >
      {pageError ? (
        <div className="mb-4">
          <Alert tone="error">{pageError}</Alert>
        </div>
      ) : null}
      <ActionForm
        action={loginAction}
        submitLabel={T('home.signin')}
        pendingLabel={T('login.pending')}
        hidden={{ next }}
        fields={[
          { name: 'email', label: T('f.email'), type: 'email', required: true, autoComplete: 'email' },
          { name: 'password', label: T('f.password'), type: 'password', required: true, autoComplete: 'current-password' },
        ]}
      />
      <div className="mt-2"><LanguageSwitch back="/login" /></div>
      <p className="mt-4 text-sm">
        <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">
          {T('login.forgot')}
        </Link>
      </p>
    </AuthShell>
  );
}
