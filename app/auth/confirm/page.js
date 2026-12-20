// Landing page for the links in our auth emails. It shows a button instead of
// using the link straight away, because some email programs open links to scan
// them, which would use up the one-time token before the person clicks.
import AuthShell from '@/components/AuthShell';
import { Alert, buttonClasses } from '@/components/ui';
import { safeRedirectPath } from '@/lib/roles';
import { CONFIRM_TYPES } from '@/lib/authlink';

export const metadata = { title: 'Continue', robots: { index: false, follow: false } };

const COPY = {
  recovery: { title: 'Reset your password', button: 'Choose a new password' },
  default: { title: 'Almost there', button: 'Confirm and continue' },
};

export default async function ConfirmPage({ searchParams }) {
  const p = await searchParams;
  const tokenHash = typeof p?.token_hash === 'string' ? p.token_hash.slice(0, 300) : '';
  const type = CONFIRM_TYPES.includes(p?.type) ? p.type : '';
  const next = safeRedirectPath(p?.next, '/dashboard');
  const copy = type === 'recovery' ? COPY.recovery : COPY.default;

  if (!tokenHash || !type) {
    return (
      <AuthShell title="Link problem" subtitle="This link is incomplete.">
        <Alert tone="error">Please open the link from your email again, or request a new one.</Alert>
        <a href="/login" className={buttonClasses('secondary', 'mt-4 w-full')}>Go to sign in</a>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={copy.title} subtitle="Press the button to continue.">
      <form method="post" action="/auth/confirm/verify">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <button type="submit" className={buttonClasses('primary', 'w-full')}>{copy.button}</button>
      </form>
    </AuthShell>
  );
}
