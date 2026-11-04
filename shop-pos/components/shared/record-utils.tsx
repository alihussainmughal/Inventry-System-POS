'use client';
import { useState, useRef, useEffect } from 'react';
import { t } from '@/lib/i18n';
import { Input, Badge } from '@/components/ui';
import { toPaisa, rupees } from '@/lib/money';
import { displayDate } from '@/lib/dates';
import type { Base } from '@/lib/types';
export function MoneyInput({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(rupees(Number.isFinite(value) ? value : 0));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current)
      queueMicrotask(() => setDraft(rupees(Number.isFinite(value) ? value : 0)));
  }, [value]);
  return (
    <div className="money-input">
      <span>{t.copy.rs}</span>
      <Input
        type="text"
        inputMode="decimal"
        aria-label={label}
        disabled={disabled}
        value={draft}
        onFocus={(e) => {
          focused.current = true;
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          if (text === '' || text === '-' || text === '.' || text === '-.') {
            e.target.setCustomValidity('Enter a valid rupee amount.');
            return;
          }
          try {
            const amount = toPaisa(text);
            e.target.setCustomValidity('');
            onChange(amount);
          } catch {
            e.target.setCustomValidity('Enter rupees with at most 2 decimal places.');
          }
        }}
        onBlur={(e) => {
          focused.current = false;
          try {
            const amount = toPaisa(draft || '0');
            setDraft(rupees(amount));
            e.target.setCustomValidity('');
            onChange(amount);
          } catch {
            e.target.setCustomValidity('Enter rupees with at most 2 decimal places.');
          }
        }}
      />
    </div>
  );
}

export function Edited({ record }: { record: Base }) {
  return record.updatedAt.getTime() - record.createdAt.getTime() > 1000 ? (
    <span title={`Edited ${displayDate(record.updatedAt, 'dd MMM yyyy, HH:mm')}`}>
      <Badge>{t.copy.edited}</Badge>
    </span>
  ) : null;
}
export function LoadError({ error }: { error: string }) {
  return error ? (
    <div className="error-banner" role="alert">
      {error}
    </div>
  ) : null;
}
