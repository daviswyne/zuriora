import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import AuthShell from '@/components/AuthShell';
import DemoLock from '@/components/DemoLock';
import { Alert } from '@/components/ui';
import { resetPasswordAction } from '@/app/actions/auth';
import { isDemoMode } from '@/lib/env';
import { getSession } from '@/lib/session';

export const metadata = { title: 'Choose a new password' };

export default async function ResetPasswordPage() {
  // The reset link signs the person in (via /auth/callback) before they land here.
  const session = isDemoMode() ? null : await getSession();

  return (
    <AuthShell
      title="Choose a new password"
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <DemoLock what="Password reset">
        {session ? (
          <ActionForm
            action={resetPasswordAction}
            submitLabel="Update password"
            pendingLabel="Updating…"
            fields={[
              {
                name: 'password',
                label: 'New password',
                type: 'password',
                required: true,
                autoComplete: 'new-password',
                help: 'At least 8 characters, with a letter and a number.',
              },
              {
                name: 'confirmPassword',
                label: 'Confirm new password',
                type: 'password',
                required: true,
                autoComplete: 'new-password',
              },
            ]}
          />
        ) : (
          <Alert tone="error">
            This reset link has expired or was opened in a different browser. Go back and{' '}
            <Link href="/forgot-password" className="font-semibold underline">
              request a new link
            </Link>
            .
          </Alert>
        )}
      </DemoLock>
    </AuthShell>
  );
}
