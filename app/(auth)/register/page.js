import Link from 'next/link';
import { redirect } from 'next/navigation';
import ActionForm from '@/components/ActionForm';
import AuthShell from '@/components/AuthShell';
import Captcha from '@/components/Captcha';
import { Alert, LinkButton } from '@/components/ui';
import { registerAction } from '@/app/actions/auth';
import { isDemoMode } from '@/lib/env';
import { getLang } from '@/lib/lang';
import { tr } from '@/lib/i18n';
import LanguageSwitch from '@/components/LanguageSwitch';
import { getSession } from '@/lib/session';
import { ROLES, dashboardPath, isValidRole } from '@/lib/roles';

export const metadata = { title: 'Create account' };

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams;
  const session = await getSession();
  if (session) redirect(dashboardPath(session.profile.role));

  if (isDemoMode()) {
    return (
      <AuthShell title="Create an account">
        <div className="space-y-4">
          <Alert tone="warning">
            Registration needs a database, and Supabase is not configured, so Zuriora is in demo mode. You can still
            explore every dashboard with sample data.
          </Alert>
          <LinkButton href="/login" className="w-full">
            Explore the demo
          </LinkButton>
        </div>
      </AuthShell>
    );
  }

  const lang = await getLang();
  const T = (k) => tr(lang, k);
  const role = isValidRole(params?.role) ? params.role : 'student';

  return (
    <AuthShell
      title={T('reg.title')}
      subtitle={T('reg.sub')}
      footer={
        <>
          {T('reg.have')}{' '}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-700">
        Please read our{' '}
        <Link href="/terms" className="font-medium text-brand-700 underline">Terms of Use</Link>,{' '}
        <Link href="/privacy" className="font-medium text-brand-700 underline">Privacy Policy</Link> and{' '}
        <Link href="/acceptable-use" className="font-medium text-brand-700 underline">Acceptable Use</Link> rules first.
      </p>
      <ActionForm
        action={registerAction}
        submitLabel={T('home.create')}
        pendingLabel={T('reg.pending')}
        fields={[
          { name: 'fullName', label: T('f.fullname'), type: 'text', required: true, autoComplete: 'name', maxLength: 100 },
          { name: 'email', label: T('f.email'), type: 'email', required: true, autoComplete: 'email' },
          {
            name: 'password',
            label: T('f.password'),
            type: 'password',
            required: true,
            autoComplete: 'new-password',
            help: T('reg.pwhelp'),
          },
          {
            name: 'role',
            label: T('reg.iam'),
            type: 'select',
            required: true,
            defaultValue: role,
            options: ROLES.map((value) => ({ value, label: T(`role.${value}`) })),
          },
          { name: 'agree', label: T('reg.agree'), type: 'checkbox' },
          { name: 'guardian', label: T('reg.guardian'), type: 'checkbox' },
        ]}
      >
        <Captcha />
        <LanguageSwitch back="/register" />
      </ActionForm>
    </AuthShell>
  );
}
