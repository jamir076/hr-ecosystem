import { useCurrentUser } from '@/providers/AuthProvider';
import { EmployeeDashboard } from './dashboard/EmployeeDashboard';
import { ManagerDashboard } from './dashboard/ManagerDashboard';
import { AdminDashboard } from './dashboard/AdminDashboard';

/** One route, three dashboards — what each shows is still scoped by RLS. */
export function DashboardPage() {
  const { role } = useCurrentUser();
  if (role === 'admin') return <AdminDashboard />;
  if (role === 'manager') return <ManagerDashboard />;
  return <EmployeeDashboard />;
}
