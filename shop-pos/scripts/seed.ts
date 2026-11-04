import { dateKey, monthKey } from '../lib/dates';
import { fromZonedTime } from 'date-fns-tz';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { DEFAULT_SHOP } from '../lib/types';
import { invoiceTotals, appliedPayment } from '../lib/calc/invoices';
import type { InvoiceLine } from '../lib/types';
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
  throw new Error('Seed is emulator-only. Run npm run dev:emulators.');
initializeApp({ projectId: 'demo-shop-pos' });
const auth = getAuth(),
  db = getFirestore();
let owner;
try {
  owner = await auth.getUserByEmail('admin@motorco.test');
} catch {
  owner = await auth.createUser({
    email: 'admin@motorco.test',
    password: 'ShopDemo123!',
    displayName: 'Shop Owner',
  });
}
await auth.setCustomUserClaims(owner.uid, { admin: true });
if ((await db.doc('settings/shop').get()).exists) {
  console.log('Shop already seeded; existing data preserved.');
  process.exit(0);
}
const now = new Date(),
  stamp = Timestamp.fromDate(now);
const base = { createdAt: stamp, updatedAt: stamp };
const products = [
  ['Engine Oil 10W-40', 'Lubricants', 'OIL-1040', 2850, 3450, 24],
  ['Engine Oil 5W-30', 'Lubricants', 'OIL-0530', 3600, 4250, 18],
  ['Oil Filter · Toyota', 'Filters', 'FLT-TY01', 580, 850, 32],
  ['Air Filter · Corolla', 'Filters', 'FLT-CR02', 900, 1350, 4],
  ['Brake Pad Set · Honda', 'Brakes', 'BRK-HN01', 2400, 3200, 12],
  ['Spark Plug · NGK', 'Ignition', 'SPK-NGK01', 420, 650, 48],
  ['Coolant · 1 litre', 'Lubricants', 'CLT-1000', 550, 800, 20],
  ['Wiper Blade · 22 inch', 'Accessories', 'WPR-22', 380, 650, 3],
  ['Headlight Bulb · H4', 'Electrical', 'BLB-H4', 480, 750, 25],
  ['Drive Belt · Suzuki', 'Engine parts', 'BLT-SZ01', 650, 950, 8],
  ['Fuel Filter · Diesel', 'Filters', 'FLT-DSL', 700, 1050, 5],
  ['Brake Fluid DOT 4', 'Brakes', 'BRF-DOT4', 550, 780, 16],
  ['Transmission Oil ATF', 'Lubricants', 'OIL-ATF', 1400, 1850, 14],
  ['Battery Terminal Pair', 'Electrical', 'BAT-TM01', 180, 350, 30],
  ['Radiator Cap', 'Engine parts', 'RAD-CP01', 250, 450, 11],
  ['Clutch Cable · Suzuki', 'Engine parts', 'CLT-SZ01', 600, 950, 7],
  ['Side Mirror · Universal', 'Accessories', 'MIR-UN01', 1100, 1650, 9],
  ['Wheel Bearing · Front', 'Suspension', 'BRG-FR01', 1650, 2300, 6],
  ['Tie Rod End', 'Suspension', 'TIE-RD01', 1100, 1600, 4],
  ['Shock Absorber · Rear', 'Suspension', 'SHK-RR01', 3200, 4200, 8],
  ['Fuse Kit · 10 pcs', 'Electrical', 'FUS-K10', 120, 250, 40],
  ['Horn · Twin Tone', 'Electrical', 'HRN-TT01', 1100, 1550, 10],
  ['Gasket · Valve Cover', 'Engine parts', 'GSK-VC01', 450, 750, 18],
  ['Cabin Air Filter', 'Filters', 'FLT-CAB', 800, 1200, 15],
  ['Car Shampoo · 500 ml', 'Accessories', 'SHP-0500', 350, 600, 22],
  ['Microfibre Cloth', 'Accessories', 'CLT-MF01', 120, 250, 35],
  ['Grease · 500 g', 'Lubricants', 'GRS-0500', 450, 700, 12],
  ['Brake Shoe Set', 'Brakes', 'BRK-SH01', 1600, 2200, 9],
  ['Indicator Bulb · 12V', 'Electrical', 'BLB-IND', 65, 150, 50],
  ['Fuel Pump · EFI', 'Engine parts', 'PMP-EFI', 3800, 5200, 3],
] as const;
const names = [
  'Ali Ahmed',
  'Usman Motors',
  'Bilal Khan',
  'Hassan Auto Works',
  'Faisal Mahmood',
  'Saeed Brothers',
  'Imran Malik',
  'Ahmed Raza',
];
const records: { path: string; value: Record<string, unknown> }[] = [];
const add = (path: string, value: Record<string, unknown>) =>
  records.push({ path, value: { ...base, ...value } });
const balances = names.map((_, i) => (i === 0 ? 120000 : i === 3 ? 350000 : 0));
const stocks = products.map((p) => Number(p[5]));
for (let i = 0; i < names.length; i++)
  if (balances[i])
    add(`ledgerEntries/opening_customer-${i + 1}`, {
      customerId: `customer-${i + 1}`,
      date: stamp,
      type: 'opening',
      refInvoiceId: null,
      debit: balances[i],
      credit: 0,
      mode: null,
      note: 'Opening balance',
    });
// A deterministic trading month, ending today. All derived balances use the same math as live invoices.
for (let n = 0; n < 36; n++) {
  const day = Math.max(1, Number(dateKey(now).slice(-2)) - (n % 14));
  const date = fromZonedTime(
    `${monthKey(now)}-${String(day).padStart(2, '0')}T${String(9 + (n % 8)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`,
    'Asia/Karachi',
  );
  const ids = [n % products.length, (n + 5) % products.length];
  const lines: InvoiceLine[] = ids.map((p, j) => ({
    productId: `product-${p + 1}`,
    name: products[p][0],
    sku: products[p][2],
    qty: j === 0 ? 1 + (n % 3) : 1,
    unitPrice: products[p][4] * 100,
    costPrice: products[p][3] * 100,
    discountType: 'amount',
    discountValue: 0,
    lineTotal: 0,
  }));
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const credit = n % 5 === 0;
  const ci = n % names.length;
  const customerId = n % 3 === 0 || credit ? `customer-${ci + 1}` : null;
  const amountPaid = credit ? Math.floor(total / 3) : total;
  const mode = credit ? 'credit' : n % 3 === 0 ? 'raast' : 'cash';
  const computed = invoiceTotals(lines, amountPaid, mode, customerId);
  const id = `invoice-${n + 1}`;
  add(`invoices/${id}`, {
    invoiceNo: `INV-${String(n + 1).padStart(5, '0')}`,
    date: Timestamp.fromDate(date),
    customerId,
    customerName: customerId ? names[ci] : 'Walk-in customer',
    ...computed,
    paymentMode: mode,
    raastRef: mode === 'raast' ? `R-${100000 + n}` : '',
    note: '',
  });
  for (const l of lines) {
    const p = Number(l.productId.split('-')[1]) - 1;
    stocks[p] -= l.qty;
    add(`stockMovements/seed-sale-${n}-${p}`, {
      productId: l.productId,
      date: Timestamp.fromDate(date),
      qtyChange: -l.qty,
      reason: 'sale',
      refType: 'invoice',
      refId: id,
      note: 'Seed sale',
    });
  }
  if (customerId) {
    balances[ci] += computed.balanceDue;
    add(`ledgerEntries/invoice_${id}_debit`, {
      customerId,
      date: Timestamp.fromDate(date),
      type: 'invoice',
      refInvoiceId: id,
      debit: total,
      credit: 0,
      mode: null,
      note: `INV-${String(n + 1).padStart(5, '0')}`,
    });
    if (amountPaid)
      add(`ledgerEntries/invoice_${id}_payment`, {
        customerId,
        date: Timestamp.fromDate(date),
        type: 'payment',
        refInvoiceId: id,
        debit: 0,
        credit: appliedPayment(computed),
        mode: mode === 'raast' ? 'raast' : 'cash',
        note: 'Payment at checkout',
      });
  }
}
for (let i = 0; i < products.length; i++) {
  const p = products[i];
  const extra = stocks[i] < 0 ? 20 : 0;
  stocks[i] += extra;
  add(`products/product-${i + 1}`, {
    name: p[0],
    nameLower: p[0].toLowerCase(),
    category: p[1],
    sku: p[2],
    purchasePrice: p[3] * 100,
    basePurchasePrice: p[3] * 100,
    salePrice: p[4] * 100,
    stockQty: stocks[i],
    lowStockThreshold: 5,
    unit: 'pcs',
    isActive: true,
  });
  add(`stockMovements/opening_product-${i + 1}`, {
    productId: `product-${i + 1}`,
    date: stamp,
    qtyChange: p[5] + extra,
    reason: 'manual',
    refType: 'product',
    refId: `product-${i + 1}`,
    note: 'Opening inventory',
  });
}
for (let i = 0; i < names.length; i++)
  add(`customers/customer-${i + 1}`, {
    name: names[i],
    nameLower: names[i].toLowerCase(),
    phone: `0300 ${1234501 + i}`,
    address: ['Gulberg, Lahore', 'Montgomery Road, Lahore', 'Model Town, Lahore'][i % 3],
    notes: '',
    openingBalance: i === 0 ? 120000 : i === 3 ? 350000 : 0,
    balance: balances[i],
  });
for (const [i, category] of [...new Set(products.map((p) => p[1]))].entries())
  add(`categories/category-${i + 1}`, { name: category });
for (const [i, expense] of [
  ['rent', 'November shop rent', 28000],
  ['utilities', 'Electricity bill', 6400],
  ['transport', 'Supplier delivery', 1800],
  ['misc', 'Packaging supplies', 950],
].entries())
  add(`expenses/expense-${i + 1}`, {
    date: stamp,
    category: expense[0],
    description: expense[1],
    amount: Number(expense[2]) * 100,
    supplierName: '',
    paymentMode: 'cash',
  });
const { id: _id, ...shop } = DEFAULT_SHOP;
void _id;
add('settings/shop', { ...shop, ...base, nextInvoiceNo: 37, revision: 1 });
// One bounded seed transaction, with aggregate audit evidence.
await db.runTransaction(async (tx) => {
  const current = await tx.get(db.doc('settings/shop'));
  if (current.exists) return;
  for (const r of records) tx.set(db.doc(r.path), r.value);
  tx.set(db.collection('auditLogs').doc(), {
    ...base,
    at: stamp,
    actorId: owner.uid,
    actorEmail: 'admin@motorco.test',
    action: 'create',
    entityType: 'seed',
    entityId: 'shop',
    summary: `Seeded ${records.length} records: 30 products, 8 customers, 36 invoices and 4 expenses`,
    before: null,
    after: { records: records.map((r) => ({ path: r.path, ...r.value })) },
  });
});
console.log(`Local shop ready: ${records.length} records. admin@motorco.test / ShopDemo123!`);
