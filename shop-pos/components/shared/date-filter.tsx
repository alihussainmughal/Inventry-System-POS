'use client';
import { Input, Select, Button } from '@/components/ui';
import { dateKey, monthKey, periodRange } from '@/lib/dates';
export interface DateFilterValue {
  mode: 'day' | 'month' | 'range' | 'all';
  day: string;
  month: string;
  from: string;
  to: string;
}
export const initialDateFilter = (): DateFilterValue => ({
  mode: 'month',
  day: dateKey(),
  month: monthKey(),
  from: `${monthKey()}-01`,
  to: dateKey(),
});
export function dateFilterRange(value: DateFilterValue): { start?: Date; end?: Date } {
  if (value.mode === 'all') return {};
  if (value.mode === 'range')
    return {
      ...(value.from ? { start: periodRange(value.from, 'day').start } : {}),
      ...(value.to ? { end: periodRange(value.to, 'day').end } : {}),
    };
  return periodRange(value.mode === 'day' ? value.day : value.month, value.mode);
}
export function DateFilter({
  value,
  onChange,
}: {
  value: DateFilterValue;
  onChange: (v: DateFilterValue) => void;
}) {
  return (
    <div className="date-filter no-print">
      <Select
        aria-label="Date filter"
        value={value.mode}
        onChange={(e) => onChange({ ...value, mode: e.target.value as DateFilterValue['mode'] })}
      >
        <option value="day">Day</option>
        <option value="month">Month</option>
        <option value="range">Date range</option>
        <option value="all">All dates</option>
      </Select>
      {value.mode === 'day' && (
        <Input
          aria-label="Filter date"
          type="date"
          value={value.day}
          onChange={(e) => e.target.value && onChange({ ...value, day: e.target.value })}
        />
      )}
      {value.mode === 'month' && (
        <Input
          aria-label="Filter month"
          type="month"
          value={value.month}
          onChange={(e) => e.target.value && onChange({ ...value, month: e.target.value })}
        />
      )}
      {value.mode === 'range' && (
        <>
          <label>
            From
            <Input
              aria-label="From date"
              type="date"
              value={value.from}
              max={value.to || undefined}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
            />
          </label>
          <label>
            To
            <Input
              aria-label="To date"
              type="date"
              min={value.from || undefined}
              value={value.to}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
            />
          </label>
        </>
      )}
      <Button
        type="button"
        variant="ghost"
        onClick={() => onChange({ ...value, mode: 'day', day: dateKey() })}
      >
        Today
      </Button>
    </div>
  );
}
