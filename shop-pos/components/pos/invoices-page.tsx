'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, FileText, RotateCcw } from 'lucide-react';
import {
  PageHeading,
  Button,
  SearchInput,
  Select,
  Badge,
  EditButton,
  Empty,
  Skeleton,
  Modal,
} from '@/components/ui';
import { useInvoices, useDebounced } from '@/lib/hooks/use-records';
import { displayDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { openEditor } from '@/lib/editor-registry';
import { Edited, LoadError } from '@/components/shared/record-utils';
import { DateFilter, initialDateFilter, dateFilterRange } from '@/components/shared/date-filter';
import { invoiceBalanceEffect, calculateReturns } from '@/lib/calc/returns';
import { Receipt } from './receipt';
import type { Invoice } from '@/lib/types';
export function InvoicesTable({
  records,
  balances,
}: {
  records: Invoice[];
  balances?: Record<string, number>;
}) {
  const [receipt, setReceipt] = useState<string | null>(null);
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t.copy.invoice}</th>
              <th>{t.copy.customer}</th>
              <th>{t.copy.date}</th>
              <th>{t.copy.payment}</th>
              <th>{t.copy.total}</th>
              <th>{balances ? 'Remaining balance' : 'Invoice balance'}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {records.map((i) => {
              const due = balances?.[i.id] ?? Math.max(invoiceBalanceEffect(i), 0);
              return (
                <tr key={i.id}>
                  <td>
                    <button className="record-link" onClick={() => openEditor('invoice', i.id)}>
                      <strong>{i.invoiceNo}</strong>
                    </button>
                    <details className="invoice-row-details">
                      <summary>
                        {i.lines.length}
                        {t.copy.items}
                        <Edited record={i} />
                      </summary>
                      {i.lines.map((l, n) => (
                        <div key={n}>
                          {l.qty}
                          {t.copy.symbol_2}
                          {l.name}
                          {t.copy.symbol}
                          {formatPKR(l.lineTotal)}
                        </div>
                      ))}
                      {(i.returns || []).length > 0 && (
                        <div>
                          Returned:{' '}
                          {formatPKR(calculateReturns(i).reduce((n, r) => n + r.total, 0))}
                        </div>
                      )}
                    </details>
                  </td>
                  <td>
                    {i.customerId ? (
                      <Link className="record-link" href={`/customers/${i.customerId}`}>
                        {i.customerName}
                      </Link>
                    ) : (
                      <span className="muted">{t.copy.walk_in_customer}</span>
                    )}
                  </td>
                  <td>{displayDate(i.date, 'dd MMM yyyy')}</td>
                  <td>
                    <Badge
                      tone={
                        i.paymentMode === 'credit'
                          ? 'amber'
                          : i.paymentMode === 'raast'
                            ? 'blue'
                            : 'green'
                      }
                    >
                      {i.paymentMode === 'credit'
                        ? 'Udhar'
                        : i.paymentMode === 'raast'
                          ? 'Raast'
                          : 'Cash'}
                    </Badge>
                  </td>
                  <td className="money">
                    <strong>{formatPKR(i.total)}</strong>
                    <span className="subtext">
                      {t.copy.paid_2}
                      {formatPKR(Math.min(i.total, i.amountPaid))}
                    </span>
                  </td>
                  <td className={due > 0 ? 'text-red money' : 'muted'}>
                    {due > 0 ? formatPKR(due) : 'Settled'}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-btn"
                        aria-label={`Return items on ${i.invoiceNo}`}
                        onClick={() => openEditor('invoice', i.id)}
                      >
                        <RotateCcw size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        aria-label={`View receipt ${i.invoiceNo}`}
                        onClick={() => setReceipt(i.id)}
                      >
                        <FileText size={14} />
                      </button>
                      <EditButton
                        label={`Edit ${i.invoiceNo}`}
                        onClick={() => openEditor('invoice', i.id)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Modal
        open={Boolean(receipt)}
        onOpenChange={(open) => !open && setReceipt(null)}
        title={t.copy.invoice_receipt}
      >
        {receipt && <Receipt id={receipt} />}
      </Modal>
    </>
  );
}
export function InvoicesPage() {
  const [dateFilter, setDateFilter] = useState(initialDateFilter);
  const [count, setCount] = useState(100);
  const { records, loading, error } = useInvoices({
    ...dateFilterRange(dateFilter),
    limit: count,
  });
  const [search, setSearch] = useState('');
  const term = useDebounced(search).toLowerCase();
  const [mode, setMode] = useState('all');
  const filtered = records.filter(
    (i) =>
      `${i.invoiceNo} ${i.customerName}`.toLowerCase().includes(term) &&
      (mode === 'all' ||
        (mode === 'unpaid'
          ? invoiceBalanceEffect(i) > 0
          : mode === 'returns'
            ? Boolean(i.returns?.length)
            : i.paymentMode === mode)),
  );
  return (
    <>
      <PageHeading
        eyebrow={t.copy.sales_history}
        title={t.copy.invoices}
        description={t.copy.every_sale_every_detail_always_editable}
        action={
          <Link className="btn btn-primary" href="/pos">
            <Plus size={16} />
            {t.copy.new_sale}
          </Link>
        }
      />
      <div className="mini-stats">
        <div>
          <span className="stat-icon blue">
            <FileText size={19} />
          </span>
          <div>
            <small>{t.copy.invoices_in_view}</small>
            <strong>
              {filtered.length}
              <span>{t.copy.current_filters}</span>
            </strong>
          </div>
        </div>
        <div>
          <div>
            <small>Invoice sales</small>
            <strong>
              {formatPKR(filtered.reduce((n, i) => n + i.total, 0))}
              <span>Before returns and payment discounts</span>
            </strong>
          </div>
        </div>
        <div>
          <div>
            <small>{t.copy.unpaid_on_invoices}</small>
            <strong className="text-red">
              {formatPKR(filtered.reduce((n, i) => n + Math.max(invoiceBalanceEffect(i), 0), 0))}
              <span>{t.copy.later_ledger_payments_appear_on_customer_balances}</span>
            </strong>
          </div>
        </div>
      </div>
      <LoadError error={error} />
      <div className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t.copy.search_invoice_or_customer}
          />
          <DateFilter
            value={dateFilter}
            onChange={(v) => {
              setDateFilter(v);
              setCount(100);
            }}
          />
          <Select
            aria-label={t.copy.filter_payments}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="all">{t.copy.all_payments}</option>
            <option value="cash">{t.copy.cash}</option>
            <option value="raast">{t.copy.raast}</option>
            <option value="credit">{t.copy.credit_udhar}</option>
            <option value="returns">With returned items</option>
            <option value="unpaid">{t.copy.unpaid_balance}</option>
          </Select>
        </div>
        {loading ? (
          <Skeleton />
        ) : filtered.length ? (
          <InvoicesTable records={filtered} />
        ) : (
          <Empty title={t.copy.no_invoices_found} text="Your sales appear here after checkout." />
        )}
        <div className="table-footer">
          <span>
            {filtered.length}
            {t.copy.invoices_shown}
          </span>
          {records.length >= count && (
            <Button variant="secondary" onClick={() => setCount((v) => v + 100)}>
              {t.copy.load_older_invoices}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
