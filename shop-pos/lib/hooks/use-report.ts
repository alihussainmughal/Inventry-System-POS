'use client';
import { useRecords, useCustomers, useProducts } from './use-records';
import { reportReturns } from '@/lib/calc/returns';
import { periodRange } from '@/lib/dates';
import { aggregateReport, dailyReport, topProducts } from '@/lib/calc/reports';
export function monthDays(month: string) {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}
export function useReport(period: string, kind: 'day' | 'month' = 'month') {
  const range = periodRange(period, kind);
  const returnedInvoices = useRecords('invoices', { returnPeriod: period });
  const returns = reportReturns(returnedInvoices.records, range.start, range.end);
  const invoices = useRecords('invoices', range),
    expenses = useRecords('expenses', range),
    purchases = useRecords('purchases', range),
    ledger = useRecords('ledgerEntries', range),
    customers = useCustomers(),
    products = useProducts();
  const metrics = aggregateReport(
    invoices.records,
    expenses.records,
    purchases.records,
    customers.records,
    ledger.records,
    returns,
  );
  return {
    metrics,
    returns,
    invoices: invoices.records,
    expenses: expenses.records,
    purchases: purchases.records,
    ledger: ledger.records,
    customers: customers.records,
    products: products.records,
    loading:
      returnedInvoices.loading ||
      invoices.loading ||
      expenses.loading ||
      purchases.loading ||
      ledger.loading ||
      customers.loading ||
      products.loading,
    error:
      returnedInvoices.error ||
      invoices.error ||
      expenses.error ||
      purchases.error ||
      ledger.error ||
      customers.error ||
      products.error,
    daily: dailyReport(
      invoices.records,
      expenses.records,
      kind === 'month' ? monthDays(period) : [period],
      ledger.records,
      returns,
    ),
    top: topProducts(invoices.records, returns),
  };
}
export type ReportData = ReturnType<typeof useReport>;
