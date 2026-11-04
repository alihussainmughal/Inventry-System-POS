import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { addDays, addMonths } from 'date-fns';
export const TIMEZONE = 'Asia/Karachi';
export function dateKey(value = new Date()): string {
  return formatInTimeZone(value, TIMEZONE, 'yyyy-MM-dd');
}
export function monthKey(value = new Date()): string {
  return formatInTimeZone(value, TIMEZONE, 'yyyy-MM');
}
export function displayDate(value: Date, pattern = 'dd MMM yyyy'): string {
  return formatInTimeZone(value, TIMEZONE, pattern);
}
export function shopDate(value: string): Date {
  return fromZonedTime(`${value}T12:00:00`, TIMEZONE);
}
export function periodRange(
  value: string,
  kind: 'day' | 'month' = 'month',
): { start: Date; end: Date } {
  const day = kind === 'month' ? `${value}-01` : value;
  const base = new Date(`${day}T00:00:00Z`);
  const next = kind === 'month' ? addMonths(base, 1) : addDays(base, 1);
  return {
    start: fromZonedTime(`${day}T00:00:00`, TIMEZONE),
    end: fromZonedTime(`${next.toISOString().slice(0, 10)}T00:00:00`, TIMEZONE),
  };
}
