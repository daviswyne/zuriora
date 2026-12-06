import DashboardShell from '@/components/DashboardShell';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Dashboard' };

export default async function DashboardLayout({ children }) {
  const session = await requireSession();
  return <DashboardShell session={session}>{children}</DashboardShell>;
}
