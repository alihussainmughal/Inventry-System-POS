import { assertCurrent } from './core';
import { invoiceSchema, type InvoiceForm } from '@/lib/validators';
import { invoiceTotals, appliedPayment } from '@/lib/calc/invoices';
import { stockDiff } from '@/lib/calc/stock';
import {
  atomic,
  serviceContext,
  newId,
  stamped,
  type ServiceContext,
  type UnitOfWork,
} from './core';
import { addStockMovement } from './products';
import type { Invoice, Shop } from '@/lib/types';
export async function reconcileInvoice(
  u: UnitOfWork,
  shop: Shop,
  id: string,
  input: InvoiceForm | null,
) {
  const old = await u.get('invoices', id);
  if (!input && !old) throw new Error('Invoice no longer exists.');
  const computed = input
    ? invoiceTotals(input.lines, input.amountPaid, input.paymentMode, input.customerId)
    : null;
  const next =
    input && computed
      ? stamped<Invoice>(
          {
            ...input,
            ...computed,
            invoiceNo:
              old?.invoiceNo ||
              `${shop.invoicePrefix}-${String(shop.nextInvoiceNo).padStart(5, '0')}`,
          },
          id,
          u.now,
          old,
        )
      : null;
  const diffs = stockDiff(old?.lines || [], next?.lines || []);
  for (const [productId, delta] of Object.entries(diffs)) {
    const product = await u.get('products', productId);
    if (!product)
      throw new Error(`Product ${productId} is missing. Restore it before editing this invoice.`);
    if (next && !product.isActive && !old?.lines.some((l) => l.productId === productId))
      throw new Error(`${product.name} is hidden. Reactivate it before selling.`);
    const qty = Math.round((product.stockQty + delta) * 1000) / 1000;
    if (!shop.allowNegativeStock && delta < 0 && qty < 0)
      throw new Error(
        `Insufficient stock for ${product.name}. Update stock or enable negative stock in Settings.`,
      );
    if (delta) {
      u.put('products', productId, { ...product, stockQty: qty, updatedAt: u.now });
      addStockMovement(
        u,
        productId,
        delta,
        'invoice',
        id,
        old ? 'edit' : 'sale',
        `${old ? 'Reconciled' : 'Sale'} ${next?.invoiceNo || old?.invoiceNo}`,
        next?.date || u.now,
      );
    }
  }
  const customerIds = [
    ...new Set([old?.customerId, next?.customerId].filter((id): id is string => Boolean(id))),
  ];
  for (const customerId of customerIds) {
    const customer = await u.get('customers', customerId);
    if (!customer) throw new Error('Customer no longer exists. Choose an existing customer.');
    const delta =
      (next?.customerId === customerId ? next.balanceDue : 0) -
      (old?.customerId === customerId ? old.balanceDue : 0);
    u.put('customers', customerId, {
      ...customer,
      balance: customer.balance + delta,
      updatedAt: u.now,
    });
    if (next?.customerId === customerId) next.customerName = customer.name;
  }
  // Deterministic keys make reversal exact; invoice-owned ledger entries can only be edited via this service.
  const debitId = `invoice_${id}_debit`,
    paymentId = `invoice_${id}_payment`;
  const oldDebit = await u.get('ledgerEntries', debitId),
    oldPayment = await u.get('ledgerEntries', paymentId);
  if (oldDebit) u.remove('ledgerEntries', debitId);
  if (oldPayment) u.remove('ledgerEntries', paymentId);
  if (next?.customerId) {
    u.put(
      'ledgerEntries',
      debitId,
      stamped(
        {
          customerId: next.customerId,
          date: next.date,
          type: 'invoice',
          refInvoiceId: id,
          debit: next.total,
          credit: 0,
          mode: null,
          note: next.invoiceNo,
        },
        debitId,
        u.now,
        oldDebit,
      ),
    );
    if (appliedPayment(next) > 0)
      u.put(
        'ledgerEntries',
        paymentId,
        stamped(
          {
            customerId: next.customerId,
            date: next.date,
            type: 'payment',
            refInvoiceId: id,
            debit: 0,
            credit: appliedPayment(next),
            mode: next.paymentMode === 'raast' ? 'raast' : 'cash',
            note: `Payment · ${next.invoiceNo}`,
          },
          paymentId,
          u.now,
          oldPayment,
        ),
      );
  }
  if (next) {
    u.put('invoices', id, next);
    if (!old)
      u.put('settings', 'shop', {
        ...shop,
        nextInvoiceNo: shop.nextInvoiceNo + 1,
        updatedAt: u.now,
      });
  } else u.remove('invoices', id);
  u.audit(
    'invoice',
    id,
    old,
    next,
    `${next ? (old ? 'Edited' : 'Created') : 'Deleted'} ${next?.invoiceNo || old?.invoiceNo}; stock and ledger reconciled`,
  );
  return next;
}
export async function saveInvoice(
  input: InvoiceForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = invoiceSchema.parse(input),
    ctx = serviceContext(context),
    recordId = id || newId(ctx.db, 'invoices');
  const result = await atomic(ctx, async (u, shop) => {
    if (id) assertCurrent(await u.get('invoices', id), id, expectedUpdatedAt);
    return reconcileInvoice(u, shop, recordId, parsed);
  });
  if (!result) throw new Error('Invoice was not saved.');
  return result;
}
export async function deleteInvoice(id: string, context?: ServiceContext) {
  const ctx = serviceContext(context);
  return atomic(ctx, (u, shop) => reconcileInvoice(u, shop, id, null));
}
