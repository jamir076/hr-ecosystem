// Pure time helpers. The database is the source of truth for every stored
// number; these mirror its rules so forms can preview results before saving.

const MINUTE = 60_000;

/** German Working Hours Act §4 — same thresholds as private.apply_statutory_break(). */
export function statutoryBreakMinutes(workedMinutes: number): number {
  if (workedMinutes > 9 * 60) return 45;
  if (workedMinutes > 6 * 60) return 30;
  return 0;
}

/**
 * Turn a date plus start/end clock times into timestamps. An end time at or
 * before the start time means the shift ran past midnight.
 */
export function toRange(date: string, start: string, end: string): { start: Date; end: Date } {
  const from = new Date(`${date}T${start}`);
  const to = new Date(`${date}T${end}`);
  if (to <= from) to.setDate(to.getDate() + 1);
  return { start: from, end: to };
}

/** Preview of what the database will store: gross time, applied break, net time. */
export function previewEntry(start: Date, end: Date, enteredBreak: number) {
  const gross = Math.round((end.getTime() - start.getTime()) / MINUTE);
  const breakMinutes = Math.max(enteredBreak, statutoryBreakMinutes(gross - enteredBreak));
  return { gross, breakMinutes, net: gross - breakMinutes, breakRaised: breakMinutes > enteredBreak };
}

/** Mon–Fri between two ISO dates (inclusive), minus the given holidays. */
export function workingDays(from: string, to: string, holidays: ReadonlySet<string> = new Set()): number {
  let count = 0;
  const day = new Date(`${from}T00:00:00Z`);
  const last = new Date(`${to}T00:00:00Z`);
  while (day <= last) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !holidays.has(day.toISOString().slice(0, 10))) count++;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return count;
}

/** 450 → "7h 30m", -90 → "−1h 30m". */
export function formatMinutes(total: number | null | undefined): string {
  if (total == null) return '—';
  const sign = total < 0 ? '−' : '';
  const abs = Math.abs(total);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (hours === 0) return `${sign}${minutes}m`;
  return minutes === 0 ? `${sign}${hours}h` : `${sign}${hours}h ${minutes}m`;
}

/** Minutes elapsed since a timestamp, for the live clock. */
export function minutesSince(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / MINUTE));
}

/** Local YYYY-MM-DD for a Date (not UTC — avoids off-by-one around midnight). */
export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
