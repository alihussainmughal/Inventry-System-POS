import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
initializeApp({ projectId: 'demo-shop-pos' });
const db = getFirestore();
const invoices = (await db.collection('invoices').get()).docs
  .filter((d) => /^invoice-\d+$/.test(d.id))
  .map((d) => d.data() as { total: number; lines: { qty: number; costPrice: number }[] });
const expenses = (await db.collection('expenses').get()).docs
  .filter((d) => /^expense-[1-4]$/.test(d.id))
  .map((d) => d.data() as { amount: number });
const revenue = invoices.reduce((n, i) => n + i.total, 0),
  cogs = invoices.reduce(
    (n, i) => n + i.lines.reduce((s, l) => s + Math.round(l.qty * l.costPrice), 0),
    0,
  ),
  operatingExpenses = expenses.reduce((n, e) => n + e.amount, 0);
const actual = {
  invoiceCount: invoices.length,
  revenue,
  cogs,
  operatingExpenses,
  netProfit: revenue - cogs - operatingExpenses,
};
const expected = {
  invoiceCount: 36,
  revenue: 16167000,
  cogs: 11711500,
  operatingExpenses: 3715000,
  netProfit: 740500,
};
if (JSON.stringify(actual) !== JSON.stringify(expected))
  throw new Error(
    `Seed differs from the independent hand calculation: ${JSON.stringify(actual)}. This check expects unmodified seed records.`,
  );
console.log(
  'Seed hand calculation verified: Rs. 161,670 revenue − Rs. 117,115 COGS − Rs. 37,150 operating expenses = Rs. 7,405 net profit.',
);
