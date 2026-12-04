import { z } from 'zod';

// Client-side schemas give instant feedback. Each rule is enforced again by
// the database (CHECK constraints and triggers), so skipping the UI gains nothing.

const time = z.string().regex(/^\d{2}:\d{2}$/, 'Choose a time');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .transform((v) => (v === '' ? null : v));

export const manualEntrySchema = z
  .object({
    date,
    start: time,
    end: time,
    breakMinutes: z.coerce.number({ invalid_type_error: 'Enter minutes' }).int().min(0, 'Cannot be negative').max(600),
    departmentId: z.string().uuid('Choose a store'),
    note: optionalText(500),
  })
  .refine((v) => v.start !== v.end, { path: ['end'], message: 'Start and end cannot be the same' });

export type ManualEntryValues = z.input<typeof manualEntrySchema>;

export const absenceSchema = z
  .object({
    type: z.enum(['vacation', 'sick', 'unpaid_vacation', 'unpaid_absence']),
    startDate: date,
    endDate: date,
    reason: optionalText(500),
  })
  .refine((v) => v.endDate >= v.startDate, { path: ['endDate'], message: 'End must be on or after the start' })
  .refine((v) => v.startDate.slice(0, 4) === v.endDate.slice(0, 4), {
    path: ['endDate'],
    message: 'Requests across New Year need to be split in two',
  });

export type AbsenceValues = z.input<typeof absenceSchema>;

export const shiftSchema = z
  .object({
    userId: z.string().uuid('Choose an employee'),
    weekStart: date,
    days: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one day'),
    start: time,
    end: time,
    note: optionalText(300),
  })
  .refine((v) => v.start !== v.end, { path: ['end'], message: 'Start and end cannot be the same' });

export type ShiftValues = z.input<typeof shiftSchema>;

// Formats mirror the CHECK constraints in 02_tables.sql.
export const IBAN = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/;
export const BIC = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
export const PHONE = /^\+?[0-9 ()/-]{5,25}$/;

/** Remove spaces and upper-case, so "de89 3704 ..." is accepted as typed. */
export const normalizeIban = (value: string) => value.replace(/\s+/g, '').toUpperCase();

export const bankSchema = z.object({
  iban: z
    .string()
    .transform(normalizeIban)
    .refine((v) => v === '' || IBAN.test(v), 'Please enter a valid IBAN')
    .transform((v) => v || null),
  bic: z
    .string()
    .transform((v) => v.replace(/\s+/g, '').toUpperCase())
    .refine((v) => v === '' || BIC.test(v), 'Please enter a valid BIC')
    .transform((v) => v || null),
  account_holder: optionalText(120),
});

const phone = z
  .string()
  .trim()
  .refine((v) => v === '' || PHONE.test(v), 'Please enter a valid phone number')
  .transform((v) => v || null);

export const personalSchema = z.object({
  date_of_birth: z.string().transform((v) => v || null),
  gender: optionalText(40),
  nationality: optionalText(60),
  phone,
  street: optionalText(120),
  postal_code: optionalText(12),
  city: optionalText(80),
  country: optionalText(60),
});

export const emergencySchema = z.object({
  emergency_contact_name: optionalText(120),
  emergency_contact_relation: optionalText(40),
  emergency_contact_phone: phone,
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail'),
  fullName: z.string().trim().min(2, 'Enter the full name').max(120),
  role: z.enum(['employee', 'manager', 'admin']),
  departmentId: z.string().transform((v) => v || null),
  jobTitle: optionalText(80),
});

export type InviteValues = z.input<typeof inviteSchema>;
