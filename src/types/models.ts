// Row shapes as the database returns them. In a live project, generate these
// from the schema instead: `npm run db:types` (Supabase CLI).

export type AppRole = 'employee' | 'manager' | 'admin';
export type AbsenceType = 'vacation' | 'sick' | 'unpaid_vacation' | 'unpaid_absence';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type LogStatus = 'open' | 'submitted' | 'approved' | 'rejected';
export type LogSource = 'clock' | 'manual';
export type ShiftStatus = 'draft' | 'published' | 'cancelled';
export type ContractType = 'full_time' | 'part_time' | 'mini_job' | 'temporary' | 'working_student';
export type PayrollType = 'monthly' | 'hourly';
export type DocumentType = 'contract' | 'sick_note' | 'certificate' | 'identification' | 'other';

export interface Department {
  id: string;
  name: string;
  address: string | null;
  is_active: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  preferred_name: string | null;
  avatar_url: string | null;
  job_title: string | null;
  department_id: string | null;
  contract_type: ContractType | null;
  weekly_hours: number | null;
  hired_on: string | null;
  contract_ends: string | null;
  is_active: boolean;
}

export interface ProfileWithRole extends Profile {
  department: Pick<Department, 'id' | 'name'> | null;
  user_roles: { role: AppRole } | null;
}

export interface EmployeePersonal {
  user_id: string;
  date_of_birth: string | null;
  gender: string | null;
  nationality: string | null;
  phone: string | null;
  street: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_phone: string | null;
}

export interface EmployeePayroll {
  user_id: string;
  tax_id: string | null;
  social_security_number: string | null;
  tax_class: number | null;
  health_insurance: string | null;
  payroll_type: PayrollType | null;
}

export interface EmployeeBank {
  user_id: string;
  iban: string | null;
  bic: string | null;
  account_holder: string | null;
}

export interface WorkLog {
  id: string;
  user_id: string;
  department_id: string | null;
  clock_in: string;
  clock_out: string | null;
  break_minutes: number;
  net_minutes: number | null;
  source: LogSource;
  status: LogStatus;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
}

export interface Absence {
  id: string;
  user_id: string;
  type: AbsenceType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string | null;
  status: RequestStatus;
  review_note: string | null;
  created_at: string;
}

export interface AbsenceBalance {
  user_id: string;
  year: number;
  vacation_days_total: number;
  vacation_days_used: number;
  sick_days: number;
  unpaid_days: number;
}

export interface Shift {
  id: string;
  user_id: string;
  department_id: string;
  starts_at: string;
  ends_at: string;
  status: ShiftStatus;
  note: string | null;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  name: string;
  document_type: DocumentType;
  storage_path: string;
  size_bytes: number;
  mime_type: string;
  created_at: string;
}

export interface Notification {
  id: string;
  kind: 'absence' | 'time' | 'shift' | 'system';
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface HoursReportRow {
  user_id: string;
  full_name: string;
  department_name: string | null;
  contracted_minutes: number;
  approved_minutes: number;
  pending_minutes: number;
  overtime_minutes: number;
  absence_days: number;
}

export interface AuditEntry {
  id: number;
  actor_id: string | null;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  table_name: string;
  record_id: string | null;
  changed_columns: string[] | null;
  created_at: string;
}

export interface SystemSetting {
  key: string;
  value: unknown;
  description: string | null;
  is_public: boolean;
}

export interface PublicHoliday {
  holiday_date: string;
  name: string;
}

/** Joined person name used by approval and planner lists. */
export interface PersonRef {
  profile: Pick<Profile, 'full_name'> | null;
}
