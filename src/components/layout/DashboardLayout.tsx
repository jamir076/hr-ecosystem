import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Bell, LifeBuoy, LogOut, Menu, User } from 'lucide-react';
import { useAuth, useCurrentUser } from '@/providers/AuthProvider';
import { useNotifications } from '@/features/notifications';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ROLE_LABEL } from '@/lib/roles';
import { Sidebar } from './Sidebar';
import { ClockButton } from './ClockButton';
import { SupportDialog } from './SupportDialog';
import { PATHS } from './navigation';

export function DashboardLayout() {
  const { userId, role, profile } = useCurrentUser();
  const { signOut } = useAuth();
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const { data: notifications = [] } = useNotifications(userId);
  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2">
        Skip to content
      </a>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} aria-hidden />
      )}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} unread={unread} />

      <div className="lg:pl-72">
        <header className="glass-nav sticky top-0 z-30 border-b border-white/[0.06]">
          <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-lg p-2 hover:bg-white/[0.06] lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                aria-controls="sidebar"
                aria-expanded={sidebarOpen}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-lg font-bold leading-tight sm:text-xl">HR Ecosystem</p>
                <p className="text-sm text-muted-foreground">{ROLE_LABEL[role]} Dashboard</p>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-3">
              <ClockButton userId={userId} />
              <Link
                to={PATHS.inbox}
                className="relative rounded-lg p-2 hover:bg-white/[0.06]"
                aria-label={unread ? `Inbox, ${unread} unread` : 'Inbox'}
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && <span className="absolute right-1.5 top-1 h-2.5 w-2.5 rounded-full bg-danger" aria-hidden />}
              </Link>
              <Link
                to={`${PATHS.profile}/public`}
                className="hidden items-center gap-2 rounded-lg px-2 py-2 text-[15px] font-medium hover:bg-white/[0.06] md:flex"
              >
                <User className="h-5 w-5" aria-hidden />
                {profile.preferred_name ?? profile.full_name}
              </Link>
              <button type="button" onClick={() => setSupportOpen(true)} className="rounded-lg p-2 hover:bg-white/[0.06]" aria-label="Help and support">
                <LifeBuoy className="h-5 w-5" />
              </button>
              <button type="button" onClick={signOut} className="rounded-lg p-2 hover:bg-white/[0.06]" aria-label="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-[1400px] p-4 sm:p-8">
          {/* Keyed by path: navigating away from a crashed screen recovers it. */}
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </div>
  );
}
