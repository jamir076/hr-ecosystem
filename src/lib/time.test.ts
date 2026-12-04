import { describe, expect, test } from 'vitest';
import { formatMinutes, previewEntry, statutoryBreakMinutes, toRange, workingDays } from './time';

describe('statutoryBreakMinutes', () => {
  test.each([
    [360, 0],
    [361, 30],
    [540, 30],
    [541, 45],
  ])('%i worked minutes → %i minute break', (worked, expected) => {
    expect(statutoryBreakMinutes(worked)).toBe(expected);
  });
});

describe('toRange', () => {
  test('same-day shift', () => {
    const { start, end } = toRange('2027-03-01', '08:00', '16:00');
    expect(end.getTime() - start.getTime()).toBe(8 * 3_600_000);
  });

  test('night shift rolls over midnight', () => {
    const { start, end } = toRange('2027-03-01', '22:00', '06:00');
    expect(end.getTime() - start.getTime()).toBe(8 * 3_600_000);
    expect(end.getDate()).toBe(start.getDate() + 1);
  });
});

describe('previewEntry', () => {
  test('raises a too-short break to the legal minimum', () => {
    const { start, end } = toRange('2027-03-01', '08:00', '16:00');
    expect(previewEntry(start, end, 0)).toEqual({ gross: 480, breakMinutes: 30, net: 450, breakRaised: true });
  });

  test('keeps a longer break', () => {
    const { start, end } = toRange('2027-03-01', '08:00', '16:00');
    expect(previewEntry(start, end, 60)).toMatchObject({ breakMinutes: 60, net: 420, breakRaised: false });
  });
});

describe('workingDays', () => {
  test('skips weekends', () => {
    expect(workingDays('2027-03-01', '2027-03-07')).toBe(5);
  });

  test('skips holidays', () => {
    expect(workingDays('2027-03-01', '2027-03-05', new Set(['2027-03-03']))).toBe(4);
  });
});

describe('formatMinutes', () => {
  test.each([
    [450, '7h 30m'],
    [480, '8h'],
    [45, '45m'],
    [-90, '−1h 30m'],
    [null, '—'],
  ])('%s → %s', (input, expected) => {
    expect(formatMinutes(input)).toBe(expected);
  });
});
