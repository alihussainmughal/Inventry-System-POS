import type { Invoice, InvoiceLine, LedgerEntry, SaleReturn } from '@/lib/types';
import { dateKey, monthKey } from '@/lib/dates';
import { appliedPayment, invoiceAmounts, safeMoney, type BillDiscount } from './invoices';

export function returnProducts(lines: InvoiceLine[], discount: BillDiscount = {}) {
  const map = new Map<
    string,
    { productId: string; name: string; qty: number; total: number; cost: number }
  >();
  for (const line of invoiceAmounts(lines, discount).lines) {
    const p = map.get(line.productId) || {
      productId: line.productId,
      name: line.name,
      qty: 0,
      total: 0,
      cost: 0,
    };
    p.qty = Math.round((p.qty + line.qty) * 1000) / 1000;
    p.total += line.lineTotal;
    p.cost += Math.round(line.qty * line.costPrice);
    map.set(p.productId, p);
  }
  return [...map.values()];
}
export function calculateReturns(
  invoice: Pick<
    Invoice,
    'lines' | 'returns' | 'customerId' | 'date' | 'billDiscountType' | 'billDiscountValue'
  >,
) {
  const products = returnProducts(invoice.lines, invoice);
  const used = new Map<string, number>();
  const ids = new Set<string>();
  return [...(invoice.returns || [])]
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id))
    .map((r) => {
      if (ids.has(r.id)) throw new Error('Each return needs a unique ID.');
      ids.add(r.id);
      if (dateKey(r.date) < dateKey(invoice.date))
        throw new Error('A return date cannot be before its sale date.');
      const lines = r.lines.map((line) => {
        const product = products.find((p) => p.productId === line.productId);
        const before = used.get(line.productId) || 0;
        const after = Math.round((before + line.qty) * 1000) / 1000;
        if (!product || line.qty <= 0 || after > product.qty)
          throw new Error(
            'Return quantity exceeds the quantity sold. Adjust the return before reducing or removing sold items.',
          );
        used.set(line.productId, after);
        return {
          ...line,
          name: product.name,
          total:
            Math.round((product.total * after) / product.qty) -
            Math.round((product.total * before) / product.qty),
          cost:
            Math.round((product.cost * after) / product.qty) -
            Math.round((product.cost * before) / product.qty),
        };
      });
      const total = lines.reduce((n, l) => n + l.total, 0),
        cost = lines.reduce((n, l) => n + l.cost, 0);
      safeMoney(r.refundAmount);
      if (r.refundAmount > total)
        throw new Error('Refund cannot exceed the returned items’ discounted sale value.');
      if (!invoice.customerId && r.refundAmount !== total)
        throw new Error(
          'A walk-in return must be fully refunded. Select a customer to leave store credit.',
        );
      return { ...r, lines, total, cost, balanceReduction: total - r.refundAmount };
    });
}
export type ComputedReturn = ReturnType<typeof calculateReturns>[number];
export type ReportReturn = ComputedReturn & {
  invoiceId: string;
  invoiceNo: string;
  customerName: string;
};
export function reportReturns(invoices: Invoice[], start?: Date, end?: Date): ReportReturn[] {
  return invoices.flatMap((i) =>
    calculateReturns(i)
      .filter((r) => (!start || r.date >= start) && (!end || r.date < end))
      .map((r) => ({
        ...r,
        invoiceId: i.id,
        invoiceNo: i.invoiceNo,
        customerName: i.customerName,
      })),
  );
}
export function returnPeriods(returns: SaleReturn[] = []) {
  return [...new Set(returns.flatMap((r) => [dateKey(r.date), monthKey(r.date)]))].sort();
}
export function netSoldLines(invoice: Invoice | null) {
  if (!invoice) return [];
  const qty = new Map(returnProducts(invoice.lines, invoice).map((p) => [p.productId, p.qty]));
  for (const r of calculateReturns(invoice))
    for (const l of r.lines)
      qty.set(l.productId, Math.round(((qty.get(l.productId) || 0) - l.qty) * 1000) / 1000);
  return [...qty].map(([productId, qty]) => ({ productId, qty }));
}
export function invoiceBalanceEffect(invoice: Invoice) {
  return invoice.balanceDue - calculateReturns(invoice).reduce((n, r) => n + r.balanceReduction, 0);
}
export function invoiceLedger(invoice: Invoice): LedgerEntry[] {
  if (!invoice.customerId) return [];
  const base = {
    customerId: invoice.customerId,
    refInvoiceId: invoice.id,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
    date: invoice.date,
  };
  const entries: LedgerEntry[] = [
    {
      ...base,
      id: `invoice_${invoice.id}_debit`,
      type: 'invoice',
      debit: invoice.total,
      credit: 0,
      mode: null,
      note: invoice.invoiceNo,
    },
  ];
  if (appliedPayment(invoice) > 0)
    entries.push({
      ...base,
      id: `invoice_${invoice.id}_payment`,
      type: 'payment',
      debit: 0,
      credit: appliedPayment(invoice),
      mode: invoice.paymentMode === 'raast' ? 'raast' : 'cash',
      note: `Payment · ${invoice.invoiceNo}`,
    });
  for (const r of calculateReturns(invoice))
    entries.push({
      ...base,
      id: `invoice_${invoice.id}_return_${r.id}`,
      date: r.date,
      type: 'return',
      debit: r.refundAmount,
      credit: r.total,
      mode: r.mode,
      note: `Return · ${invoice.invoiceNo}${r.note ? ` · ${r.note}` : ''}`,
    });
  return entries;
}
