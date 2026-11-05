'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  ArrowUpRight,
  TrendingUp,
  Wallet,
  ShoppingBag,
  Package,
  ArrowRight,
  Sun,
  ReceiptText,
  Users,
  TriangleAlert,
} from 'lucide-react';
import { PageHeading, Button, Badge, EditButton, Skeleton, Input } from '@/components/ui';
import { useReport } from '@/lib/hooks/use-report';
import { useRecords, useShop } from '@/lib/hooks/use-records';
import { dateKey, displayDate, shopDate } from '@/lib/dates';
import { aggregateReport } from '@/lib/calc/reports';
import { salesMix, paymentModeName } from '@/lib/calc/summaries';
import { formatPKR } from '@/lib/money';
import { openEditor } from '@/lib/editor-registry';
import { LoadError } from '@/components/shared/record-utils';
import { RevenueChart, PaymentChart } from './charts';
import { ReportDrilldown, type Drill } from './drilldown';
export function Dashboard() {
  const [today, setToday] = useState(dateKey);
  const data = useReport(today.slice(0, 7));
  const shop = useShop();
  const activity = useRecords('auditLogs', { limit: 4 });
  const [drill, setDrill] = useState<Drill | null>(null);

  const todayInvoices = data.invoices.filter((i) => dateKey(i.date) === today),
    todayExpenses = data.expenses.filter((e) => dateKey(e.date) === today);
  const metrics = aggregateReport(
    todayInvoices,
    todayExpenses,
    [],
    data.customers,
    data.ledger.filter((l) => dateKey(l.date) === today),
    data.returns.filter((r) => dateKey(r.date) === today),
  );
  const low = data.products.filter((p) => p.isActive && p.stockQty <= p.lowStockThreshold);
  const hour = Number(displayDate(new Date(), 'HH'));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const modes = salesMix(todayInvoices);
  return (
    <>
      <PageHeading
        eyebrow={t.copy.a_little_clarity_for_your_everyday}
        title={`${greeting}, Admin.`}
        description={`Here’s what’s happening at ${shop.shopName} on ${today}.`}
        action={
          <>
            <Button variant="secondary" onClick={() => openEditor('expense')}>
              <Plus size={14} />
              {t.copy.add_expense}
            </Button>
            <Link href="/pos" className="btn btn-primary">
              <Plus size={16} />
              {t.copy.new_sale}
            </Link>
          </>
        }
      />
      <div className="overview-date">
        <Sun size={14} />
        <span>
          Selected day:
          {displayDate(shopDate(today), 'dd MMMM yyyy')}
        </span>
        <Input
          type="date"
          aria-label="Overview date"
          value={today}
          onChange={(e) => e.target.value && setToday(e.target.value)}
          style={{ width: 160 }}
        />
        <span className="date-line" />
        <Badge tone="green">
          <i className="live-dot" />
          {t.copy.live_overview}
        </Badge>
      </div>
      <LoadError error={data.error} />
      {data.loading ? (
        <Skeleton />
      ) : (
        <>
          <div className="dashboard-metrics">
            {[
              {
                label: 'Sales on selected day',
                value: formatPKR(metrics.revenue),
                hint: `${todayInvoices.length} invoices on selected day`,
                icon: TrendingUp,
                kind: 'revenue',
              },
              {
                label: 'Net profit on selected day',
                value: formatPKR(metrics.netProfit),
                hint: t.copy.after_product_costs_expenses,
                icon: Wallet,
                kind: 'netProfit',
              },
              {
                label: 'Orders on selected day',
                value: String(todayInvoices.length).padStart(2, '0'),
                hint: `${todayInvoices.filter((i) => i.balanceDue === 0).length} paid in full`,
                icon: ShoppingBag,
                kind: 'revenue',
              },
              {
                label: t.copy.outstanding_udhar,
                value: formatPKR(metrics.outstanding),
                hint: `${data.customers.filter((c) => c.balance > 0).length} customers with a balance`,
                icon: Users,
                kind: 'outstanding',
              },
            ].map((c, i) => (
              <button
                className={`metric-card ${i === 0 ? 'featured-metric' : ''}`}
                key={c.label}
                onClick={() =>
                  setDrill({
                    kind: c.kind as Drill['kind'],
                    title: c.label,
                    ...(i !== 3 ? { day: today } : {}),
                  })
                }
              >
                <div className="metric-label">
                  <span>{c.label}</span>
                  <c.icon size={17} />
                </div>
                <strong
                  className={
                    c.kind === 'netProfit'
                      ? metrics.netProfit >= 0
                        ? 'text-green'
                        : 'text-red'
                      : ''
                  }
                >
                  {c.value}
                </strong>
                <div className="metric-foot">
                  <span>{c.hint}</span>
                  <ArrowUpRight size={13} />
                </div>
              </button>
            ))}
          </div>
          <div className="analytics-grid">
            <section className="panel dashboard-chart">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.business_performance}</h2>
                  <p>{t.copy.your_revenue_and_expenses_this_month}</p>
                </div>
                <Link href="/reports" className="subtle-link">
                  {t.copy.view_report}
                  <ArrowUpRight size={13} />
                </Link>
              </div>
              <div className="chart-summary">
                <div>
                  <small>{t.copy.monthly_revenue}</small>
                  <button
                    onClick={() => setDrill({ kind: 'revenue', title: t.copy.monthly_revenue_2 })}
                  >
                    {formatPKR(data.metrics.revenue)}
                  </button>
                </div>
                <div className="chart-legend">
                  <span>
                    <i className="blue-dot" />
                    {t.copy.revenue}
                  </span>
                  <span>
                    <i className="amber-dot" />
                    {t.copy.expenses_2}
                  </span>
                </div>
                <span className="chart-month">{displayDate(shopDate(today), 'MMMM yyyy')}</span>
              </div>
              <RevenueChart data={data.daily} />
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Sales mix on selected day</h2>
                  <p>Gross invoice sales before returns</p>
                </div>
                <button
                  className="icon-btn"
                  aria-label={t.copy.edit_today_s_payment_records}
                  onClick={() =>
                    setDrill({ kind: 'revenue', title: 'Sales on selected day', day: today })
                  }
                >
                  <ArrowUpRight size={16} />
                </button>
              </div>
              <PaymentChart
                values={modes}
                onSelect={(name) =>
                  setDrill({
                    kind: 'revenue',
                    title: 'Sales on selected day',
                    day: today,
                    paymentMode: paymentModeName(name),
                  })
                }
              />
            </section>
          </div>
          <div className="dashboard-lower">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.recent_invoices}</h2>
                  <p>{t.copy.a_quick_look_at_your_latest_sales}</p>
                </div>
                <Link href="/invoices" className="subtle-link">
                  {t.copy.view_all}
                  <ArrowUpRight size={13} />
                </Link>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t.copy.invoice_customer}</th>
                      <th>{t.copy.payment}</th>
                      <th>{t.copy.total}</th>
                      <th>{t.copy.status}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.slice(0, 5).map((i) => (
                      <tr key={i.id}>
                        <td>
                          <div className="cell-main">
                            <span className="item-icon">
                              <ReceiptText size={16} />
                            </span>
                            <div>
                              <button
                                className="record-link"
                                onClick={() => openEditor('invoice', i.id)}
                              >
                                <strong>{i.invoiceNo}</strong>
                              </button>
                              <span className="subtext">{i.customerName}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {i.paymentMode === 'credit'
                            ? 'Udhar'
                            : i.paymentMode === 'raast'
                              ? 'Raast'
                              : 'Cash'}
                        </td>
                        <td className="money">
                          <strong>{formatPKR(i.total)}</strong>
                        </td>
                        <td>
                          <Badge tone={i.balanceDue ? 'amber' : 'green'}>
                            {i.balanceDue ? 'Partial / due' : 'Paid'}
                          </Badge>
                        </td>
                        <td>
                          <EditButton
                            label={`Edit ${i.invoiceNo}`}
                            onClick={() => openEditor('invoice', i.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.invoices.length && (
                <div className="drill-empty">{t.copy.your_first_sale_will_appear_here}</div>
              )}
              <Link href="/pos" className="panel-bottom-link">
                {t.copy.ready_for_the_next_customer_start_a_sale}
                <ArrowRight size={13} />
              </Link>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.stock_needs_attention}</h2>
                  <p>{t.copy.keep_your_best_parts_on_the_shelf}</p>
                </div>
                <Badge tone="amber">
                  {low.length}
                  {t.copy.low}
                </Badge>
              </div>
              <div className="low-stock-list">
                {low.slice(0, 4).map((p) => (
                  <div key={p.id}>
                    <span className="item-icon">
                      <Package size={15} />
                    </span>
                    <button className="record-link" onClick={() => openEditor('product', p.id)}>
                      <strong>{p.name}</strong>
                      <small>{p.sku}</small>
                    </button>
                    <Badge tone={p.stockQty <= 0 ? 'red' : 'amber'}>
                      {p.stockQty}
                      {t.copy.left}
                    </Badge>
                    <EditButton
                      label={`Edit ${p.name}`}
                      onClick={() => openEditor('product', p.id)}
                    />
                  </div>
                ))}
              </div>
              <button
                className="panel-bottom-link"
                onClick={() => setDrill({ kind: 'stock', title: t.copy.low_stock_products })}
              >
                {t.copy.manage_low_stock}
                <ArrowUpRight size={13} />
              </button>
            </section>
          </div>
          <section className="quick-actions">
            <div>
              <span className="stat-icon blue">
                <ShoppingBag size={18} />
              </span>
              <div>
                <strong>{t.copy.keep_things_moving}</strong>
                <p>{t.copy.your_everyday_actions_one_click_away}</p>
              </div>
            </div>
            <button onClick={() => openEditor('product')}>
              <Plus size={14} />
              {t.copy.add_product}
            </button>
            <button onClick={() => openEditor('customer')}>
              <Users size={14} />
              {t.copy.add_customer}
            </button>
            <button onClick={() => openEditor('ledger')}>
              <Wallet size={14} />
              {t.copy.receive_payment}
            </button>
            <button onClick={() => openEditor('purchase')}>
              <Package size={14} />
              {t.copy.record_purchase}
            </button>
          </section>
          <div className="dashboard-activity">
            <span>
              <TriangleAlert size={13} /> {low.length}
              {t.copy.products_at_or_below_their_stock_threshold}
            </span>
            <Link href="/activity">
              {activity.records[0]
                ? `Last update: ${displayDate(activity.records[0].at, 'HH:mm')}`
                : 'Your changes are recorded'}{' '}
              <ArrowUpRight size={12} />
            </Link>
          </div>
        </>
      )}
      <ReportDrilldown selection={drill} onClose={() => setDrill(null)} data={data} />
    </>
  );
}
