import { Alert } from '@/components/ui';
import { isDemoMode } from '@/lib/env';

// Wrap a form with this. In demo mode (no database) it shows an explanation
// instead of a form that could not save anything.
export default function DemoLock({ what = 'This form', children }) {
  if (!isDemoMode()) return children;
  return (
    <Alert tone="warning">
      {what} is turned off in demo mode because there is no database to save to. Connect Supabase (see the README) to
      use it.
    </Alert>
  );
}
