import type { Purchase, PurchaseLine } from '@/lib/types';
import { safeMoney } from './invoices';
export function purchaseTotals(lines: PurchaseLine[], paidAmount: number) {
  if (!lines.length) throw new Error('Add at least one purchase line.');
  const computed = lines.map((l) => ({
    ...l,
    lineTotal: safeMoney(Math.round(l.qty * safeMoney(l.unitCost))),
  }));
  const total = safeMoney(computed.reduce((n, l) => n + l.lineTotal, 0));
  safeMoney(paidAmount);
  if (paidAmount > total) throw new Error('Paid amount cannot exceed the purchase total.');
  return { lines: computed, total, paidAmount };
}
export function latestPurchaseCost(productId: string, purchases: Purchase[], fallback: number) {
  const latest = purchases
    .filter((p) => p.addToInventory && p.lines.some((l) => l.productId === productId))
    .sort(
      (a, b) =>
        b.date.getTime() - a.date.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )[0];
  return latest?.lines.filter((l) => l.productId === productId).at(-1)?.unitCost ?? fallback;
}
