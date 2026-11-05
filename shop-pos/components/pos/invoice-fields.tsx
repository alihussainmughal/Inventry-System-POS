'use client';
import { BillDiscountFields } from './sale-adjustments';
import { t } from '@/lib/i18n';
import { Plus, Minus, Trash2, ChevronDown, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Field, Input, Select, SearchInput } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { useCustomers, useProducts } from '@/lib/hooks/use-records';
import { openEditor } from '@/lib/editor-registry';
import { formatPKR } from '@/lib/money';
import { lineTotals } from '@/lib/calc/invoices';
import { invoicePreview } from '@/lib/calc/summaries';
import { dateKey, shopDate } from '@/lib/dates';
import type { InvoiceForm } from '@/lib/validators';
import type { InvoiceLine, Product } from '@/lib/types';
export function productLine(p: Product): InvoiceLine {
  return {
    productId: p.id,
    name: p.name,
    sku: p.sku,
    qty: 1,
    unitPrice: p.salePrice,
    costPrice: p.purchasePrice,
    discountType: 'amount',
    discountValue: 0,
    lineTotal: 0,
  };
}
export function CartLines({
  lines,
  onChange,
  expanded = false,
}: {
  lines: InvoiceLine[];
  onChange: (v: InvoiceLine[]) => void;
  expanded?: boolean;
}) {
  const update = (index: number, patch: Partial<InvoiceLine>) =>
    onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  return (
    <div className="cart-lines">
      {lines.map((line, index) => {
        let total = 0;
        try {
          total = lineTotals(line).total;
        } catch {}
        return (
          <div className="cart-line" key={`${line.productId}-${index}`}>
            <div className="cart-line-head">
              <div>
                <strong>{line.name}</strong>
                <small>
                  {line.sku}
                  {t.copy.symbol}
                  {formatPKR(line.unitPrice)}
                  {t.copy.each}
                </small>
              </div>
              <button
                className="icon-btn"
                type="button"
                aria-label={`Remove ${line.name}`}
                onClick={() => onChange(lines.filter((_, i) => i !== index))}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="cart-line-main">
              <div className="quantity-control">
                <button
                  type="button"
                  aria-label={`Decrease ${line.name}`}
                  onClick={() => update(index, { qty: Math.max(0.001, line.qty - 1) })}
                >
                  <Minus size={12} />
                </button>
                <input
                  aria-label={`Quantity for ${line.name}`}
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={line.qty}
                  onChange={(e) => update(index, { qty: Number(e.target.value) })}
                />
                <button
                  type="button"
                  aria-label={`Increase ${line.name}`}
                  onClick={() => update(index, { qty: line.qty + 1 })}
                >
                  <Plus size={12} />
                </button>
              </div>
              <strong>{formatPKR(total)}</strong>
            </div>
            <div className="sale-line-pricing">
              <Field label="Sale price / unit">
                <MoneyInput
                  label={`Sale price for ${line.name}`}
                  value={line.unitPrice}
                  onChange={(v) => update(index, { unitPrice: v })}
                />
              </Field>
              <Field label="Line discount">
                <MoneyInput
                  label={`Discount for ${line.name}`}
                  value={
                    line.discountType === 'amount'
                      ? line.discountValue
                      : Math.round((line.qty * line.unitPrice * line.discountValue) / 100)
                  }
                  onChange={(v) => update(index, { discountType: 'amount', discountValue: v })}
                />
              </Field>
            </div>
            <details open={expanded || undefined} className="line-details">
              <summary>
                Discount % & cost <ChevronDown size={11} />
              </summary>
              <div className="form-grid">
                <Field label="Discount percent">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={line.discountType === 'percent' ? line.discountValue : ''}
                    onChange={(e) =>
                      update(index, {
                        discountType: 'percent',
                        discountValue: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label={t.copy.cost_snapshot}>
                  <MoneyInput
                    value={line.costPrice}
                    onChange={(v) => update(index, { costPrice: v })}
                  />
                </Field>
              </div>
            </details>
          </div>
        );
      })}
    </div>
  );
}
export function CustomerPicker({
  value,
  onChange,
  canAdd = true,
}: {
  value: string | null;
  onChange: (id: string | null, name: string) => void;
  canAdd?: boolean;
}) {
  const { records } = useCustomers();
  const [search, setSearch] = useState('');
  const filtered = records.filter(
    (c) => c.id === value || `${c.name} ${c.phone}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="customer-picker">
      <div className="field-title">
        <span>{t.copy.customer}</span>
        {canAdd && (
          <button type="button" onClick={() => openEditor('customer')}>
            <UserPlus size={12} />
            {t.copy.add_new}
          </button>
        )}
      </div>
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder={t.copy.find_customer_by_name_or_phone}
      />
      <Select
        aria-label={t.copy.select_customer}
        value={value || ''}
        onChange={(e) => {
          const c = records.find((r) => r.id === e.target.value);
          onChange(c?.id || null, c?.name || 'Walk-in customer');
        }}
      >
        <option value="">{t.copy.walk_in_customer}</option>
        {filtered.map((c) => (
          <option value={c.id} key={c.id}>
            {c.name}
            {t.copy.symbol}
            {formatPKR(c.balance)}
          </option>
        ))}
      </Select>
    </div>
  );
}
export function PaymentFields({
  value,
  onChange,
  total,
}: {
  value: InvoiceForm;
  onChange: (patch: Partial<InvoiceForm>) => void;
  total: number;
}) {
  return (
    <div className="payment-fields">
      <div className="field-title">{t.copy.payment_method}</div>
      <div className="payment-methods">
        {(['cash', 'raast', 'credit'] as const).map((mode) => (
          <button
            type="button"
            key={mode}
            className={value.paymentMode === mode ? 'selected' : ''}
            onClick={() =>
              onChange({ paymentMode: mode, amountPaid: mode === 'credit' ? 0 : total })
            }
          >
            {mode === 'cash' ? 'Cash' : mode === 'raast' ? 'Raast / Online' : 'Credit (Udhar)'}
          </button>
        ))}
      </div>
      <Field label={value.paymentMode === 'cash' ? 'Amount tendered' : 'Amount paid'}>
        <MoneyInput value={value.amountPaid} onChange={(v) => onChange({ amountPaid: v })} />
      </Field>
      {value.paymentMode === 'raast' && (
        <Field label={t.copy.raast_reference_optional}>
          <Input value={value.raastRef} onChange={(e) => onChange({ raastRef: e.target.value })} />
        </Field>
      )}
      {value.paymentMode === 'credit' && !value.customerId && (
        <p className="warning-banner">{t.copy.select_a_registered_customer_for_udhar}</p>
      )}
      <div className="change-row">
        <span>{value.amountPaid >= total ? 'Change to return' : 'Balance due · udhar'}</span>
        <strong className={value.amountPaid < total ? 'text-red' : 'text-green'}>
          {formatPKR(Math.abs(total - value.amountPaid))}
        </strong>
      </div>
    </div>
  );
}
export function InvoiceFields({
  value,
  onChange,
}: {
  value: InvoiceForm;
  onChange: (patch: Partial<InvoiceForm>) => void;
}) {
  const { records } = useProducts();
  const { subtotal, total, error } = invoicePreview(value.lines, value);
  return (
    <div className="form-stack">
      <Field label={t.copy.invoice_date}>
        <Input
          type="date"
          value={dateKey(value.date)}
          onChange={(e) => e.target.value && onChange({ date: shopDate(e.target.value) })}
        />
      </Field>
      <CustomerPicker
        value={value.customerId}
        onChange={(id, name) => onChange({ customerId: id, customerName: name })}
        canAdd={false}
      />
      <Field label={t.copy.add_a_product}>
        <Select
          value=""
          aria-label={t.copy.add_product_to_invoice}
          onChange={(e) => {
            const p = records.find((p) => p.id === e.target.value);
            if (p) onChange({ lines: [...value.lines, productLine(p)] });
          }}
        >
          <option value="">{t.copy.choose_product}</option>
          {records
            .filter((p) => p.isActive)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {t.copy.symbol}
                {p.sku}
              </option>
            ))}
        </Select>
      </Field>
      <CartLines lines={value.lines} onChange={(lines) => onChange({ lines })} expanded />
      <div className="invoice-totals">
        <div>
          <span>{t.copy.subtotal}</span>
          <strong>{formatPKR(subtotal)}</strong>
        </div>
        <div>
          <span>{t.copy.discount}</span>
          <span>
            {t.copy.symbol_3}
            {formatPKR(subtotal - total)}
          </span>
        </div>
        <div className="grand-total">
          <span>{t.copy.total}</span>
          <strong>{formatPKR(total)}</strong>
        </div>
      </div>
      <BillDiscountFields value={value} onChange={onChange} />
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      <PaymentFields value={value} onChange={onChange} total={total} />
      <Field label={t.copy.note}>
        <textarea
          className="input"
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </Field>
    </div>
  );
}
