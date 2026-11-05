import { describe, it, expect } from 'vitest';
import { invoiceAmounts, invoiceTotals } from '@/lib/calc/invoices';
import {
  calculateReturns,
  invoiceLedger,
  invoiceBalanceEffect,
  reportReturns,
} from '@/lib/calc/returns';
import { customerBills } from '@/lib/calc/balances';
import { aggregateReport, dailyReport } from '@/lib/calc/reports';
import type { Invoice, InvoiceLine, LedgerEntry } from '@/lib/types';
const date = new Date('2026-11-01T07:00:00Z');
const line: InvoiceLine = {
  productId: 'p',
  name: 'Part',
  sku: 'P',
  qty: 3,
  unitPrice: 10001,
  costPrice: 4000,
  discountType: 'amount',
  discountValue: 3,
  lineTotal: 0,
};
function sale(id = 'i'): Invoice {
  return {
    id,
    createdAt: date,
    updatedAt: date,
    date,
    invoiceNo: id,
    customerId: 'c',
    customerName: 'Ali',
    paymentMode: 'credit',
    raastRef: '',
    note: '',
    ...invoiceTotals([line], 0, 'credit', 'c'),
  };
}
describe('discounts, returns and settlements', () => {
  it('applies line then bill discount, distributing every paisa exactly', () => {
    const a = invoiceAmounts([line, { ...line, productId: 'q', qty: 1 }], {
      billDiscountType: 'percent',
      billDiscountValue: 10,
    });
    expect(a.total).toBe(35998);
    expect(a.lines.reduce((n, l) => n + l.lineTotal, 0)).toBe(a.total);
    expect(() => invoiceAmounts([line], { billDiscountValue: 30001 })).toThrow();
  });
  it('multiple partial returns sum exactly to discounted sale value and COGS', () => {
    const i = {
      ...sale(),
      billDiscountType: 'amount' as const,
      billDiscountValue: 1,
      returns: [1, 2, 3].map((n) => ({
        id: String(n),
        date,
        lines: [{ productId: 'p', qty: 1 }],
        refundAmount: 0,
        mode: 'cash' as const,
        note: '',
      })),
    };
    const returns = calculateReturns(i);
    expect(returns.reduce((n, r) => n + r.total, 0)).toBe(29999);
    expect(returns.reduce((n, r) => n + r.cost, 0)).toBe(12000);
    expect(() => calculateReturns({ ...i, returns: [...i.returns, i.returns[0]] })).toThrow();
    expect(() =>
      calculateReturns({
        ...i,
        returns: [{ ...i.returns[0], lines: [{ productId: 'p', qty: 4 }] }],
      }),
    ).toThrow();
  });
  it('recognizes a past sale return on the return date, with a separate cash refund', () => {
    const i = sale();
    i.returns = [
      {
        id: 'r',
        date: new Date('2026-11-05T07:00:00Z'),
        lines: [{ productId: 'p', qty: 1 }],
        refundAmount: 2000,
        mode: 'cash',
        note: '',
      },
    ];
    const returns = reportReturns([i]);
    const m = aggregateReport([], [], [], [], [], returns);
    expect(m.revenue).toBe(-10000);
    expect(m.cogs).toBe(-4000);
    expect(m.netProfit).toBe(-6000);
    expect(m.cashByMode.cash).toBe(-2000);
    expect(invoiceBalanceEffect(i)).toBe(22000);
    expect(invoiceLedger(i).reduce((n, l) => n + l.debit - l.credit, 0)).toBe(22000);
    expect(
      dailyReport([i], [], ['2026-11-01', '2026-11-05'], [], returns).map((d) => d.revenue),
    ).toEqual([30000, -10000]);
  });
  it('deducts settlement discounts from profit while only counting received money as cash', () => {
    const p: LedgerEntry = {
      id: 'p',
      date,
      createdAt: date,
      updatedAt: date,
      customerId: 'c',
      type: 'payment',
      refInvoiceId: null,
      debit: 0,
      credit: 10000,
      discountAmount: 1000,
      mode: 'cash',
      note: '',
    };
    const m = aggregateReport([], [], [], [], [p]);
    expect(m.paymentsReceived).toBe(9000);
    expect(m.revenue).toBe(-1000);
    expect(m.cashByMode.cash).toBe(9000);
    expect(m.netProfit).toBe(-1000);
    const i = sale('a'),
      j = { ...sale('b'), date: new Date('2026-11-02T07:00:00Z') };
    const paid = { ...p, credit: 35000, discountAmount: 5000 };
    expect(
      customerBills([j, i], [...invoiceLedger(i), ...invoiceLedger(j), paid]).bills.map(
        (b) => b.remaining,
      ),
    ).toEqual([0, 25000]);
  });
  it('preserves an unpaid bill after partially settling opening debt and handles customer credit', () => {
    const i = sale();
    const opening: LedgerEntry = {
      id: 'o',
      date,
      createdAt: date,
      updatedAt: date,
      customerId: 'c',
      type: 'opening',
      refInvoiceId: null,
      debit: 5000,
      credit: 0,
      mode: null,
      note: '',
    };
    const p = { ...opening, id: 'pay', type: 'payment' as const, debit: 0, credit: 3000 };
    const b = customerBills([i], [...invoiceLedger(i), opening, p]);
    expect(b.otherBalance).toBe(2000);
    expect(b.bills[0].remaining).toBe(30000);
    expect(customerBills([i], [...invoiceLedger(i), { ...p, credit: 40000 }]).creditBalance).toBe(
      10000,
    );
  });
});
