'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, Users, ArrowUpRight, Wallet } from 'lucide-react';
import {
  PageHeading,
  Button,
  SearchInput,
  Badge,
  EditButton,
  Empty,
  Skeleton,
} from '@/components/ui';
import { useCustomers, useDebounced } from '@/lib/hooks/use-records';
import { openEditor } from '@/lib/editor-registry';
import { formatPKR } from '@/lib/money';
import { Edited, LoadError } from '@/components/shared/record-utils';
export function CustomersPage() {
  const { records, loading, error } = useCustomers();
  const [search, setSearch] = useState('');
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [count, setCount] = useState(25);
  const term = useDebounced(search).toLowerCase();
  const filtered = records.filter(
    (c) =>
      (!balanceOnly || c.balance > 0) &&
      `${c.name} ${c.phone} ${c.address}`.toLowerCase().includes(term),
  );
  return (
    <>
      <PageHeading
        eyebrow={t.copy.people_relationships}
        title={t.copy.customers}
        description={t.copy.know_your_customers_keep_every_balance_clear}
        action={
          <Button onClick={() => openEditor('customer')}>
            <Plus size={16} />
            {t.copy.add_customer}
          </Button>
        }
      />
      <div className="customer-summary">
        <div>
          <span className="stat-icon blue">
            <Wallet size={21} />
          </span>
          <div>
            <small>{t.copy.total_outstanding_udhar}</small>
            <h2>{formatPKR(records.reduce((n, c) => n + Math.max(c.balance, 0), 0))}</h2>
            <p>
              {t.copy.across}
              {records.filter((c) => c.balance > 0).length}
              {t.copy.customers_with_pending_balances}
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => openEditor('ledger')}>
          <Plus size={14} />
          {t.copy.receive_payment}
        </Button>
      </div>
      <LoadError error={error} />
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>
              {t.copy.your_customers}
              <span className="count-pill">{records.length}</span>
            </h2>
            <p>{t.copy.contact_details_purchase_history_and_running_ledgers}</p>
          </div>
          <Users size={19} className="muted" />
        </div>
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t.copy.search_name_phone_or_address}
          />
          <div className="spacer" />
          <label className="check-label">
            <input
              type="checkbox"
              checked={balanceOnly}
              onChange={(e) => setBalanceOnly(e.target.checked)}
            />
            {t.copy.has_outstanding_balance}
          </label>
        </div>
        {loading ? (
          <Skeleton />
        ) : filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t.copy.customer}</th>
                  <th>{t.copy.phone}</th>
                  <th>{t.copy.address}</th>
                  <th>{t.copy.pending_balance}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, count).map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="cell-main">
                        <span className="customer-avatar">
                          {c.name
                            .split(' ')
                            .slice(0, 2)
                            .map((s) => s[0])
                            .join('')}
                        </span>
                        <div>
                          <Link className="record-link" href={`/customers/${c.id}`}>
                            <strong>{c.name}</strong>
                          </Link>
                          <div>
                            <Edited record={c} />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{c.phone || '—'}</td>
                    <td>{c.address || '—'}</td>
                    <td>
                      <strong
                        className={c.balance > 0 ? 'text-red' : c.balance < 0 ? 'text-green' : ''}
                      >
                        {formatPKR(c.balance)}
                      </strong>
                      <span className="subtext">
                        {c.balance > 0
                          ? 'Customer owes shop'
                          : c.balance < 0
                            ? 'Customer credit'
                            : 'All settled'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="ghost"
                          onClick={() => openEditor('ledger', undefined, c.id)}
                        >
                          {t.copy.receive}
                        </Button>
                        <EditButton
                          label={`Edit ${c.name}`}
                          onClick={() => openEditor('customer', c.id)}
                        />
                        <Link
                          className="icon-btn"
                          aria-label={`View ${c.name} ledger`}
                          href={`/customers/${c.id}`}
                        >
                          <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={t.copy.no_customers_found}
            text="Add a customer to record credit sales and payments."
          />
        )}
        <div className="table-footer">
          <span>
            {t.copy.showing}
            {Math.min(count, filtered.length)}
            {t.copy.of}
            {filtered.length}
            {t.copy.customers_2}
          </span>
          <Badge tone="blue">{t.copy.balances_update_live}</Badge>
          {count < filtered.length && (
            <Button variant="secondary" onClick={() => setCount((v) => v + 25)}>
              {t.copy.load_more}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
