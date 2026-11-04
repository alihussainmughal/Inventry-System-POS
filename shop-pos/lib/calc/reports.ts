import type { Invoice, Expense, Purchase, Customer, LedgerEntry } from '@/lib/types';
import { appliedPayment } from './invoices';
import { dateKey } from '@/lib/dates';
export function aggregateReport(
  invoices: Invoice[],
  expenses: Expense[],
  purchases: Purchase[],
  customers: Customer[],
  ledger: LedgerEntry[],
) {
  const revenue = invoices.reduce((n, i) => n + i.total, 0);
  const cogs = invoices.reduce(
    (n, i) => n + i.lines.reduce((s, l) => s + Math.round(l.qty * l.costPrice), 0),
    0,
  );
  const operatingExpenses = expenses.reduce((n, e) => n + e.amount, 0);
  const payments = ledger.filter((l) => l.type === 'payment' && !l.refInvoiceId);
  const cashByMode = { cash: 0, raast: 0 };
  for (const i of invoices)
    cashByMode[i.paymentMode === 'raast' ? 'raast' : 'cash'] += appliedPayment(i);
  for (const p of payments) if (p.mode) cashByMode[p.mode] += p.credit;
  return {
    revenue,
    cogs,
    grossProfit: revenue - cogs,
    operatingExpenses,
    netProfit: revenue - cogs - operatingExpenses,
    purchases: purchases.reduce((n, p) => n + p.total, 0),
    supplierOutstanding: purchases.reduce((n, p) => n + p.total - p.paidAmount, 0),
    outstanding: customers.reduce((n, c) => n + Math.max(c.balance, 0), 0),
    creditGiven: invoices.reduce((n, i) => n + i.balanceDue, 0),
    paymentsReceived: payments.reduce((n, p) => n + p.credit, 0),
    cashByMode,
  };
}
export function dailyReport(invoices: Invoice[], expenses: Expense[], days: string[]) {
  return days.map((day) => {
    const sales = invoices.filter((i) => dateKey(i.date) === day);
    const revenue = sales.reduce((n, i) => n + i.total, 0);
    const cost = sales.reduce(
      (n, i) => n + i.lines.reduce((s, l) => s + Math.round(l.qty * l.costPrice), 0),
      0,
    );
    const expense = expenses
      .filter((e) => dateKey(e.date) === day)
      .reduce((n, e) => n + e.amount, 0);
    return {
      day,
      revenue,
      expenses: expense,
      profit: revenue - cost - expense,
      orders: sales.length,
    };
  });
}
export function topProducts(invoices: Invoice[]) {
  const map = new Map<string, { id: string; name: string; qty: number; revenue: number }>();
  for (const invoice of invoices)
    for (const line of invoice.lines) {
      const v = map.get(line.productId) || {
        id: line.productId,
        name: line.name,
        qty: 0,
        revenue: 0,
      };
      v.qty += line.qty;
      v.revenue += line.lineTotal;
      map.set(line.productId, v);
    }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}
