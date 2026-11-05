import type { Invoice, Expense, Purchase, Customer, LedgerEntry } from '@/lib/types';
import { paymentCash } from './balances';
import type { ReportReturn } from './returns';
import { appliedPayment } from './invoices';
import { dateKey } from '@/lib/dates';
export function aggregateReport(
  invoices: Invoice[],
  expenses: Expense[],
  purchases: Purchase[],
  customers: Customer[],
  ledger: LedgerEntry[],
  returns: ReportReturn[] = [],
) {
  const grossSales = invoices.reduce((n, i) => n + i.total, 0);
  const returnsTotal = returns.reduce((n, r) => n + r.total, 0);
  const paymentDiscounts = ledger.reduce(
    (n, l) => n + (l.type === 'payment' && !l.refInvoiceId ? l.discountAmount || 0 : 0),
    0,
  );
  const revenue = grossSales - returnsTotal - paymentDiscounts;
  const cogs = invoices.reduce(
    (n, i) => n + i.lines.reduce((s, l) => s + Math.round(l.qty * l.costPrice), 0),
    0,
  );
  const returnedCost = returns.reduce((n, r) => n + r.cost, 0);
  const operatingExpenses = expenses.reduce((n, e) => n + e.amount, 0);
  const payments = ledger.filter((l) => l.type === 'payment' && !l.refInvoiceId);
  const cashByMode = { cash: 0, raast: 0 };
  for (const i of invoices)
    cashByMode[i.paymentMode === 'raast' ? 'raast' : 'cash'] += appliedPayment(i);
  for (const p of payments) if (p.mode) cashByMode[p.mode] += paymentCash(p);
  for (const r of returns) cashByMode[r.mode] -= r.refundAmount;
  return {
    revenue,
    grossSales,
    returnsTotal,
    paymentDiscounts,
    refunds: returns.reduce((n, r) => n + r.refundAmount, 0),
    cogs: cogs - returnedCost,
    grossProfit: revenue - cogs + returnedCost,
    operatingExpenses,
    netProfit: revenue - cogs + returnedCost - operatingExpenses,
    purchases: purchases.reduce((n, p) => n + p.total, 0),
    supplierOutstanding: purchases.reduce((n, p) => n + p.total - p.paidAmount, 0),
    outstanding: customers.reduce((n, c) => n + Math.max(c.balance, 0), 0),
    creditGiven: invoices.reduce((n, i) => n + i.balanceDue, 0),
    paymentsReceived: payments.reduce((n, p) => n + paymentCash(p), 0),
    cashByMode,
  };
}
export function dailyReport(
  invoices: Invoice[],
  expenses: Expense[],
  days: string[],
  ledger: LedgerEntry[] = [],
  returns: ReportReturn[] = [],
) {
  return days.map((day) => {
    const sales = invoices.filter((i) => dateKey(i.date) === day);
    const metrics = aggregateReport(
      sales,
      expenses.filter((e) => dateKey(e.date) === day),
      [],
      [],
      ledger.filter((l) => dateKey(l.date) === day),
      returns.filter((r) => dateKey(r.date) === day),
    );
    return {
      day,
      revenue: metrics.revenue,
      expenses: metrics.operatingExpenses,
      profit: metrics.netProfit,
      orders: sales.length,
    };
  });
}
export function topProducts(invoices: Invoice[], returns: ReportReturn[] = []) {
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
  for (const r of returns)
    for (const l of r.lines) {
      const p = map.get(l.productId) || { id: l.productId, name: l.name, qty: 0, revenue: 0 };
      p.qty -= l.qty;
      p.revenue -= l.total;
      map.set(l.productId, p);
    }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}
