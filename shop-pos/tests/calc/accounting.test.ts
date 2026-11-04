import { describe, it, expect } from 'vitest';
import { invoiceTotals, lineTotals, appliedPayment } from '@/lib/calc/invoices';
import { stockDiff } from '@/lib/calc/stock';
import { balanceDelta } from '@/lib/calc/balances';
import { aggregateReport } from '@/lib/calc/reports';
import type { InvoiceLine, Invoice, Expense, Purchase, Customer } from '@/lib/types';
const line: InvoiceLine = {
  productId: 'p',
  name: 'Oil',
  sku: 'O',
  qty: 2,
  unitPrice: 10000,
  costPrice: 6000,
  discountType: 'percent',
  discountValue: 10,
  lineTotal: 0,
};
describe('accounting functions', () => {
  it('applies fixed line and percentage discounts with integer rounding', () => {
    expect(lineTotals(line)).toEqual({ subtotal: 20000, discount: 2000, total: 18000 });
    expect(lineTotals({ ...line, discountType: 'amount', discountValue: 3000 }).total).toBe(17000);
    expect(lineTotals({ ...line, qty: 1, unitPrice: 101, discountValue: 10 }).total).toBe(91);
  });
  it('rejects invalid discounts and quantities', () => {
    expect(() => lineTotals({ ...line, discountValue: 101 })).toThrow();
    expect(() => lineTotals({ ...line, qty: -1 })).toThrow();
    expect(() => lineTotals({ ...line, discountType: 'amount', discountValue: 99999 })).toThrow();
  });
  it('computes change without creating negative debt or overstating cash', () => {
    const invoice = invoiceTotals([line], 20000, 'cash', 'c');
    expect(invoice.change).toBe(2000);
    expect(invoice.balanceDue).toBe(0);
    expect(appliedPayment(invoice)).toBe(18000);
  });
  it('requires customers for credit and partial payments', () => {
    expect(() => invoiceTotals([line], 0, 'credit', null)).toThrow();
    expect(() => invoiceTotals([line], 500, 'cash', null)).toThrow();
    expect(invoiceTotals([line], 5000, 'credit', 'c').balanceDue).toBe(13000);
  });
  it('reverses removed lines and applies duplicate/new product quantities', () => {
    expect(
      stockDiff(
        [
          { productId: 'a', qty: 3 },
          { productId: 'b', qty: 1 },
        ],
        [
          { productId: 'a', qty: 1 },
          { productId: 'a', qty: 1 },
          { productId: 'c', qty: 4 },
        ],
      ),
    ).toEqual({ a: 1, b: 1, c: -4 });
  });
  it('computes edited and deleted ledger deltas', () => {
    expect(balanceDelta({ debit: 0, credit: 500 }, { debit: 0, credit: 800 })).toBe(-300);
    expect(balanceDelta({ debit: 0, credit: 500 }, null)).toBe(500);
  });
  it('does not double count inventory purchases as expenses', () => {
    const invoice = {
      ...invoiceTotals([line], 20000, 'cash', 'c'),
      paymentMode: 'cash',
    } as Invoice;
    const report = aggregateReport(
      [invoice],
      [{ amount: 1000 } as Expense],
      [{ total: 90000, paidAmount: 40000 } as Purchase],
      [{ balance: 5000 } as Customer, { balance: -1000 } as Customer],
      [],
    );
    expect(report.revenue).toBe(18000);
    expect(report.cogs).toBe(12000);
    expect(report.grossProfit).toBe(6000);
    expect(report.netProfit).toBe(5000);
    expect(report.purchases).toBe(90000);
    expect(report.cashByMode.cash).toBe(18000);
    expect(report.outstanding).toBe(5000);
  });
});

import { invoiceDrillValue, salesMix } from '@/lib/calc/summaries';
it('drill-down cash values exclude returned change and product values exclude unrelated lines', () => {
  const invoice = {
    ...invoiceTotals([line, { ...line, productId: 'other' }], 40000, 'cash', 'c'),
    paymentMode: 'cash',
  } as Invoice;
  expect(invoiceDrillValue(invoice, 'cash')).toBe(36000);
  expect(invoiceDrillValue(invoice, 'product', 'p')).toBe(18000);
  expect(invoiceDrillValue(invoice, 'grossProfit')).toBe(12000);
  expect(salesMix([invoice])[0].value).toBe(36000);
});
