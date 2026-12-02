import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { LocalStore } from '@/lib/local/store';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CollectionName, Base } from '@/lib/types';
import { readFileSync } from 'node:fs';
import type { Firestore } from 'firebase/firestore';
import { saveProduct, hideProduct, importProducts } from '@/lib/services/products';
import { listRecords, type ServiceContext } from '@/lib/services/core';
let env: RulesTestEnvironment, ctx: ServiceContext;
let store: LocalStore | undefined, directory: string;
async function corrupt(kind: CollectionName, id: string, patch: object) {
  if (store)
    store.commit(store.generation(), [
      { kind, id, value: { ...store.get(kind, id), ...patch } as Base },
    ]);
  else
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), kind, id), patch, { merge: true });
    });
}
beforeAll(async () => {
  if (process.env.SHOP_TEST_LOCAL === 'true') {
    directory = mkdtempSync(join(tmpdir(), 'shop-services-'));
    store = new LocalStore(join(directory, 'shop.sqlite'));
    ctx = {
      db: null,
      local: store.transport(),
      actorId: 'test-owner',
      actorEmail: 'owner@test.local',
    };
    return;
  }
  env = await initializeTestEnvironment({
    projectId: 'demo-shop-pos-services',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  ctx = {
    db: env.authenticatedContext('test-owner', { admin: true }).firestore() as unknown as Firestore,
    actorId: 'test-owner',
    actorEmail: 'owner@test.local',
  };
});
beforeEach(async () => {
  if (store) store.db.exec('DELETE FROM documents; UPDATE meta SET generation=generation+1;');
  else await env.clearFirestore();
});
afterAll(async () => {
  if (store) {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  } else await env.cleanup();
});
const product = {
  name: 'Oil filter',
  sku: 'FLT-1',
  category: 'Filters',
  purchasePrice: 50000,
  salePrice: 80000,
  stockQty: 20,
  lowStockThreshold: 5,
  unit: 'pcs',
  isActive: true,
};
describe('atomic inventory services', () => {
  it('rejects duplicate SKU and name/category variants, including deleted products', async () => {
    const p = await saveProduct(product, undefined, ctx);
    await expect(
      saveProduct({ ...product, name: 'Another item', sku: ' flt-1 ' }, undefined, ctx),
    ).rejects.toThrow('Duplicate item');
    await expect(
      saveProduct(
        { ...product, name: ' OIL   FILTER ', category: 'filters', sku: 'OTHER' },
        undefined,
        ctx,
      ),
    ).rejects.toThrow('Duplicate item');
    await saveProduct({ ...p, salePrice: 90000 }, p.id, ctx);
    await hideProduct(p.id, ctx);
    await expect(saveProduct(product, undefined, ctx)).rejects.toThrow('Show deleted items');
    const hidden = (await listRecords(ctx, 'products'))[0];
    await saveProduct({ ...hidden, isActive: true }, p.id, ctx);
    expect(await listRecords(ctx, 'products')).toHaveLength(1);
    expect((await listRecords(ctx, 'products'))[0].isActive).toBe(true);
  });
  it('rejects a CSV batch atomically when it repeats a row or an existing product', async () => {
    await expect(importProducts([product, { ...product, sku: 'FLT-2' }], ctx)).rejects.toThrow(
      'Duplicate item',
    );
    expect(await listRecords(ctx, 'products')).toHaveLength(0);
    expect(await listRecords(ctx, 'stockMovements')).toHaveLength(0);
    expect(await listRecords(ctx, 'auditLogs')).toHaveLength(0);
    await saveProduct(product, undefined, ctx);
    await expect(
      importProducts([{ ...product, name: 'New part', sku: 'NEW-1' }, product], ctx),
    ).rejects.toThrow('Duplicate item');
    expect(await listRecords(ctx, 'products')).toHaveLength(1);
  });
  it('serializes concurrent duplicate creation so only one item and opening movement are saved', async () => {
    const results = await Promise.allSettled([
      saveProduct(product, undefined, ctx),
      saveProduct(product, undefined, ctx),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await listRecords(ctx, 'products')).toHaveLength(1);
    expect(await listRecords(ctx, 'stockMovements')).toHaveLength(1);
    expect(await listRecords(ctx, 'auditLogs')).toHaveLength(1);
  });
  it('rejects stale deletion and keeps a deleted item’s stock and movements', async () => {
    const p = await saveProduct(product, undefined, ctx);
    const edited = await saveProduct({ ...p, stockQty: 17 }, p.id, ctx);
    await expect(hideProduct(p.id, ctx, p.updatedAt)).rejects.toThrow('changed while');
    await hideProduct(p.id, ctx, edited.updatedAt);
    const hidden = (await listRecords(ctx, 'products'))[0];
    expect(hidden.isActive).toBe(false);
    expect(hidden.stockQty).toBe(17);
    expect(
      (await listRecords(ctx, 'stockMovements')).reduce((sum, m) => sum + m.qtyChange, 0),
    ).toBe(17);
  });
  it('keeps stock movements equal to stock and audits every correction', async () => {
    const p = await saveProduct(product, undefined, ctx);
    await saveProduct({ ...p, stockQty: 12, salePrice: 90000 }, p.id, ctx);
    const movements = await listRecords(ctx, 'stockMovements');
    expect(movements.reduce((n, m) => n + m.qtyChange, 0)).toBe(12);
    expect((await listRecords(ctx, 'auditLogs')).length).toBe(2);
    await hideProduct(p.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].isActive).toBe(false);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(12);
  });
});

import { saveCustomer } from '@/lib/services/customers';
import { saveInvoice, deleteInvoice } from '@/lib/services/invoices';
import { aggregateReport } from '@/lib/calc/reports';
import type { InvoiceForm } from '@/lib/validators';
const customer = (name: string) => ({
  name,
  phone: '03001234567',
  address: 'Lahore',
  notes: '',
  openingBalance: 0,
});
describe('invoice consistency engine', () => {
  it('edits a past paid invoice across quantity, customer, payment and date, then fully reverses deletion', async () => {
    const p = await saveProduct(product, undefined, ctx),
      a = await saveCustomer(customer('Ali'), undefined, ctx),
      b = await saveCustomer(customer('Bilal'), undefined, ctx);
    const input: InvoiceForm = {
      date: new Date('2026-10-01T07:00:00Z'),
      customerId: a.id,
      customerName: a.name,
      lines: [
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          qty: 2,
          unitPrice: 80000,
          costPrice: 50000,
          discountType: 'amount',
          discountValue: 0,
          lineTotal: 0,
        },
      ],
      paymentMode: 'cash',
      amountPaid: 200000,
      raastRef: '',
      note: '',
    };
    const invoice = await saveInvoice(input, undefined, ctx);
    expect(invoice.change).toBe(40000);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(18);
    expect((await listRecords(ctx, 'customers')).find((c) => c.id === a.id)?.balance).toBe(0);
    expect(
      (await listRecords(ctx, 'ledgerEntries'))
        .filter((e) => e.refInvoiceId === invoice.id)
        .reduce((n, e) => n + e.debit - e.credit, 0),
    ).toBe(0);
    const edited = await saveInvoice(
      {
        ...input,
        customerId: b.id,
        date: new Date('2026-11-04T07:00:00Z'),
        paymentMode: 'credit',
        amountPaid: 50000,
        lines: [{ ...input.lines[0], qty: 3, costPrice: 55000 }],
      },
      invoice.id,
      ctx,
    );
    expect(edited.invoiceNo).toBe(invoice.invoiceNo);
    expect(edited.balanceDue).toBe(190000);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(17);
    const customers = await listRecords(ctx, 'customers');
    expect(customers.find((c) => c.id === a.id)?.balance).toBe(0);
    expect(customers.find((c) => c.id === b.id)?.balance).toBe(190000);
    const entries = await listRecords(ctx, 'ledgerEntries');
    expect(entries.every((e) => e.customerId === b.id)).toBe(true);
    expect(entries.every((e) => e.date.toISOString() === '2026-11-04T07:00:00.000Z')).toBe(true);
    expect(aggregateReport([edited], [], [], customers, entries).netProfit).toBe(75000);
    await deleteInvoice(invoice.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect((await listRecords(ctx, 'customers')).every((c) => c.balance === 0)).toBe(true);
    expect(await listRecords(ctx, 'ledgerEntries')).toHaveLength(0);
    expect(await listRecords(ctx, 'invoices')).toHaveLength(0);
    const logs = (await listRecords(ctx, 'auditLogs')).filter((a) => a.entityType === 'invoice');
    expect(logs).toHaveLength(3);
    expect(
      logs.some((a) => a.action === 'delete' && a.before?.invoiceNo === invoice.invoiceNo),
    ).toBe(true);
  });
  it('assigns unique invoice numbers for concurrent sales and retains cost snapshots', async () => {
    const p = await saveProduct(product, undefined, ctx);
    const input: InvoiceForm = {
      date: new Date(),
      customerId: null,
      customerName: 'Walk-in',
      lines: [
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          qty: 1,
          unitPrice: p.salePrice,
          costPrice: p.purchasePrice,
          discountType: 'amount',
          discountValue: 0,
          lineTotal: 0,
        },
      ],
      paymentMode: 'cash',
      amountPaid: p.salePrice,
      raastRef: '',
      note: '',
    };
    const invoices = await Promise.all([
      saveInvoice(input, undefined, ctx),
      saveInvoice(input, undefined, ctx),
    ]);
    expect(new Set(invoices.map((i) => i.invoiceNo)).size).toBe(2);
    await saveProduct({ ...p, stockQty: 18, purchasePrice: 60000 }, p.id, ctx);
    expect((await listRecords(ctx, 'invoices')).every((i) => i.lines[0].costPrice === 50000)).toBe(
      true,
    );
  });
});

import { saveLedger, deleteLedger } from '@/lib/services/ledger';
import { deleteCustomer } from '@/lib/services/customers';
describe('customer and ledger lifecycle', () => {
  it('edits and deletes payments and opening balances without losing running balance', async () => {
    const c = await saveCustomer({ ...customer('Ali'), openingBalance: 100000 }, undefined, ctx);
    const payment = await saveLedger(
      {
        customerId: c.id,
        date: new Date(),
        type: 'payment',
        debit: 0,
        credit: 30000,
        mode: 'cash',
        note: 'Received',
      },
      undefined,
      ctx,
    );
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(70000);
    await saveLedger(
      { ...payment, type: 'payment', credit: 45000, mode: 'raast' },
      payment.id,
      ctx,
    );
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(55000);
    await deleteLedger(payment.id, ctx);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(100000);
    const opening = (await listRecords(ctx, 'ledgerEntries'))[0];
    await saveLedger({ ...opening, type: 'opening', debit: 120000 }, opening.id, ctx);
    expect((await listRecords(ctx, 'customers'))[0].openingBalance).toBe(120000);
    await deleteLedger(opening.id, ctx);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(0);
    expect((await listRecords(ctx, 'customers'))[0].openingBalance).toBe(0);
  });
  it('moves an adjustment between customers and reverses customer cascade stock', async () => {
    const a = await saveCustomer(customer('Ali'), undefined, ctx),
      b = await saveCustomer(customer('Bilal'), undefined, ctx);
    const entry = await saveLedger(
      {
        customerId: a.id,
        date: new Date(),
        type: 'adjustment',
        debit: 2000,
        credit: 0,
        mode: null,
        note: 'Adjustment',
      },
      undefined,
      ctx,
    );
    await saveLedger(
      { ...entry, type: 'adjustment', customerId: b.id, debit: 4000 },
      entry.id,
      ctx,
    );
    expect((await listRecords(ctx, 'customers')).find((c) => c.id === a.id)?.balance).toBe(0);
    expect((await listRecords(ctx, 'customers')).find((c) => c.id === b.id)?.balance).toBe(4000);
    const p = await saveProduct(product, undefined, ctx);
    await saveInvoice(
      {
        date: new Date(),
        customerId: b.id,
        customerName: b.name,
        lines: [
          {
            productId: p.id,
            name: p.name,
            sku: p.sku,
            qty: 2,
            unitPrice: p.salePrice,
            costPrice: p.purchasePrice,
            discountType: 'amount',
            discountValue: 0,
            lineTotal: 0,
          },
        ],
        paymentMode: 'credit',
        amountPaid: 0,
        raastRef: '',
        note: '',
      },
      undefined,
      ctx,
    );
    await deleteCustomer(b.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect(await listRecords(ctx, 'invoices')).toHaveLength(0);
    expect(await listRecords(ctx, 'ledgerEntries')).toHaveLength(0);
    expect(await listRecords(ctx, 'customers')).toHaveLength(1);
  });
});

import { savePurchase, deletePurchase } from '@/lib/services/purchases';
import { saveExpense, deleteExpense } from '@/lib/services/expenses';
describe('purchase and expense lifecycle', () => {
  it('reverses purchase stock and restores the latest remaining cost on edits/deletes', async () => {
    const p = await saveProduct(product, undefined, ctx);
    const make = (date: string, qty: number, cost: number) => ({
      date: new Date(date),
      supplierName: 'Parts supplier',
      lines: [{ productId: p.id, name: p.name, qty, unitCost: cost, lineTotal: 0 }],
      paidAmount: 0,
      addToInventory: true,
      note: '',
    });
    const first = await savePurchase(make('2026-10-01', 10, 45000), undefined, ctx);
    const second = await savePurchase(make('2026-11-01', 5, 60000), undefined, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(35);
    expect((await listRecords(ctx, 'products'))[0].purchasePrice).toBe(60000);
    await savePurchase(make('2026-10-01', 7, 40000), first!.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(32);
    expect((await listRecords(ctx, 'products'))[0].purchasePrice).toBe(60000);
    await deletePurchase(second!.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(27);
    expect((await listRecords(ctx, 'products'))[0].purchasePrice).toBe(40000);
    await deletePurchase(first!.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect((await listRecords(ctx, 'products'))[0].purchasePrice).toBe(50000);
    expect((await listRecords(ctx, 'stockMovements')).reduce((n, m) => n + m.qtyChange, 0)).toBe(
      20,
    );
  });
  it('edits expenses without counting purchases as operating costs', async () => {
    const e = await saveExpense(
      {
        date: new Date(),
        category: 'rent',
        description: 'Rent',
        amount: 100000,
        supplierName: 'Landlord',
        paymentMode: 'cash',
      },
      undefined,
      ctx,
    );
    await saveExpense({ ...e, amount: 120000 }, e.id, ctx);
    expect(aggregateReport([], await listRecords(ctx, 'expenses'), [], [], []).netProfit).toBe(
      -120000,
    );
    await deleteExpense(e.id, ctx);
    expect(await listRecords(ctx, 'expenses')).toHaveLength(0);
    expect(
      (await listRecords(ctx, 'auditLogs')).filter((a) => a.entityType === 'expense'),
    ).toHaveLength(3);
  });
});

import { atomic } from '@/lib/services/core';
import { previewMaintenance, applyMaintenance } from '@/lib/services/maintenance';
import { exportBackup, previewImport, applyImport } from '@/lib/services/backup';
import { doc, setDoc } from 'firebase/firestore';
describe('maintenance and restore', () => {
  it('previews and repairs stock and balances idempotently', async () => {
    const p = await saveProduct(product, undefined, ctx);
    const c = await saveCustomer({ ...customer('Ali'), openingBalance: 10000 }, undefined, ctx);
    await corrupt('products', p.id, { stockQty: 999 });
    await corrupt('customers', c.id, { balance: 999, openingBalance: 500 });
    const stock = await previewMaintenance('stock', ctx);
    expect(stock.changes).toHaveLength(1);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(999);
    await applyMaintenance(stock, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect((await previewMaintenance('stock', ctx)).changes).toHaveLength(0);
    const balances = await previewMaintenance('balances', ctx);
    await applyMaintenance(balances, ctx);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(10000);
    expect((await listRecords(ctx, 'customers'))[0].openingBalance).toBe(10000);
    expect((await previewMaintenance('balances', ctx)).changes).toHaveLength(0);
  });
  it('rejects stale previews and repairs corrupt invoice totals plus canonical ledger', async () => {
    const p = await saveProduct(product, undefined, ctx);
    const c = await saveCustomer(customer('Ali'), undefined, ctx);
    const invoice = await saveInvoice(
      {
        date: new Date(),
        customerId: c.id,
        customerName: c.name,
        lines: [
          {
            productId: p.id,
            name: p.name,
            sku: p.sku,
            qty: 1,
            unitPrice: p.salePrice,
            costPrice: p.purchasePrice,
            discountType: 'amount',
            discountValue: 0,
            lineTotal: 0,
          },
        ],
        paymentMode: 'credit',
        amountPaid: 0,
        raastRef: '',
        note: '',
      },
      undefined,
      ctx,
    );
    const stale = await previewMaintenance('stock', ctx);
    await saveProduct({ ...p, stockQty: 19, salePrice: 90000 }, p.id, ctx);
    await expect(applyMaintenance(stale, ctx)).rejects.toThrow('changed');
    await corrupt('invoices', invoice.id, { total: 1, balanceDue: 1 });
    const plan = await previewMaintenance('totals', ctx);
    expect(plan.changes.length).toBeGreaterThan(0);
    await applyMaintenance(plan, ctx);
    expect((await listRecords(ctx, 'invoices'))[0].total).toBe(80000);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(80000);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(19);
    expect((await previewMaintenance('totals', ctx)).changes).toHaveLength(0);
  });
  it('round-trips a full backup, validates consistency, and restores atomically while retaining audit history', async () => {
    const p = await saveProduct(product, undefined, ctx);
    await saveCustomer({ ...customer('Ali'), openingBalance: 5000 }, undefined, ctx);
    const backup = JSON.parse(JSON.stringify(await exportBackup(ctx))) as unknown;
    expect((await previewImport(backup, ctx)).changes).toHaveLength(0);
    await saveProduct({ ...p, stockQty: 11 }, p.id, ctx);
    await saveExpense(
      {
        date: new Date(),
        description: 'Later expense',
        category: 'misc',
        amount: 500,
        supplierName: '',
        paymentMode: 'cash',
      },
      undefined,
      ctx,
    );
    const logCount = (await listRecords(ctx, 'auditLogs')).length;
    const plan = await previewImport(backup, ctx);
    expect(plan.changes.length).toBeGreaterThan(0);
    await applyImport(plan, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect(await listRecords(ctx, 'expenses')).toHaveLength(0);
    expect((await listRecords(ctx, 'auditLogs')).length).toBeGreaterThan(logCount);
    expect((await previewImport(backup, ctx)).changes).toHaveLength(0);
  });
  it('rejects negative stock sales without partial writes', async () => {
    const p = await saveProduct({ ...product, stockQty: 0 }, undefined, ctx);
    await atomic(ctx, async (u, shop) => {
      const changed = { ...shop, allowNegativeStock: false };
      u.put('settings', 'shop', changed);
      u.audit('settings', 'shop', shop, changed, 'Disable negative stock for test');
    });
    const auditCount = (await listRecords(ctx, 'auditLogs')).length;
    await expect(
      saveInvoice(
        {
          date: new Date(),
          customerId: null,
          customerName: 'Walk-in',
          lines: [
            {
              productId: p.id,
              name: p.name,
              sku: p.sku,
              qty: 1,
              unitPrice: p.salePrice,
              costPrice: p.purchasePrice,
              discountType: 'amount',
              discountValue: 0,
              lineTotal: 0,
            },
          ],
          paymentMode: 'cash',
          amountPaid: p.salePrice,
          raastRef: '',
          note: '',
        },
        undefined,
        ctx,
      ),
    ).rejects.toThrow('Insufficient stock');
    expect(await listRecords(ctx, 'invoices')).toHaveLength(0);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(0);
    expect((await listRecords(ctx, 'auditLogs')).length).toBe(auditCount);
  });
});

it('rejects stale edits and does not recreate deleted records', async () => {
  const p = await saveProduct(product, undefined, ctx);
  await saveProduct({ ...p, stockQty: 15 }, p.id, ctx);
  await expect(saveProduct({ ...p, salePrice: 90000 }, p.id, ctx, p.updatedAt)).rejects.toThrow(
    'changed while',
  );
  expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(15);
  const expense = await saveExpense(
    {
      date: new Date(),
      description: 'Temporary expense',
      category: 'misc',
      amount: 500,
      supplierName: '',
      paymentMode: 'cash',
    },
    undefined,
    ctx,
  );
  await deleteExpense(expense.id, ctx);
  await expect(saveExpense(expense, expense.id, ctx)).rejects.toThrow('deleted');
  expect(await listRecords(ctx, 'expenses')).toHaveLength(0);
});

import { reportReturns, invoiceLedger } from '@/lib/calc/returns';
import { customerBills } from '@/lib/calc/balances';
import { parseBackup } from '@/lib/services/backup';
import { where } from '@/lib/local/protocol';
describe('returns and settlement discounts', () => {
  async function createSale() {
    const p = await saveProduct(product, undefined, ctx),
      c = await saveCustomer(customer('Return customer'), undefined, ctx);
    const i = await saveInvoice(
      {
        date: new Date('2026-11-01T07:00:00Z'),
        customerId: c.id,
        customerName: c.name,
        lines: [
          {
            productId: p.id,
            name: p.name,
            sku: p.sku,
            qty: 3,
            unitPrice: 80000,
            costPrice: 50000,
            discountType: 'amount',
            discountValue: 0,
            lineTotal: 0,
          },
        ],
        billDiscountType: 'amount',
        billDiscountValue: 30000,
        paymentMode: 'credit',
        amountPaid: 0,
        raastRef: '',
        note: '',
      },
      undefined,
      ctx,
    );
    return { p, c, i };
  }
  it('creates, edits and removes a return, reconciling stock, refund, ledger and dated reports', async () => {
    const { p, c, i } = await createSale();
    const returned = await saveInvoice(
      {
        ...i,
        returns: [
          {
            id: 'ret',
            date: new Date('2026-11-05T07:00:00Z'),
            lines: [{ productId: p.id, qty: 1 }],
            refundAmount: 10000,
            mode: 'raast',
            note: 'Wrong size',
          },
        ],
      },
      i.id,
      ctx,
    );
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(18);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(150000);
    expect(
      (await listRecords(ctx, 'ledgerEntries')).reduce((n, l) => n + l.debit - l.credit, 0),
    ).toBe(150000);
    expect(
      (await listRecords(ctx, 'invoices', [where('returnPeriods', 'array-contains', '2026-11-05')]))
        .length,
    ).toBe(1);
    const report = aggregateReport([], [], [], [], [], reportReturns([returned]));
    expect(report.revenue).toBe(-70000);
    expect(report.cogs).toBe(-50000);
    expect(report.cashByMode.raast).toBe(-10000);
    const edited = await saveInvoice(
      { ...returned, returns: [{ ...returned.returns![0], lines: [{ productId: p.id, qty: 2 }] }] },
      i.id,
      ctx,
    );
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(19);
    expect((await listRecords(ctx, 'customers')).find((x) => x.id === c.id)?.balance).toBe(80000);
    expect(
      parseBackup(JSON.parse(JSON.stringify(await exportBackup(ctx)))).records.invoices[0]
        .returns?.[0].date,
    ).toBeInstanceOf(Date);
    expect((await previewMaintenance('totals', ctx)).changes).toHaveLength(0);
    await expect(
      saveInvoice({ ...edited, lines: edited.lines.map((l) => ({ ...l, qty: 1 })) }, i.id, ctx),
    ).rejects.toThrow('Return quantity exceeds');
    const without = await saveInvoice({ ...edited, returns: [] }, i.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(17);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(210000);
    expect(invoiceLedger(without)).toHaveLength(1);
    await deleteInvoice(i.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(0);
  });
  it('payment discount settles bills, edits and deletes atomically without overstating cash', async () => {
    const { i, c } = await createSale();
    const p = await saveLedger(
      {
        customerId: c.id,
        date: new Date('2026-11-05T07:00:00Z'),
        type: 'payment',
        debit: 0,
        credit: 210000,
        discountAmount: 10000,
        mode: 'cash',
        note: 'Settled',
      },
      undefined,
      ctx,
    );
    const ledger = await listRecords(ctx, 'ledgerEntries');
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(0);
    expect(customerBills([i], ledger).bills[0].remaining).toBe(0);
    const m = aggregateReport([i], [], [], [], ledger);
    expect(m.paymentsReceived).toBe(200000);
    expect(m.paymentDiscounts).toBe(10000);
    expect(m.netProfit).toBe(50000);
    await saveLedger({ ...p, type: 'payment', credit: 110000, discountAmount: 10000 }, p.id, ctx);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(100000);
    await deleteLedger(p.id, ctx);
    expect((await listRecords(ctx, 'customers'))[0].balance).toBe(210000);
  });
  it('keeps return effects consistent when the invoice customer changes and the invoice is deleted', async () => {
    const { i, p, c } = await createSale();
    const other = await saveCustomer(customer('Other'), undefined, ctx);
    const returned = await saveInvoice(
      {
        ...i,
        returns: [
          {
            id: 'r',
            date: new Date('2026-11-05T07:00:00Z'),
            lines: [{ productId: p.id, qty: 1 }],
            refundAmount: 0,
            mode: 'cash',
            note: '',
          },
        ],
      },
      i.id,
      ctx,
    );
    await saveInvoice({ ...returned, customerId: other.id }, i.id, ctx);
    const customers = await listRecords(ctx, 'customers');
    expect(customers.find((x) => x.id === c.id)?.balance).toBe(0);
    expect(customers.find((x) => x.id === other.id)?.balance).toBe(140000);
    await deleteInvoice(i.id, ctx);
    expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(20);
    expect((await listRecords(ctx, 'ledgerEntries')).length).toBe(0);
    expect((await listRecords(ctx, 'customers')).every((x) => x.balance === 0)).toBe(true);
  });
});

it('preserves optional vehicle details and sale notes through edits and backups', async () => {
  const p = await saveProduct(product, undefined, ctx);
  const sale = await saveInvoice(
    {
      date: new Date(),
      customerId: null,
      customerName: 'Walk-in',
      paymentMode: 'cash',
      amountPaid: p.salePrice,
      raastRef: '',
      note: 'Oil and filter service',
      carNumber: ' LEA-1234 ',
      mileage: 45000,
      lines: [
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          qty: 1,
          unitPrice: p.salePrice,
          costPrice: p.purchasePrice,
          discountType: 'amount',
          discountValue: 0,
          lineTotal: 0,
        },
      ],
    },
    undefined,
    ctx,
  );
  expect(sale.carNumber).toBe('LEA-1234');
  const restored = parseBackup(JSON.parse(JSON.stringify(await exportBackup(ctx))));
  expect(restored.records.invoices[0]).toMatchObject({
    carNumber: 'LEA-1234',
    mileage: 45000,
    note: 'Oil and filter service',
  });
  await expect(saveInvoice({ ...sale, mileage: -1 }, sale.id, ctx)).rejects.toThrow();
  await saveInvoice({ ...sale, carNumber: '', mileage: null, note: '' }, sale.id, ctx);
  expect((await listRecords(ctx, 'invoices'))[0]).toMatchObject({
    carNumber: '',
    mileage: null,
    note: '',
  });
  expect((await listRecords(ctx, 'products'))[0].stockQty).toBe(19);
});
