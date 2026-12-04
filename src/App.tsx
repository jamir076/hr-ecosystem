import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ADMINS, LEADS, PATHS } from '@/components/layout/navigation';
import { Spinner } from '@/components/ui/feedback';
import { LoginPage } from '@/pages/auth/LoginPage';
import { SetPasswordPage } from '@/pages/auth/SetPasswordPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

// Code-split by area: employees never download the admin screens.
const page = <T extends Record<string, React.ComponentType>>(load: () => Promise<T>, name: keyof T) =>
  lazy(() => load().then((m) => ({ default: m[name] as React.ComponentType })));

const TimePage = page(() => import('@/pages/TimePage'), 'TimePage');
const RosterPage = page(() => import('@/pages/RosterPage'), 'RosterPage');
const AbsencesPage = page(() => import('@/pages/AbsencesPage'), 'AbsencesPage');
const DocumentsPage = page(() => import('@/pages/DocumentsPage'), 'DocumentsPage');
const InboxPage = page(() => import('@/pages/InboxPage'), 'InboxPage');
const ProfilePage = page(() => import('@/pages/ProfilePage'), 'ProfilePage');
const TeamPage = page(() => import('@/pages/team/TeamPage'), 'TeamPage');
const ApprovalsPage = page(() => import('@/pages/team/ApprovalsPage'), 'ApprovalsPage');
const SchedulePage = page(() => import('@/pages/team/SchedulePage'), 'SchedulePage');
const PlannerPage = page(() => import('@/pages/team/PlannerPage'), 'PlannerPage');
const ReportsPage = page(() => import('@/pages/team/ReportsPage'), 'ReportsPage');
const EmployeesPage = page(() => import('@/pages/admin/EmployeesPage'), 'EmployeesPage');
const StoresPage = page(() => import('@/pages/admin/StoresPage'), 'StoresPage');
const SettingsPage = page(() => import('@/pages/admin/SettingsPage'), 'SettingsPage');
const AuditPage = page(() => import('@/pages/admin/AuditPage'), 'AuditPage');

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Spinner className="min-h-screen" />}>
        <Routes>
          <Route path={PATHS.login} element={<LoginPage />} />
          <Route path={PATHS.setPassword} element={<SetPasswordPage />} />
          <Route path="/" element={<Navigate to={PATHS.dashboard} replace />} />

          {/* Everyone signed in */}
          <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route path={PATHS.dashboard} element={<DashboardPage />} />
            <Route path={PATHS.time} element={<TimePage />} />
            <Route path={PATHS.roster} element={<RosterPage />} />
            <Route path={PATHS.absences} element={<AbsencesPage />} />
            <Route path={PATHS.documents} element={<DocumentsPage />} />
            <Route path={PATHS.inbox} element={<InboxPage />} />
            <Route path={`${PATHS.profile}/:section?`} element={<ProfilePage />} />

            {/* Managers and admins */}
            <Route path={PATHS.team} element={<ProtectedRoute allow={LEADS}><TeamPage /></ProtectedRoute>} />
            <Route path={PATHS.approvals} element={<ProtectedRoute allow={LEADS}><ApprovalsPage /></ProtectedRoute>} />
            <Route path={PATHS.schedule} element={<ProtectedRoute allow={LEADS}><SchedulePage /></ProtectedRoute>} />
            <Route path={PATHS.planner} element={<ProtectedRoute allow={LEADS}><PlannerPage /></ProtectedRoute>} />
            <Route path={PATHS.reports} element={<ProtectedRoute allow={LEADS}><ReportsPage /></ProtectedRoute>} />

            {/* Admins */}
            <Route path={PATHS.employees} element={<ProtectedRoute allow={ADMINS}><EmployeesPage /></ProtectedRoute>} />
            <Route path={PATHS.stores} element={<ProtectedRoute allow={ADMINS}><StoresPage /></ProtectedRoute>} />
            <Route path={PATHS.settings} element={<ProtectedRoute allow={ADMINS}><SettingsPage /></ProtectedRoute>} />
            <Route path={PATHS.audit} element={<ProtectedRoute allow={ADMINS}><AuditPage /></ProtectedRoute>} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
