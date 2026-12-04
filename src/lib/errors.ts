// The database raises readable messages for business rules ("Not enough
// vacation days left"). Constraint violations arrive with technical names;
// this table turns them into sentences a user can act on.
const CONSTRAINT_MESSAGES: Record<string, string> = {
  work_logs_no_overlap: 'This overlaps another time entry.',
  work_logs_max_16h: 'A single entry cannot be longer than 16 hours.',
  work_logs_break_fits: 'The break is longer than the time worked.',
  work_logs_out_after_in: 'The end time must be after the start time.',
  absences_no_overlap: 'You already have a request for some of these days.',
  absences_single_year: 'Please split requests that cross New Year into two.',
  absences_sick_no_reason: 'Sick leave is recorded without a reason to protect your health data.',
  absences_valid_range: 'The end date must be on or after the start date.',
  shifts_no_overlap: 'This person already has a shift at that time.',
  shifts_valid_range: 'A shift must end after it starts and last at most 16 hours.',
  employee_bank_iban_check: 'Please enter a valid IBAN without spaces.',
  employee_bank_bic_check: 'Please enter a valid BIC (8 or 11 characters).',
  employee_payroll_tax_id_check: 'The tax ID has 11 digits.',
  employee_payroll_social_security_number_check: 'Please check the social security number format.',
  employee_personal_phone_check: 'Please enter a valid phone number.',
  employee_personal_emergency_contact_phone_check: 'Please enter a valid phone number.',
  departments_name_key: 'A store with this name already exists.',
};

export function toFriendlyMessage(raw: string): string {
  const constraint = Object.keys(CONSTRAINT_MESSAGES).find((name) => raw.includes(name));
  if (constraint) return CONSTRAINT_MESSAGES[constraint]!;
  if (raw.includes('row-level security') || raw.includes('permission denied')) {
    return 'You do not have permission to do that.';
  }
  if (raw.includes('JWT expired')) return 'Your session has expired. Please sign in again.';
  return raw;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
