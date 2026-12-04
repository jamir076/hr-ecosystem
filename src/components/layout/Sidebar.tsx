import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronDown, Clock, MessageSquare, User, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROLE_LABEL } from '@/lib/roles';
import { useCurrentUser } from '@/providers/AuthProvider';
import { NAV, PATHS, PROFILE_SECTIONS } from './navigation';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  unread: number;
}

const item = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium transition-all',
    isActive ? 'brand-gradient brand-glow text-white' : 'text-foreground/90 hover:bg-white/[0.05]',
  );

const subItem = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition-all',
    isActive ? 'brand-gradient brand-glow text-white' : 'text-foreground/75 hover:bg-white/[0.05] hover:text-foreground',
  );

export function Sidebar({ open, onClose, unread }: SidebarProps) {
  const { role } = useCurrentUser();
  const [infoOpen, setInfoOpen] = useState(true);
  const menu = NAV[role];

  return (
    <aside
      id="sidebar"
      aria-label="Main navigation"
      className={cn(
        'glass-nav fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-white/[0.06] transition-transform duration-300 lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent">
            <Clock className="h-5 w-5 text-white" aria-hidden />
          </div>
          <div>
            <p className="text-lg font-bold leading-tight">HR Ecosystem</p>
            <span className="mt-1 inline-block rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-semibold">{ROLE_LABEL[role]}</span>
          </div>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/[0.06] lg:hidden" aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1.5">
          {menu.main.map(({ label, path, icon: Icon }) => (
            <li key={path}>
              <NavLink to={path} end className={item} onClick={onClose}>
                <Icon className="h-[18px] w-[18px]" aria-hidden /> {label}
              </NavLink>
            </li>
          ))}
        </ul>

        {menu.mine.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-white/[0.06] pt-3">
            {menu.mine.map(({ label, path, icon: Icon }) => (
              <li key={path}>
                <NavLink to={path} end className={subItem} onClick={onClose}>
                  <Icon className="h-4 w-4" aria-hidden /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-expanded={infoOpen}
            className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-[15px] font-medium hover:bg-white/[0.05]"
          >
            <span className="flex items-center gap-3"><User className="h-[18px] w-[18px]" aria-hidden /> Information</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', !infoOpen && '-rotate-90')} aria-hidden />
          </button>
          {infoOpen && (
            <ul className="mt-1 space-y-1 pl-3">
              {PROFILE_SECTIONS.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <NavLink to={`${PATHS.profile}/${id}`} className={subItem} onClick={onClose}>
                    <Icon className="h-4 w-4" aria-hidden /> {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6">
          <NavLink to={PATHS.inbox} className={item} onClick={onClose}>
            <MessageSquare className="h-[18px] w-[18px]" aria-hidden />
            <span className="flex-1">Inbox</span>
            {unread > 0 && (
              <span className="rounded-full bg-danger px-2.5 py-0.5 text-xs font-bold text-white">
                {unread > 99 ? '99+' : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </NavLink>
        </div>
      </nav>
    </aside>
  );
}
