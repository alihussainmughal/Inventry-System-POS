'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import {
  Download,
  Printer,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  Wallet,
  TrendingUp,
  ReceiptText,
  Scale,
  Coins,
} from 'lucide-react';
import Papa from 'papaparse';
import { PageHeading, Button, Input, Badge, EditButton, Skeleton } from '@/components/ui';
import { useReport } from '@/lib/hooks/use-report';
import { monthKey, dateKey } from '@/lib/dates';
import { salesMix, paymentModeName } from '@/lib/calc/summaries';
import { formatPKR, rupees } from '@/lib/money';
import { RevenueChart, PaymentChart } from './charts';
import { ReportDrilldown, type Drill } from './drilldown';
import { openEditor } from '@/lib/editor-registry';
import { download } from '@/lib/utils';
import { LoadError } from '@/components/shared/record-utils';
export function ReportsPage() {
  const [kind, setKind] = useState<'day' | 'month'>('month');
  const [month, setMonth] = useState(monthKey());
  const [day, setDay] = useState(dateKey());
  const data = useReport(kind === 'month' ? month : day, kind);
  const [drill, setDrill] = useState<Drill | null>(null);
  const m = data.metrics;
  const cards = [
    {
      key: 'revenue',
      label: t.copy.sales_revenue,
      value: m.revenue,
      icon: TrendingUp,
      hint: `${data.invoices.length} invoices · net of returns & discounts`,
    },
    {
      key: 'cogs',
      label: t.copy.cost_of_goods_sold,
      value: m.cogs,
      icon: Package,
      hint: t.copy.sale_time_cost_snapshots,
    },
    {
      key: 'grossProfit',
      label: t.copy.gross_profit,
      value: m.grossProfit,
      icon: Coins,
      hint: t.copy.revenue_less_cost_of_goods,
    },
    {
      key: 'operatingExpenses',
      label: t.copy.operating_expenses,
      value: m.operatingExpenses,
      icon: ReceiptText,
      hint: t.copy.excludes_inventory_purchases,
    },
    {
      key: 'netProfit',
      label: m.netProfit < 0 ? 'Net loss' : 'Net profit',
      value: m.netProfit,
      icon: Scale,
      hint: t.copy.revenue_cogs_expenses,
    },
    {
      key: 'outstanding',
      label: t.copy.customer_outstanding,
      value: m.outstanding,
      icon: Wallet,
      hint: t.copy.live_balances_not_period_bound,
    },
  ] as const;
  const modeValues = salesMix(data.invoices);
  return (
    <>
      <PageHeading
        eyebrow={t.copy.the_big_picture}
        title={t.copy.reports_analytics}
        description={t.copy.understand_what_s_coming_in_going_out_and_staying_with_you}
        action={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={14} />
              {t.copy.print}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                download(
                  `report-${kind === 'month' ? month : day}.csv`,
                  Papa.unparse(
                    data.daily.map((d) => ({
                      date: d.day,
                      invoices: d.orders,
                      revenue: rupees(d.revenue),
                      operatingExpenses: rupees(d.expenses),
                      netProfit: rupees(d.profit),
                    })),
                  ),
                  'text/csv',
                )
              }
            >
              <Download size={14} />
              {t.copy.export_csv}
            </Button>
          </>
        }
      />
      <div className="report-period">
        <div className="segmented">
          <button className={kind === 'day' ? 'active' : ''} onClick={() => setKind('day')}>
            {t.copy.daily}
          </button>
          <button className={kind === 'month' ? 'active' : ''} onClick={() => setKind('month')}>
            {t.copy.monthly}
          </button>
        </div>
        {kind === 'month' ? (
          <Input
            type="month"
            className="month-picker"
            aria-label={t.copy.report_month}
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        ) : (
          <Input
            type="date"
            className="month-picker"
            aria-label={t.copy.report_day}
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        )}
        <span>{t.copy.all_figures_in_pkr_click_a_figure_to_inspect_its_records}</span>
      </div>
      <LoadError error={data.error} />
      {data.loading ? (
        <Skeleton />
      ) : (
        <>
          <div className="report-cards">
            {cards.map((c) => (
              <button
                key={c.key}
                className={`metric-card ${c.key === 'netProfit' ? 'profit-card' : ''}`}
                onClick={() => setDrill({ kind: c.key, title: c.label })}
              >
                <div className="metric-label">
                  <span>{c.label}</span>
                  <c.icon size={16} />
                </div>
                <strong
                  className={
                    c.key === 'netProfit' ? (m.netProfit >= 0 ? 'text-green' : 'text-red') : ''
                  }
                >
                  {formatPKR(c.value)}
                </strong>
                <div className="metric-foot">
                  <span>{c.hint}</span>
                  <ArrowUpRight size={13} />
                </div>
              </button>
            ))}
          </div>
          <div className="analytics-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.revenue_expenses_profit}</h2>
                  <p>{t.copy.a_daily_view_of_your_shop_s_performance}</p>
                </div>
                <button
                  className="icon-btn"
                  aria-label={t.copy.edit_chart_records}
                  onClick={() => setDrill({ kind: 'netProfit', title: t.copy.chart_records })}
                >
                  <ArrowUpRight size={16} />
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
                <span>
                  <i className="green-dot" />
                  {t.copy.net_profit}
                </span>
              </div>
              <RevenueChart data={data.daily} showProfit />
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.sales_by_payment_mode}</h2>
                  <p>Gross invoice sales before returns</p>
                </div>
              </div>
              <PaymentChart
                values={modeValues}
                onSelect={(name) =>
                  setDrill({
                    kind: 'revenue',
                    title: t.copy.sales_by_payment_mode,
                    paymentMode: paymentModeName(name),
                  })
                }
              />
            </section>
          </div>
          <div className="cash-summary">
            {[
              { label: t.copy.inventory_purchases, value: m.purchases, kind: 'purchases' },
              {
                label: t.copy.cash_collected,
                value: m.cashByMode.cash,
                kind: 'cash',
                collectionMode: 'cash',
              },
              {
                label: t.copy.raast_collected,
                value: m.cashByMode.raast,
                kind: 'cash',
                collectionMode: 'raast',
              },
              { label: t.copy.credit_given, value: m.creditGiven, kind: 'credit' },
              { label: t.copy.payments_received, value: m.paymentsReceived, kind: 'payments' },
              { label: 'Sales returns', value: m.returnsTotal, kind: 'returns' },
              { label: 'Payment discounts', value: m.paymentDiscounts, kind: 'discounts' },
            ].map((c) => (
              <button
                key={c.label}
                onClick={() =>
                  setDrill({
                    kind: c.kind as Drill['kind'],
                    title: c.label,
                    collectionMode:
                      'collectionMode' in c ? (c.collectionMode as 'cash' | 'raast') : undefined,
                  })
                }
              >
                <span>
                  {c.label}
                  <ArrowUpRight size={11} />
                </span>
                <strong>{formatPKR(c.value)}</strong>
              </button>
            ))}
          </div>
          <div className="analytics-grid equal">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.top_selling_products}</h2>
                  <p>Net item sales after returns</p>
                </div>
                <Badge>{t.copy.top_5}</Badge>
              </div>
              <div className="top-products">
                {data.top.slice(0, 5).map((p, i) => (
                  <div key={p.id}>
                    <span className="rank">
                      {t.copy.text_0}
                      {i + 1}
                    </span>
                    <button
                      className="record-link"
                      onClick={() => setDrill({ kind: 'product', title: p.name, productId: p.id })}
                    >
                      <strong>{p.name}</strong>
                      <small>
                        {p.qty}
                        {t.copy.units_sold}
                      </small>
                    </button>
                    <strong>{formatPKR(p.revenue)}</strong>
                    <EditButton
                      label={`Edit ${p.name}`}
                      onClick={() => openEditor('product', p.id)}
                    />
                  </div>
                ))}
                {!data.top.length && (
                  <p className="drill-empty">{t.copy.no_sales_yet_in_this_period}</p>
                )}
              </div>
            </section>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>{t.copy.low_stock_watch}</h2>
                  <p>{t.copy.products_that_may_need_a_restock}</p>
                </div>
                <Badge tone="amber">
                  {
                    data.products.filter((p) => p.isActive && p.stockQty <= p.lowStockThreshold)
                      .length
                  }
                  {t.copy.items_2}
                </Badge>
              </div>
              <div className="low-stock-list">
                {data.products
                  .filter((p) => p.isActive && p.stockQty <= p.lowStockThreshold)
                  .slice(0, 5)
                  .map((p) => (
                    <div key={p.id}>
                      <span className="item-icon">
                        <Package size={16} />
                      </span>
                      <button className="record-link" onClick={() => openEditor('product', p.id)}>
                        <strong>{p.name}</strong>
                        <small>{p.sku}</small>
                      </button>
                      <Badge tone={p.stockQty <= 0 ? 'red' : 'amber'}>
                        {p.stockQty}
                        {t.copy.left}
                      </Badge>
                      <EditButton onClick={() => openEditor('product', p.id)} />
                    </div>
                  ))}
              </div>
              <button
                className="panel-bottom-link"
                onClick={() => setDrill({ kind: 'stock', title: t.copy.all_low_stock_products })}
              >
                {t.copy.view_all_low_stock_products}
                <ArrowUpRight size={13} />
              </button>
            </section>
          </div>
          <section className="panel daily-panel">
            <div className="panel-header">
              <div>
                <h2>{t.copy.daily_breakdown}</h2>
                <p>{t.copy.open_any_day_to_edit_its_underlying_transactions}</p>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t.copy.date}</th>
                    <th>{t.copy.invoices}</th>
                    <th>{t.copy.revenue}</th>
                    <th>{t.copy.operating_expenses}</th>
                    <th>{t.copy.net_profit_loss}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.daily.map((d) => (
                    <tr key={d.day}>
                      <td>{d.day}</td>
                      <td>{d.orders}</td>
                      <td>
                        <button
                          className="record-link money"
                          onClick={() =>
                            setDrill({ kind: 'revenue', title: `Revenue · ${d.day}`, day: d.day })
                          }
                        >
                          {formatPKR(d.revenue)}
                        </button>
                      </td>
                      <td>
                        <button
                          className="record-link money"
                          onClick={() =>
                            setDrill({
                              kind: 'operatingExpenses',
                              title: `Expenses · ${d.day}`,
                              day: d.day,
                            })
                          }
                        >
                          {formatPKR(d.expenses)}
                        </button>
                      </td>
                      <td>
                        <button
                          className={`record-link money ${d.profit >= 0 ? 'text-green' : 'text-red'}`}
                          onClick={() =>
                            setDrill({
                              kind: 'netProfit',
                              title: `Net profit · ${d.day}`,
                              day: d.day,
                            })
                          }
                        >
                          {d.profit >= 0 ? (
                            <ArrowUpRight size={12} className="inline" />
                          ) : (
                            <ArrowDownRight size={12} className="inline" />
                          )}{' '}
                          {formatPKR(d.profit)}
                        </button>
                      </td>
                      <td>
                        <EditButton
                          label={`Edit records for ${d.day}`}
                          onClick={() =>
                            setDrill({ kind: 'netProfit', title: `Records · ${d.day}`, day: d.day })
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <ReportDrilldown selection={drill} onClose={() => setDrill(null)} data={data} />
    </>
  );
}
