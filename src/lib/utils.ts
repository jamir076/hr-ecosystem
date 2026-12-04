import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Initials for avatars: "Emma Schmidt" → "ES". */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/** Show only the last four characters of an IBAN: "•••• 0000". */
export function maskIban(iban: string | null) {
  if (!iban) return '—';
  return `•••• ${iban.slice(-4)}`;
}
