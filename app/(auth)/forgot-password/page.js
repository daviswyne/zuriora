import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import AuthShell from '@/components/AuthShell';
import DemoLock from '@/components/DemoLock';
import { forgotPasswordAction } from '@/app/actions/auth';

export const metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send you a reset link."
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <DemoLock what="Password reset">
        <ActionForm
          action={forgotPasswordAction}
          submitLabel="Send reset link"
          pendingLabel="Sending…"
          fields={[{ name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' }]}
        />
      </DemoLock>
    </AuthShell>
  );
}
