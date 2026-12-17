import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { dashboardPath } from '@/lib/roles';

// Sends each person to the dashboard for their role.
export default async function DashboardIndex() {
  const session = await requireSession();
  redirect(dashboardPath(session.profile.role));
}
