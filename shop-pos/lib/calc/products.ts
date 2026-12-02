import type { Product } from '@/lib/types';

export const normalizeProductText = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
const skuKey = (value: string) => normalizeProductText(value).replace(/\s/gu, '');
type Identity = Pick<Product, 'name' | 'category' | 'sku'>;
export function sameProductIdentity(a: Identity, b: Identity) {
  return (
    skuKey(a.sku) === skuKey(b.sku) &&
    normalizeProductText(a.name) === normalizeProductText(b.name) &&
    normalizeProductText(a.category) === normalizeProductText(b.category)
  );
}
export function assertUniqueProduct(input: Identity, products: Product[], id?: string) {
  const duplicate = products.find(
    (p) =>
      p.id !== id &&
      (skuKey(p.sku) === skuKey(input.sku) ||
        (normalizeProductText(p.name) === normalizeProductText(input.name) &&
          normalizeProductText(p.category) === normalizeProductText(input.category))),
  );
  if (duplicate)
    throw new Error(
      `Duplicate item: ${duplicate.name} (${duplicate.sku}) already exists${duplicate.isActive ? '. Edit the existing item or add stock through a purchase.' : '. Enable Show deleted items and restore it instead.'}`,
    );
}
export function categoryValues(products: Product[]) {
  const groups = new Map<
    string,
    { category: string; products: number; cost: number; retail: number }
  >();
  for (const p of products) {
    const key = normalizeProductText(p.category);
    const group = groups.get(key) || { category: p.category, products: 0, cost: 0, retail: 0 };
    group.products++;
    group.cost += Math.round(p.stockQty * p.purchasePrice);
    group.retail += Math.round(p.stockQty * p.salePrice);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.category.localeCompare(b.category));
}
