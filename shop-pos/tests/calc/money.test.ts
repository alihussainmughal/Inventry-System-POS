import { describe, it, expect } from 'vitest';
import { toPaisa, formatPKR } from '@/lib/money';
import { periodRange, dateKey } from '@/lib/dates';
describe('money and shop dates', () => {
  it('converts decimal rupees exactly without binary rounding', () => {
    expect(toPaisa('10.29')).toBe(1029);
    expect(toPaisa('0.01')).toBe(1);
    expect(toPaisa('-10.20')).toBe(-1020);
    expect(() => toPaisa('1.999')).toThrow();
    expect(formatPKR(123456)).toBe('Rs. 1,234.56');
  });
  it('uses Karachi day boundaries', () => {
    const range = periodRange('2026-11-04', 'day');
    expect(range.start.toISOString()).toBe('2026-11-03T19:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-11-04T19:00:00.000Z');
    expect(dateKey(new Date('2026-11-03T20:00:00Z'))).toBe('2026-11-04');
  });
});
