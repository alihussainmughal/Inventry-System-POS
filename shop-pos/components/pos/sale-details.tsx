'use client';
import { Field, Input } from '@/components/ui';
import type { InvoiceForm } from '@/lib/validators';

export function SaleDetails({
  value,
  onChange,
  compact = false,
}: {
  value: InvoiceForm;
  compact?: boolean;
  onChange: (patch: Partial<InvoiceForm>) => void;
}) {
  return (
    <div className={`sale-details ${compact ? 'sale-details-compact' : ''}`}>
      <div className="form-grid">
        <Field label="Car number (optional)">
          <Input
            maxLength={40}
            placeholder="e.g. LEA-1234"
            value={value.carNumber || ''}
            onChange={(event) => onChange({ carNumber: event.target.value })}
          />
        </Field>
        <Field label="Mileage · km (optional)">
          <Input
            type="number"
            min="0"
            step="1"
            placeholder="e.g. 45000"
            value={value.mileage ?? ''}
            onChange={(event) =>
              onChange({ mileage: event.target.value === '' ? null : Number(event.target.value) })
            }
          />
        </Field>
      </div>
      <Field label="Sale note (optional)">
        {compact ? (
          <Input
            aria-label="Sale note (optional)"
            maxLength={2000}
            placeholder="Service details or instructions…"
            value={value.note}
            onChange={(event) => onChange({ note: event.target.value })}
          />
        ) : (
          <textarea
            className="input"
            rows={2}
            maxLength={2000}
            placeholder="Service details or instructions…"
            value={value.note}
            onChange={(event) => onChange({ note: event.target.value })}
          />
        )}
      </Field>
    </div>
  );
}
