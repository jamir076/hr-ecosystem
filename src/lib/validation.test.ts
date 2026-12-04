import { describe, expect, test } from 'vitest';
import { absenceSchema, bankSchema, manualEntrySchema } from './validation';

const STORE = '6f1c2b1e-8d3a-4c5b-9e7f-1a2b3c4d5e6f';

describe('manualEntrySchema', () => {
  test('accepts a normal entry and turns an empty note into null', () => {
    const result = manualEntrySchema.parse({ date: '2027-03-01', start: '08:00', end: '16:00', breakMinutes: '30', departmentId: STORE, note: '' });
    expect(result).toMatchObject({ breakMinutes: 30, note: null });
  });

  test('rejects identical start and end', () => {
    const result = manualEntrySchema.safeParse({ date: '2027-03-01', start: '08:00', end: '08:00', breakMinutes: 0, departmentId: STORE, note: '' });
    expect(result.success).toBe(false);
  });

  test('requires a real store id (v1 sent a free-text store name)', () => {
    const result = manualEntrySchema.safeParse({ date: '2027-03-01', start: '08:00', end: '16:00', breakMinutes: 0, departmentId: 'Main Store - Downtown', note: '' });
    expect(result.success).toBe(false);
  });
});

describe('absenceSchema', () => {
  test('rejects an end date before the start', () => {
    const result = absenceSchema.safeParse({ type: 'vacation', startDate: '2027-03-05', endDate: '2027-03-01', reason: '' });
    expect(result.success).toBe(false);
  });

  test('rejects a request across New Year', () => {
    const result = absenceSchema.safeParse({ type: 'vacation', startDate: '2027-12-28', endDate: '2028-01-03', reason: '' });
    expect(result.success).toBe(false);
  });
});

describe('bankSchema', () => {
  test('normalises spaces and case before validating', () => {
    const result = bankSchema.parse({ iban: 'de00 1234 5678 0000 0000 00', bic: 'testdeffxxx', account_holder: 'Demo Person' });
    expect(result.iban).toBe('DE00123456780000000000');
    expect(result.bic).toBe('TESTDEFFXXX');
  });

  test('rejects a malformed IBAN', () => {
    expect(bankSchema.safeParse({ iban: 'hello', bic: '', account_holder: '' }).success).toBe(false);
  });
});
