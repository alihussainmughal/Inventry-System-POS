import { describe, expect, it } from 'vitest';
import { categoryValues } from '@/lib/calc/products';
import type { Product } from '@/lib/types';

describe('category stock valuation', () => {
  it('groups case/spacing variants and sums each product at its own cost and sale price', () => {
    const product = {
      id: 'a',
      createdAt: new Date(),
      updatedAt: new Date(),
      name: 'Oil',
      nameLower: 'oil',
      category: 'Lubricants',
      sku: 'A',
      stockQty: 2.5,
      purchasePrice: 10001,
      basePurchasePrice: 10001,
      salePrice: 15000,
      lowStockThreshold: 1,
      unit: 'L',
      isActive: true,
    } satisfies Product;
    const values = categoryValues([
      product,
      {
        ...product,
        id: 'b',
        category: ' lubricants ',
        stockQty: 3,
        purchasePrice: 20000,
        salePrice: 30000,
      },
      { ...product, id: 'c', category: 'Filters', stockQty: -1 },
    ]);
    expect(values).toEqual([
      { category: 'Filters', products: 1, cost: -10001, retail: -15000 },
      { category: 'Lubricants', products: 2, cost: 85003, retail: 127500 },
    ]);
  });
});
