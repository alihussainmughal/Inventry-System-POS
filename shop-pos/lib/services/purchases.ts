import { assertCurrent } from './core';
import { doc, getDoc, where, orderBy, limit } from 'firebase/firestore';
import { purchaseSchema, type PurchaseForm } from '@/lib/validators';
import { purchaseTotals, latestPurchaseCost } from '@/lib/calc/purchases';
import { stockDiff } from '@/lib/calc/stock';
import { guarded, serviceContext, newId, stamped, listRecords, type ServiceContext } from './core';
import { fromDoc } from '@/lib/firebase/converters';
import { addStockMovement } from './products';
import type { Purchase } from '@/lib/types';
async function mutatePurchase(
  input: PurchaseForm | null,
  id: string,
  ctx: ServiceContext,
  editing = false,
  expectedUpdatedAt?: Date,
) {
  return guarded(
    ctx,
    async () => {
      const snap = await getDoc(doc(ctx.db, 'purchases', id));
      const old = snap.exists() ? fromDoc<Purchase>(snap) : null;
      const ids = [
        ...new Set(
          [...(old?.lines || []), ...(input?.lines || [])]
            .map((l) => l.productId)
            .filter((v): v is string => Boolean(v)),
        ),
      ];
      const candidates = (
        await Promise.all(
          ids.map((productId) =>
            listRecords(ctx, 'purchases', [
              where('productIds', 'array-contains', productId),
              where('addToInventory', '==', true),
              orderBy('date', 'desc'),
              orderBy('createdAt', 'desc'),
              limit(2),
            ]),
          ),
        )
      ).flat();
      return { ids, candidates: [...new Map(candidates.map((p) => [p.id, p])).values()] };
    },
    async (u, _shop, snapshot) => {
      const old = await u.get('purchases', id);
      if (editing) assertCurrent(old, id, expectedUpdatedAt);
      if (!input && !old) throw new Error('Purchase no longer exists.');
      const next = input
        ? stamped<Purchase>(
            {
              ...input,
              ...purchaseTotals(input.lines, input.paidAmount),
              productIds: [
                ...new Set(
                  input.lines.map((l) => l.productId).filter((v): v is string => Boolean(v)),
                ),
              ],
            },
            id,
            u.now,
            old,
          )
        : null;
      const diff = stockDiff(
        old?.addToInventory ? old.lines : [],
        next?.addToInventory ? next.lines : [],
        1,
      );
      const candidates = [
        ...snapshot.candidates.filter((p) => p.id !== id),
        ...(next ? [next] : []),
      ];
      for (const productId of snapshot.ids) {
        const product = await u.get('products', productId);
        if (!product)
          throw new Error('A purchase product no longer exists. Choose another product.');
        const delta = diff[productId] || 0;
        const cost = latestPurchaseCost(productId, candidates, product.basePurchasePrice);
        u.put('products', productId, {
          ...product,
          stockQty: Math.round((product.stockQty + delta) * 1000) / 1000,
          purchasePrice: cost,
          updatedAt: u.now,
        });
        addStockMovement(
          u,
          productId,
          delta,
          'purchase',
          id,
          old ? 'edit' : 'purchase',
          `${next ? 'Purchase' : 'Reversed purchase'} · ${next?.supplierName || old?.supplierName}`,
          next?.date || u.now,
        );
      }
      if (next) u.put('purchases', id, next);
      else u.remove('purchases', id);
      u.audit(
        'purchase',
        id,
        old,
        next,
        `${next ? (old ? 'Updated' : 'Created') : 'Deleted'} purchase · ${next?.supplierName || old?.supplierName}; stock and latest costs reconciled`,
      );
      return next;
    },
  );
}
export async function savePurchase(
  input: PurchaseForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = purchaseSchema.parse(input),
    ctx = serviceContext(context);
  return mutatePurchase(
    parsed,
    id || newId(ctx.db, 'purchases'),
    ctx,
    Boolean(id),
    expectedUpdatedAt,
  );
}
export async function deletePurchase(id: string, context?: ServiceContext) {
  return mutatePurchase(null, id, serviceContext(context));
}
