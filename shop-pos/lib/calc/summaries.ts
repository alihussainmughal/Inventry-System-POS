import type { Invoice, InvoiceLine, Product, PurchaseLine, PaymentMode } from '@/lib/types';
import { invoiceAmounts, appliedPayment, type BillDiscount } from './invoices';
export function invoiceCost(invoice: Pick<Invoice, 'lines'>) {
  return invoice.lines.reduce((n, l) => n + Math.round(l.qty * l.costPrice), 0);
}
export function salesMix(invoices: Invoice[]) {
  return (['cash', 'raast', 'credit'] as const).map((mode) => ({
    name: mode === 'cash' ? 'Cash' : mode === 'raast' ? 'Raast' : 'Udhar',
    value: invoices.filter((i) => i.paymentMode === mode).reduce((n, i) => n + i.total, 0),
  }));
}
export function paymentModeName(name?: string): PaymentMode | undefined {
  return name === 'Cash'
    ? 'cash'
    : name === 'Raast'
      ? 'raast'
      : name === 'Udhar'
        ? 'credit'
        : undefined;
}
export function invoiceDrillValue(invoice: Invoice, kind: string, productId?: string) {
  if (kind === 'cogs') return invoiceCost(invoice);
  if (kind === 'grossProfit' || kind === 'netProfit') return invoice.total - invoiceCost(invoice);
  if (kind === 'cash') return appliedPayment(invoice);
  if (kind === 'credit') return invoice.balanceDue;
  if (kind === 'product' && productId)
    return invoice.lines
      .filter((l) => l.productId === productId)
      .reduce((n, l) => n + l.lineTotal, 0);
  return invoice.total;
}
export function inventoryValue(products: Product[]) {
  return products.reduce((n, p) => n + Math.round(p.stockQty * p.purchasePrice), 0);
}
export function marginPercent(product: Pick<Product, 'purchasePrice' | 'salePrice'>) {
  return product.salePrice
    ? Math.round(((product.salePrice - product.purchasePrice) / product.salePrice) * 100)
    : 0;
}
export function invoicePreview(lines: InvoiceLine[], discount: BillDiscount = {}) {
  try {
    const value = invoiceAmounts(lines, discount);
    return { ...value, discount: value.discountTotal, error: '' };
  } catch (error) {
    return {
      subtotal: 0,
      total: 0,
      discount: 0,
      error: error instanceof Error ? error.message : 'Check the invoice amounts.',
    };
  }
}
export function purchasePreview(lines: PurchaseLine[]) {
  return lines.reduce((n, l) => n + Math.round(l.qty * l.unitCost), 0);
}
