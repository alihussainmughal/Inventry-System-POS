'use client';
import { calculateReturns, invoiceBalanceEffect } from '@/lib/calc/returns';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Printer, Plus, Pencil, Check } from 'lucide-react';
import { useRecord, useShop } from '@/lib/hooks/use-records';
import { Button, Select, Skeleton } from '@/components/ui';
import { formatPKR } from '@/lib/money';
import { displayDate } from '@/lib/dates';
import { openEditor } from '@/lib/editor-registry';
export function Receipt({ id, onNew }: { id: string; onNew?: () => void }) {
  const { record, loading } = useRecord('invoices', id);
  const shop = useShop();
  const [size, setSize] = useState('80');
  if (loading) return <Skeleton />;
  if (!record) return <p>{t.copy.invoice_has_been_deleted}</p>;
  return (
    <div className="receipt-screen">
      <div className="receipt-success no-print">
        <span>
          <Check size={22} />
        </span>
        <h2>{t.copy.sale_complete}</h2>
        <p>{t.copy.stock_ledger_and_reports_are_up_to_date}</p>
      </div>
      <div className="receipt-actions no-print">
        <Select
          aria-label={t.copy.receipt_paper_size}
          value={size}
          onChange={(e) => setSize(e.target.value)}
        >
          <option value="80">{t.copy.text_80mm_receipt}</option>
          <option value="58">{t.copy.text_58mm_receipt}</option>
          <option value="a4">{t.copy.a4_invoice}</option>
        </Select>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer size={15} />
          {t.copy.print}
        </Button>
        <Button variant="secondary" onClick={() => openEditor('invoice', id)}>
          <Pencil size={14} />
          Edit invoice / return items
        </Button>
        {onNew && (
          <Button type="button" onClick={onNew}>
            <Plus size={15} />
            {t.copy.new_sale}
          </Button>
        )}
      </div>
      <div className={`receipt receipt-${size}`} id="print-receipt">
        <header>
          <h2>{shop.shopName}</h2>
          <p>{shop.address}</p>
          <p>{shop.phone}</p>
        </header>
        <div className="receipt-meta">
          <strong>{record.invoiceNo}</strong>
          <span>{displayDate(record.date, 'dd MMM yyyy, HH:mm')}</span>
        </div>
        <p>{record.customerName}</p>
        {(record.carNumber || record.mileage != null) && (
          <div className="receipt-vehicle">
            {record.carNumber && (
              <p>
                Car number: <strong>{record.carNumber}</strong>
              </p>
            )}
            {record.mileage != null && (
              <p>
                Mileage: <strong>{record.mileage.toLocaleString('en-PK')} km</strong>
              </p>
            )}
          </div>
        )}
        <table>
          <thead>
            <tr>
              <th>{t.copy.item}</th>
              <th>{t.copy.qty}</th>
              <th>{t.copy.amount}</th>
            </tr>
          </thead>
          <tbody>
            {record.lines.map((l, i) => (
              <tr key={i}>
                <td>
                  {l.name}
                  <small>
                    {formatPKR(l.unitPrice)}
                    {t.copy.each}
                  </small>
                </td>
                <td>{l.qty}</td>
                <td>{formatPKR(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="invoice-totals">
          <div>
            <span>{t.copy.subtotal}</span>
            <span>{formatPKR(record.subtotal)}</span>
          </div>
          <div>
            <span>{t.copy.discount}</span>
            <span>
              {t.copy.symbol_3}
              {formatPKR(record.discountTotal)}
            </span>
          </div>
          <div className="grand-total">
            <strong>{t.copy.total}</strong>
            <strong>{formatPKR(record.total)}</strong>
          </div>
          <div>
            <span>
              {t.copy.paid_tendered}
              {record.paymentMode}
            </span>
            <span>{formatPKR(record.amountPaid)}</span>
          </div>
          <div>
            <span>{t.copy.change}</span>
            <span>{formatPKR(record.change)}</span>
          </div>
          <div>
            <span>{t.copy.balance_due}</span>
            <strong>{formatPKR(invoiceBalanceEffect(record))}</strong>
          </div>
        </div>
        {calculateReturns(record).map((r) => (
          <section className="receipt-return" key={r.id}>
            <h3>Return · {displayDate(r.date)}</h3>
            {r.lines.map((l, n) => (
              <p key={n}>
                {l.qty} × {l.name} · {formatPKR(l.total)}
              </p>
            ))}
            <p>
              Refund: {formatPKR(r.refundAmount)} ({r.mode})
            </p>
            <p>Balance reduction: {formatPKR(r.balanceReduction)}</p>
          </section>
        ))}
        {record.raastRef && (
          <p>
            {t.copy.reference}
            {record.raastRef}
          </p>
        )}
        {record.note && <p>{record.note}</p>}
        <footer>{shop.receiptFooter}</footer>
      </div>
    </div>
  );
}
