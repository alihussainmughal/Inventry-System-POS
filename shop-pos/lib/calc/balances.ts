import { invoiceBalanceEffect } from './returns';
import type { Invoice, LedgerEntry } from '@/lib/types';
export function ledgerEffect(entry: Pick<LedgerEntry, 'debit' | 'credit'> | null) {
  return entry ? entry.debit - entry.credit : 0;
}
export function balanceDelta(
  before: Pick<LedgerEntry, 'debit' | 'credit'> | null,
  after: Pick<LedgerEntry, 'debit' | 'credit'> | null,
) {
  return ledgerEffect(after) - ledgerEffect(before);
}
export function statement(entries: LedgerEntry[], opening = 0) {
  let balance = opening;
  return [...entries]
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.id.localeCompare(b.id),
    )
    .map((entry) => ({ ...entry, runningBalance: (balance += ledgerEffect(entry)) }));
}

// Unallocated receipts and discounts settle opening/adjustment debt first,
// then the oldest invoice. Recomputed live after edits; no stale allocation docs.
export function customerBills(invoices: Invoice[], entries: LedgerEntry[]) {
  const rows = [...invoices].sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
  const other = entries.filter((e) => !e.refInvoiceId).reduce((n, e) => n + ledgerEffect(e), 0);
  let credit =
    Math.max(-other, 0) + rows.reduce((n, i) => n + Math.max(-invoiceBalanceEffect(i), 0), 0);
  let otherBalance = Math.max(other, 0);
  const againstOther = Math.min(credit, otherBalance);
  otherBalance -= againstOther;
  credit -= againstOther;
  const bills = rows.map((invoice) => {
    const due = Math.max(invoiceBalanceEffect(invoice), 0);
    const allocated = Math.min(due, credit);
    credit -= allocated;
    return { invoice, remaining: due - allocated, allocated };
  });
  return { bills, otherBalance, creditBalance: credit };
}
export function paymentCash(entry: LedgerEntry) {
  return entry.credit - (entry.discountAmount || 0);
}
