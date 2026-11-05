'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Printer, Download, Phone, MapPin, Pencil } from 'lucide-react';
import Papa from 'papaparse';
import {
  PageHeading,
  Button,
  Input,
  EditButton,
  Skeleton,
  Empty,
  Badge,
  Select,
} from '@/components/ui';
import { useRecord, useRecords } from '@/lib/hooks/use-records';
import { openEditor } from '@/lib/editor-registry';
import { formatPKR, rupees } from '@/lib/money';
import { dateKey, displayDate } from '@/lib/dates';
import { statement, customerBills } from '@/lib/calc/balances';
import { InvoicesTable } from '@/components/pos/invoices-page';
import { Edited, LoadError } from '@/components/shared/record-utils';
import { download } from '@/lib/utils';
export function CustomerDetail({ id }: { id: string }) {
  const { record: customer, loading, error } = useRecord('customers', id);
  const ledger = useRecords('ledgerEntries', { customerId: id, direction: 'asc' });
  const invoices = useRecords('invoices', { customerId: id });
  const [tab, setTab] = useState('bills');
  const [billStatus, setBillStatus] = useState('unpaid');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(dateKey());
  const allocation = customerBills(invoices.records, ledger.records);
  const balances = Object.fromEntries(allocation.bills.map((b) => [b.invoice.id, b.remaining]));
  const billRecords = allocation.bills
    .filter(
      (b) =>
        (billStatus === 'all' || (billStatus === 'unpaid' ? b.remaining > 0 : b.remaining === 0)) &&
        (!from || dateKey(b.invoice.date) >= from) &&
        (!to || dateKey(b.invoice.date) <= to),
    )
    .map((b) => b.invoice)
    .reverse();
  const all = statement(ledger.records);
  const entries = all.filter(
    (e) => (!from || dateKey(e.date) >= from) && (!to || dateKey(e.date) <= to),
  );
  const broughtForward =
    all.filter((e) => from && dateKey(e.date) < from).at(-1)?.runningBalance || 0;
  if (loading) return <Skeleton />;
  if (!customer)
    return (
      <Empty
        title={t.copy.customer_not_found}
        text={error || 'This customer may have been deleted.'}
      />
    );
  return (
    <>
      <Link className="back-link no-print" href="/customers">
        <ArrowLeft size={13} />
        {t.copy.all_customers}
      </Link>
      <PageHeading
        eyebrow={t.copy.customer_account}
        title={customer.name}
        description={customer.notes || 'Purchase history, payments and a complete ledger.'}
        action={
          <>
            <Button variant="secondary" onClick={() => openEditor('customer', id)}>
              <Pencil size={14} />
              {t.copy.edit_customer}
            </Button>
            <Button onClick={() => openEditor('ledger', undefined, id)}>
              <Plus size={15} />
              {t.copy.receive_payment}
            </Button>
          </>
        }
      />
      <div className="customer-summary">
        <div>
          <span className="customer-avatar large">{customer.name.slice(0, 1)}</span>
          <div>
            <h3>
              {customer.name} <Edited record={customer} />
            </h3>
            <p>
              <Phone size={11} /> {customer.phone || 'No phone'} <MapPin size={11} />{' '}
              {customer.address || 'No address'}
            </p>
          </div>
        </div>
        <div className="customer-balance">
          <small>{t.copy.current_balance}</small>
          <h2 className={customer.balance > 0 ? 'text-red' : 'text-green'}>
            {formatPKR(customer.balance)}
          </h2>
          <small>
            {customer.balance > 0
              ? 'Customer owes the shop'
              : customer.balance < 0
                ? 'Credit with the shop'
                : 'All settled'}
          </small>
        </div>
      </div>
      <LoadError error={ledger.error || invoices.error} />
      <div className="panel">
        <div className="tabs no-print">
          <button className={tab === 'bills' ? 'active' : ''} onClick={() => setTab('bills')}>
            Bills & balances{' '}
            <span className="count-pill">
              {allocation.bills.filter((b) => b.remaining > 0).length} unpaid
            </span>
          </button>
          <button className={tab === 'ledger' ? 'active' : ''} onClick={() => setTab('ledger')}>
            {t.copy.ledger_statement}
          </button>
          <button
            className={tab === 'purchases' ? 'active' : ''}
            onClick={() => setTab('purchases')}
          >
            {t.copy.purchase_history}
            <span className="count-pill">{invoices.records.length}</span>
          </button>
        </div>
        {tab === 'bills' ? (
          <>
            <div className="toolbar no-print">
              <Select
                aria-label="Bill status"
                value={billStatus}
                onChange={(e) => setBillStatus(e.target.value)}
              >
                <option value="unpaid">Unpaid bills</option>
                <option value="paid">Settled bills</option>
                <option value="all">All bills</option>
              </Select>
              <label className="date-label">
                From
                <Input
                  type="date"
                  aria-label="Bills from date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="date-label">
                To
                <Input
                  type="date"
                  aria-label="Bills to date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              <Button
                variant="ghost"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
              >
                All dates
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setFrom(dateKey());
                  setTo(dateKey());
                }}
              >
                Today
              </Button>
            </div>
            <p className="bill-allocation-note">
              Live remaining balances include later payments, discounts and returns. Unallocated
              payments settle opening/adjustment debt first, then the oldest bills.
              Opening/adjustment balance: <strong>{formatPKR(allocation.otherBalance)}</strong>
              {allocation.creditBalance > 0 && (
                <>
                  {' '}
                  · Customer credit: <strong>{formatPKR(allocation.creditBalance)}</strong>
                </>
              )}
              .
            </p>
            {invoices.loading || ledger.loading ? (
              <Skeleton />
            ) : billRecords.length ? (
              <InvoicesTable records={billRecords} balances={balances} />
            ) : (
              <Empty
                title="No bills match these filters"
                text="Choose All dates or All bills to see more records."
              />
            )}
          </>
        ) : tab === 'ledger' ? (
          <>
            <div className="toolbar no-print">
              <label className="date-label">
                {t.copy.from}
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="date-label">
                {t.copy.to}
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <Button
                variant="ghost"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
              >
                {t.copy.all_dates}
              </Button>
              <div className="spacer" />
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer size={14} />
                {t.copy.print_pdf}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  download(
                    `${customer.name}-statement.csv`,
                    Papa.unparse(
                      entries.map((e) => ({
                        date: dateKey(e.date),
                        description: e.note,
                        type: e.type,
                        debit: rupees(e.debit),
                        credit: rupees(e.credit),
                        runningBalance: rupees(e.runningBalance),
                      })),
                    ),
                    'text/csv',
                  )
                }
              >
                <Download size={14} />
                {t.copy.csv}
              </Button>
            </div>
            <div className="statement-opening">
              <span>
                {t.copy.balance_brought_forward}
                {from && `· before ${from}`}
              </span>
              <strong>{formatPKR(broughtForward)}</strong>
            </div>
            {ledger.loading ? (
              <Skeleton />
            ) : entries.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t.copy.date}</th>
                      <th>{t.copy.description}</th>
                      <th>{t.copy.debit}</th>
                      <th>{t.copy.credit}</th>
                      <th>{t.copy.running_balance}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.id}>
                        <td>{displayDate(e.date)}</td>
                        <td>
                          <button
                            className="record-link"
                            onClick={() => openEditor('ledger', e.id)}
                          >
                            <strong>{e.note || e.type}</strong>
                          </button>
                          <span className="subtext">
                            <Badge tone={e.type === 'payment' ? 'green' : 'neutral'}>
                              {e.type}
                            </Badge>{' '}
                            {e.mode || ''}{' '}
                            {!!e.discountAmount && (
                              <span> · Discount {formatPKR(e.discountAmount)}</span>
                            )}{' '}
                            <Edited record={e} />
                          </span>
                        </td>
                        <td className="money">{e.debit ? formatPKR(e.debit) : '—'}</td>
                        <td className="money text-green">{e.credit ? formatPKR(e.credit) : '—'}</td>
                        <td className="money">
                          <strong className={e.runningBalance > 0 ? 'text-red' : ''}>
                            {formatPKR(e.runningBalance)}
                          </strong>
                        </td>
                        <td>
                          <EditButton
                            label={`Edit ledger entry ${e.note || e.type}`}
                            onClick={() => openEditor('ledger', e.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                title={t.copy.no_entries_in_this_period}
                text="Change the date range or record a payment."
              />
            )}
            <div className="table-footer">
              <span>
                {entries.length}
                {t.copy.ledger_entries_all_amounts_in_pkr}
              </span>
              <Button variant="ghost" onClick={() => openEditor('ledger', undefined, id)}>
                {t.copy.payment_or_adjustment}
              </Button>
            </div>
          </>
        ) : invoices.loading ? (
          <Skeleton />
        ) : invoices.records.length ? (
          <InvoicesTable records={invoices.records} balances={balances} />
        ) : (
          <Empty
            title={t.copy.no_purchases_yet}
            text="Attach this customer to an invoice to start their purchase history."
          />
        )}
      </div>
    </>
  );
}
