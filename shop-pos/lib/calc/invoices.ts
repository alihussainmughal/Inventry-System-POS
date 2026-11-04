import type { InvoiceLine, PaymentMode } from '@/lib/types';
export function safeMoney(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error('Money must be non-negative integer paisa.');
  return value;
}
export function lineTotals(
  line: Pick<InvoiceLine, 'qty' | 'unitPrice' | 'discountType' | 'discountValue'>,
) {
  if (
    !Number.isFinite(line.qty) ||
    line.qty <= 0 ||
    Math.abs(line.qty * 1000 - Math.round(line.qty * 1000)) > 0.00001
  )
    throw new Error('Quantity must be positive with at most 3 decimals.');
  const subtotal = safeMoney(Math.round(line.qty * safeMoney(line.unitPrice)));
  if (line.discountValue < 0 || !Number.isFinite(line.discountValue))
    throw new Error('Discount must be non-negative.');
  if (line.discountType === 'percent' && line.discountValue > 100)
    throw new Error('Percentage discount cannot exceed 100%.');
  const discount =
    line.discountType === 'percent'
      ? Math.round((subtotal * line.discountValue) / 100)
      : safeMoney(line.discountValue);
  if (discount > subtotal) throw new Error('Discount cannot exceed the line subtotal.');
  return { subtotal, discount, total: subtotal - discount };
}
export function invoiceTotals(
  lines: InvoiceLine[],
  amountPaid: number,
  paymentMode: PaymentMode,
  customerId: string | null,
) {
  if (!lines.length) throw new Error('Add at least one item.');
  const computed = lines.map((line) => {
    safeMoney(line.costPrice);
    return { ...line, lineTotal: lineTotals(line).total };
  });
  const subtotal = safeMoney(lines.reduce((sum, line) => sum + lineTotals(line).subtotal, 0));
  const total = safeMoney(computed.reduce((sum, line) => sum + line.lineTotal, 0));
  safeMoney(amountPaid);
  if (paymentMode === 'credit' && !customerId)
    throw new Error('Credit sales require a registered customer.');
  if (!customerId && amountPaid < total)
    throw new Error('Select a customer for an unpaid balance.');
  if (paymentMode !== 'cash' && amountPaid > total)
    throw new Error('Only cash payments can include change.');
  return {
    lines: computed,
    subtotal,
    discountTotal: subtotal - total,
    total,
    amountPaid,
    change: Math.max(amountPaid - total, 0),
    balanceDue: Math.max(total - amountPaid, 0),
  };
}
export function appliedPayment(invoice: { amountPaid: number; total: number }) {
  return Math.min(invoice.amountPaid, invoice.total);
}
