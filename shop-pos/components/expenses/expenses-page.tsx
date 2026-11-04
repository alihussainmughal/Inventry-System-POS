'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { Plus, Wallet, Package, ArrowDownLeft } from 'lucide-react';
import {
  PageHeading,
  Button,
  SearchInput,
  Input,
  Select,
  EditButton,
  Badge,
  Empty,
  Skeleton,
} from '@/components/ui';
import { useRecords, useDebounced } from '@/lib/hooks/use-records';
import { monthKey, periodRange, displayDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { openEditor } from '@/lib/editor-registry';
import { Edited, LoadError } from '@/components/shared/record-utils';
export function ExpensesPage() {
  const [month, setMonth] = useState(monthKey());
  const [tab, setTab] = useState('expenses');
  const range = periodRange(month);
  const expenses = useRecords('expenses', range);
  const purchases = useRecords('purchases', range);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [count, setCount] = useState(25);
  const term = useDebounced(search).toLowerCase();
  const categories = [...new Set(expenses.records.map((e) => e.category))];
  const filteredExpenses = expenses.records.filter(
    (e) =>
      (category === 'all' || e.category === category) &&
      `${e.description} ${e.supplierName} ${e.category}`.toLowerCase().includes(term),
  );
  const filteredPurchases = purchases.records.filter((p) =>
    `${p.supplierName} ${p.lines.map((l) => l.name).join(' ')}`.toLowerCase().includes(term),
  );
  const totalExpenses = expenses.records.reduce((n, e) => n + e.amount, 0),
    totalPurchases = purchases.records.reduce((n, p) => n + p.total, 0),
    outstanding = purchases.records.reduce((n, p) => n + p.total - p.paidAmount, 0);
  return (
    <>
      <PageHeading
        eyebrow={t.copy.money_out_stock_in}
        title={t.copy.expenses_purchases}
        description={t.copy.stay_on_top_of_running_costs_and_supplier_purchases}
        action={
          <>
            <Input
              type="month"
              aria-label={t.copy.expense_and_purchase_month}
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="month-picker"
            />
            <Button onClick={() => openEditor(tab === 'expenses' ? 'expense' : 'purchase')}>
              <Plus size={15} />
              {tab === 'expenses' ? 'Add expense' : 'Add purchase'}
            </Button>
          </>
        }
      />
      <div className="mini-stats">
        <div>
          <span className="stat-icon blue">
            <Wallet size={19} />
          </span>
          <div>
            <small>{t.copy.operating_expenses}</small>
            <strong>
              {formatPKR(totalExpenses)}
              <span>{t.copy.this_month_excludes_inventory_purchases}</span>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon green">
            <Package size={19} />
          </span>
          <div>
            <small>{t.copy.inventory_purchases}</small>
            <strong>
              {formatPKR(totalPurchases)}
              <span>{t.copy.this_month_s_purchase_total}</span>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon amber">
            <ArrowDownLeft size={19} />
          </span>
          <div>
            <small>{t.copy.supplier_outstanding}</small>
            <strong>
              {formatPKR(outstanding)}
              <span>{t.copy.on_purchases_in_this_month}</span>
            </strong>
          </div>
        </div>
      </div>
      <LoadError error={expenses.error || purchases.error} />
      <div className="panel">
        <div className="tabs">
          <button className={tab === 'expenses' ? 'active' : ''} onClick={() => setTab('expenses')}>
            {t.copy.expenses}
            <span className="count-pill">{expenses.records.length}</span>
          </button>
          <button
            className={tab === 'purchases' ? 'active' : ''}
            onClick={() => setTab('purchases')}
          >
            {t.copy.purchases}
            <span className="count-pill">{purchases.records.length}</span>
          </button>
        </div>
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={
              tab === 'expenses' ? 'Search description or supplier…' : 'Search supplier or item…'
            }
          />
          {tab === 'expenses' && (
            <Select
              aria-label={t.copy.expense_category}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">{t.copy.all_categories}</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
          <div className="spacer" />
          <span className="muted text-xs">{month}</span>
        </div>
        {expenses.loading || purchases.loading ? (
          <Skeleton />
        ) : tab === 'expenses' ? (
          filteredExpenses.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t.copy.date}</th>
                    <th>{t.copy.expense}</th>
                    <th>{t.copy.category}</th>
                    <th>{t.copy.supplier_payee}</th>
                    <th>{t.copy.paid_amount}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.slice(0, count).map((e) => (
                    <tr key={e.id}>
                      <td>{displayDate(e.date)}</td>
                      <td>
                        <button className="record-link" onClick={() => openEditor('expense', e.id)}>
                          <strong>{e.description}</strong>
                        </button>
                        <span className="subtext">
                          <Edited record={e} />
                        </span>
                      </td>
                      <td>
                        <Badge>{e.category}</Badge>
                      </td>
                      <td>{e.supplierName || '—'}</td>
                      <td className="money">
                        <strong>{formatPKR(e.amount)}</strong>
                        <span className="subtext">
                          {e.paymentMode === 'raast' ? 'Raast / Online' : 'Cash'}
                        </span>
                      </td>
                      <td>
                        <EditButton
                          label={`Edit ${e.description}`}
                          onClick={() => openEditor('expense', e.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title={t.copy.no_expenses_in_this_month}
              text="Record rent, utilities and other running costs."
            />
          )
        ) : filteredPurchases.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t.copy.date}</th>
                  <th>{t.copy.supplier_items}</th>
                  <th>{t.copy.inventory}</th>
                  <th>{t.copy.total}</th>
                  <th>{t.copy.paid}</th>
                  <th>{t.copy.outstanding}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredPurchases.slice(0, count).map((p) => (
                  <tr key={p.id}>
                    <td>{displayDate(p.date)}</td>
                    <td>
                      <button className="record-link" onClick={() => openEditor('purchase', p.id)}>
                        <strong>{p.supplierName}</strong>
                      </button>
                      <span className="subtext">
                        {p.lines.length}
                        {t.copy.items}
                        <Edited record={p} />
                      </span>
                      <details className="invoice-row-details">
                        <summary>{t.copy.view_items}</summary>
                        {p.lines.map((l, i) => (
                          <div key={i}>
                            {l.qty}
                            {t.copy.symbol_2}
                            {l.name}
                            {t.copy.symbol}
                            {formatPKR(l.lineTotal)}
                          </div>
                        ))}
                      </details>
                    </td>
                    <td>
                      <Badge tone={p.addToInventory ? 'green' : 'neutral'}>
                        {p.addToInventory ? 'Stock added' : 'Untracked'}
                      </Badge>
                    </td>
                    <td className="money">
                      <strong>{formatPKR(p.total)}</strong>
                    </td>
                    <td className="money">{formatPKR(p.paidAmount)}</td>
                    <td className="money text-red">{formatPKR(p.total - p.paidAmount)}</td>
                    <td>
                      <EditButton
                        label={`Edit purchase from ${p.supplierName}`}
                        onClick={() => openEditor('purchase', p.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={t.copy.no_purchases_in_this_month}
            text="Add a supplier purchase to receive stock and track amounts owed."
          />
        )}
        <div className="table-footer">
          <span>
            {tab === 'expenses' ? filteredExpenses.length : filteredPurchases.length}
            {t.copy.records_in_this_view}
          </span>
          {count < (tab === 'expenses' ? filteredExpenses.length : filteredPurchases.length) && (
            <Button variant="secondary" onClick={() => setCount((v) => v + 25)}>
              {t.copy.load_more}
            </Button>
          )}
        </div>
      </div>
      {tab === 'expenses' && categories.length > 0 && (
        <section className="expense-breakdown panel">
          <div className="panel-header">
            <h2>{t.copy.spending_by_category}</h2>
            <span className="muted text-xs">{month}</span>
          </div>
          <div className="category-breakdown">
            {categories.map((c) => {
              const value = expenses.records
                .filter((e) => e.category === c)
                .reduce((n, e) => n + e.amount, 0);
              return (
                <button key={c} onClick={() => setCategory(c)}>
                  <div>
                    <span>{c}</span>
                    <strong>{formatPKR(value)}</strong>
                  </div>
                  <div className="progress-track">
                    <i style={{ width: `${totalExpenses ? (value / totalExpenses) * 100 : 0}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
