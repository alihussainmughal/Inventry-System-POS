import { assertCurrent } from './core';
import { productSchema, type ProductForm } from '@/lib/validators';
import { assertUniqueProduct, sameProductIdentity } from '@/lib/calc/products';
import {
  atomic,
  guarded,
  listRecords,
  serviceContext,
  newId,
  stamped,
  type ServiceContext,
  type UnitOfWork,
} from './core';
import type { Product } from '@/lib/types';
export function addStockMovement(
  u: UnitOfWork,
  productId: string,
  qtyChange: number,
  refType: string,
  refId: string,
  reason: 'sale' | 'purchase' | 'manual' | 'edit',
  note: string,
  date = u.now,
) {
  if (!qtyChange) return;
  const id = newId(u.context.db, 'stockMovements');
  u.put(
    'stockMovements',
    id,
    stamped({ productId, date, qtyChange, reason, refType, refId, note }, id, u.now),
  );
}
async function saveInTransaction(u: UnitOfWork, input: ProductForm, id: string) {
  const old = await u.get('products', id);
  const next = stamped<Product>(
    {
      ...input,
      nameLower: input.name.toLowerCase(),
      basePurchasePrice:
        !old || old.purchasePrice !== input.purchasePrice
          ? input.purchasePrice
          : old.basePurchasePrice,
    },
    id,
    u.now,
    old,
  );
  u.put('products', id, next);
  addStockMovement(
    u,
    id,
    Math.round((next.stockQty - (old?.stockQty || 0)) * 1000) / 1000,
    'product',
    id,
    'manual',
    old ? 'Manual stock correction' : 'Opening stock',
  );
  u.audit('product', id, old, next, `${old ? 'Updated' : 'Created'} ${next.name}`);
  return next;
}
export async function saveProduct(
  input: ProductForm,
  id?: string,
  context?: ServiceContext,
  expectedUpdatedAt?: Date,
) {
  const parsed = productSchema.parse(input);
  const ctx = serviceContext(context);
  return guarded(
    ctx,
    () => listRecords(ctx, 'products'),
    async (u, _shop, products) => {
      const old = id ? await u.get('products', id) : null;
      if (id) assertCurrent(old, id, expectedUpdatedAt);
      if (!old || !sameProductIdentity(old, parsed) || (!old.isActive && parsed.isActive))
        assertUniqueProduct(parsed, products, id);
      return saveInTransaction(u, parsed, id || newId(ctx.db, 'products'));
    },
  );
}
export async function hideProduct(id: string, context?: ServiceContext, expectedUpdatedAt?: Date) {
  const ctx = serviceContext(context);
  return atomic(ctx, async (u) => {
    const old = await u.get('products', id);
    if (!old) throw new Error('Product no longer exists.');
    assertCurrent(old, id, expectedUpdatedAt);
    if (!old.isActive) return;
    const next = { ...old, isActive: false, updatedAt: u.now };
    u.put('products', id, next);
    u.audit(
      'product',
      id,
      old,
      next,
      `Deleted ${old.name} from active inventory; stock and invoice history retained`,
    );
  });
}
export async function importProducts(inputs: ProductForm[], context?: ServiceContext) {
  if (inputs.length > 100) throw new Error('Import up to 100 products at a time.');
  const parsed = inputs.map((input) => productSchema.parse(input));
  const ctx = serviceContext(context);
  return guarded(
    ctx,
    () => listRecords(ctx, 'products'),
    async (u, _shop, products) => {
      const checked = [...products];
      for (const input of parsed) {
        assertUniqueProduct(input, checked);
        checked.push(await saveInTransaction(u, input, newId(ctx.db, 'products')));
      }
    },
  );
}
