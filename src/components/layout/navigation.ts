import {
  BarChart3, Building2, Calendar, CalendarCheck, CalendarDays, CalendarPlus, Clock, CreditCard, FileText,
  LayoutDashboard, ScrollText, Settings, Shield, User, Users, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppRole } from '@/types/models';

/**
 * Every URL in the app. The router (App.tsx) and the sidebar both read from
 * here, so a menu link can never point at a page that doesn't exist — the
 * cause of the "Roster Plan" / "Make a Roster" 404s in v1.
 * Notification links written by the database use the same paths.
 */
export const PATHS = {
  login: '/login',
  setPassword: '/set-password',
  dashboard: '/dashboard',
  time: '/time',
  roster: '/roster',
  absences: '/absences',
  documents: '/documents',
  inbox: '/inbox',
  profile: '/profile',
  team: '/team',
  approvals: '/approvals',
  schedule: '/schedule',
  planner: '/planner',
  reports: '/reports',
  employees: '/admin/employees',
  stores: '/admin/stores',
  settings: '/admin/settings',
  audit: '/admin/audit',
} as const;

export const LEADS: readonly AppRole[] = ['manager', 'admin'];
export const ADMINS: readonly AppRole[] = ['admin'];

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

// Managers and admins are employees too: their own time, leave and
// documents sit below a divider ("My …") under their role's main menu.
const MY_WORK: NavItem[] = [
  { label: 'My Time', path: PATHS.time, icon: Clock },
  { label: 'My Absences', path: PATHS.absences, icon: CalendarDays },
  { label: 'My Documents', path: PATHS.documents, icon: FileText },
];

/** One flat menu per role, with the labels of the original design. */
export const NAV: Record<AppRole, { main: NavItem[]; mine: NavItem[] }> = {
  employee: {
    main: [
      { label: 'Dashboard', path: PATHS.dashboard, icon: LayoutDashboard },
      { label: 'Time Tracking', path: PATHS.time, icon: Clock },
      { label: 'Roster Plan', path: PATHS.roster, icon: Calendar },
      { label: 'Absences', path: PATHS.absences, icon: CalendarDays },
      { label: 'Documents', path: PATHS.documents, icon: FileText },
    ],
    mine: [],
  },
  manager: {
    main: [
      { label: 'Dashboard', path: PATHS.dashboard, icon: LayoutDashboard },
      { label: 'Team Overview', path: PATHS.team, icon: Users },
      { label: 'Time Management', path: PATHS.approvals, icon: CalendarCheck },
      { label: 'Schedule', path: PATHS.schedule, icon: Calendar },
      { label: 'Make a Roster', path: PATHS.planner, icon: CalendarPlus },
      { label: 'Reports', path: PATHS.reports, icon: BarChart3 },
    ],
    mine: MY_WORK,
  },
  admin: {
    main: [
      { label: 'Dashboard', path: PATHS.dashboard, icon: LayoutDashboard },
      { label: 'All Employees', path: PATHS.employees, icon: Users },
      { label: 'Departments', path: PATHS.stores, icon: Building2 },
      { label: 'Time Management', path: PATHS.approvals, icon: CalendarCheck },
      { label: 'Make a Roster', path: PATHS.planner, icon: CalendarPlus },
      { label: 'System Reports', path: PATHS.reports, icon: BarChart3 },
      { label: 'System Settings', path: PATHS.settings, icon: Settings },
      { label: 'Audit Trail', path: PATHS.audit, icon: ScrollText },
    ],
    mine: MY_WORK,
  },
};

export const PROFILE_SECTIONS = [
  { id: 'public', label: 'Public Profile', icon: User },
  { id: 'personal', label: 'Personal Information', icon: FileText },
  { id: 'payroll', label: 'Payroll Data', icon: Wallet },
  { id: 'bank', label: 'Bank Details', icon: CreditCard },
  { id: 'emergency', label: 'Emergency Contact', icon: Shield },
] as const;

export type ProfileSection = (typeof PROFILE_SECTIONS)[number]['id'];
