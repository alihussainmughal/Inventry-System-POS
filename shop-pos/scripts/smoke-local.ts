// Only against a fresh, disposable package instance, never the user's shop.
import assert from 'node:assert/strict';
import { get as httpGet } from 'node:http';
import { createLocalTransport } from '@/lib/local/client';
import { decodeLocal, encodeLocal, LocalConflict, where } from '@/lib/local/protocol';
import { saveProduct } from '@/lib/services/products';
import { saveCustomer } from '@/lib/services/customers';
import { saveInvoice } from '@/lib/services/invoices';
import { savePurchase } from '@/lib/services/purchases';
import { saveLedger } from '@/lib/services/ledger';
import { exportBackup, previewImport, applyImport } from '@/lib/services/backup';
import { listRecords, type ServiceContext } from '@/lib/services/core';
const base = process.env.SHOP_SMOKE_URL;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
  throw new Error('Set SHOP_SMOKE_URL to a disposable loopback instance.');
const credentials = { email: 'package-test@example.test', password: 'Package-test-12345' };
let cookie = '';
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${base}/api/local/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shop-Local': '1', Cookie: cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(encodeLocal(body)) }),
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) {
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    cookie = setCookie.split(';')[0];
  }
  const result = decodeLocal(await response.json()) as T & { error?: string };
  if (response.status === 409) throw new LocalConflict(result.error);
  if (!response.ok) throw new Error(result.error);
  return result;
}
const context: ServiceContext = {
  db: null,
  local: createLocalTransport(request),
  actorId: 'owner',
  actorEmail: credentials.email,
};
if (process.argv.includes('--verify')) {
  await request('login', credentials);
  const products = await listRecords(context, 'products');
  assert.equal(products.length, 1);
  assert.equal(products[0].stockQty, 8);
  const invoices = await listRecords(context, 'invoices');
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].carNumber, 'TEST-123');
  assert.equal(invoices[0].returns?.length, 1);
  assert.equal((await listRecords(context, 'customers'))[0].balance, 85000);
  console.log(
    'Restart persistence verified: stock, invoice, return, vehicle details and customer balance.',
  );
} else {
  const session = await request<{ setupRequired: boolean }>('session');
  assert.equal(
    session.setupRequired,
    true,
    'Use a new disposable SHOP_HOME; refusing to modify an existing shop.',
  );
  assert.equal((await fetch(`${base}/api/local/revision`)).status, 401);
  const badHostStatus = await new Promise<number | undefined>((resolve, reject) => {
    httpGet(`${base}/api/local/session`, { headers: { Host: 'evil.example' } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(badHostStatus, 403);
  assert.equal(
    (
      await fetch(`${base}/api/local/setup`, {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          'Content-Type': 'application/json',
          'X-Shop-Local': '1',
        },
        body: '{}',
      })
    ).status,
    403,
  );
  await request('setup', credentials);
  await assert.rejects(() => request('setup', credentials), /already configured/);
  assert.equal(
    (
      await fetch(`${base}/api/local/commit`, {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: '{}',
      })
    ).status,
    403,
  );
  const p = await saveProduct(
    {
      name: 'Smoke-test Oil Filter',
      sku: 'SMOKE-1',
      category: 'Filters',
      purchasePrice: 50000,
      salePrice: 80000,
      stockQty: 5,
      lowStockThreshold: 1,
      unit: 'pcs',
      isActive: true,
    },
    undefined,
    context,
  );
  const c = await saveCustomer(
    {
      name: 'Package Test Customer',
      phone: '',
      address: '',
      notes: 'Disposable test data',
      openingBalance: 0,
    },
    undefined,
    context,
  );
  await savePurchase(
    {
      date: new Date('2026-11-05T08:00:00Z'),
      supplierName: 'Test supplier',
      lines: [{ productId: p.id, name: p.name, qty: 5, unitCost: 50000, lineTotal: 250000 }],
      paidAmount: 250000,
      addToInventory: true,
      note: 'HTTP package smoke',
    },
    undefined,
    context,
  );
  const invoice = await saveInvoice(
    {
      date: new Date('2026-11-05T09:00:00Z'),
      customerId: c.id,
      customerName: c.name,
      lines: [
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          qty: 3,
          unitPrice: 75000,
          costPrice: 50000,
          discountType: 'amount',
          discountValue: 0,
          lineTotal: 0,
        },
      ],
      billDiscountType: 'amount',
      billDiscountValue: 15000,
      paymentMode: 'credit',
      amountPaid: 0,
      raastRef: '',
      carNumber: 'TEST-123',
      mileage: 12345,
      note: 'Package verification',
    },
    undefined,
    context,
  );
  assert.equal(invoice.total, 210000);
  await saveInvoice(
    {
      ...invoice,
      returns: [
        {
          id: 'test-return',
          date: new Date('2026-11-05T10:00:00Z'),
          lines: [{ productId: p.id, qty: 1 }],
          refundAmount: 0,
          mode: 'cash',
          note: 'Test return',
        },
      ],
    },
    invoice.id,
    context,
  );
  await saveLedger(
    {
      customerId: c.id,
      date: new Date('2026-11-05T11:00:00Z'),
      type: 'payment',
      debit: 0,
      credit: 55000,
      discountAmount: 5000,
      mode: 'cash',
      note: 'Received 500 plus 50 discount',
    },
    undefined,
    context,
  );
  assert.equal((await listRecords(context, 'products'))[0].stockQty, 8);
  assert.equal((await listRecords(context, 'customers'))[0].balance, 85000);
  assert.equal(
    (
      await listRecords(context, 'invoices', [
        where('date', '>=', new Date('2026-11-05')),
        where('date', '<', new Date('2026-11-06')),
      ])
    ).length,
    1,
  );
  const backup = JSON.parse(JSON.stringify(await exportBackup(context)));
  await saveProduct({ ...p, stockQty: 999 }, p.id, context);
  await applyImport(await previewImport(backup, context), context);
  assert.equal((await listRecords(context, 'products'))[0].stockQty, 8);
  const { generation } = await request<{ generation: number }>('revision');
  await assert.rejects(
    () => request('commit', { generation: generation - 1, writes: [] }),
    LocalConflict,
  );
  const dbBackup = await request<{ filename: string }>('backup', {});
  assert.match(dbBackup.filename, /\.sqlite$/);
  await request('logout', {});
  await assert.rejects(() => request('revision'), /Sign in/);
  await request('login', credentials);
  console.log(
    'HTTP smoke passed: access checks, owner setup/login, purchase, sale, price override, discount, return, settlement, date filter, JSON restore and SQLite backup.',
  );
}
