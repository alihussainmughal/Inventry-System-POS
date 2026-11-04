'use client';
import { t } from '@/lib/i18n';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatPKR } from '@/lib/money';
export const CHART_COLORS = ['#5276ed', '#39b99b', '#edb863'];
export function RevenueChart({
  data,
  showProfit = false,
}: {
  data: { day: string; revenue: number; expenses: number; profit: number }[];
  showProfit?: boolean;
}) {
  return (
    <div className="revenue-chart">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 600, height: 260 }}
      >
        <AreaChart data={data} margin={{ top: 16, right: 14, bottom: 0, left: -10 }}>
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6081ed" stopOpacity={0.19} />
              <stop offset="100%" stopColor="#6081ed" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="#edf0f6" />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => String(v).slice(-2)}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 9, fill: '#a1adbe' }}
            minTickGap={22}
            dy={10}
          />
          <YAxis
            tickFormatter={(v) => `${Number(v) / 100000}k`}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 9, fill: '#a1adbe' }}
            width={50}
          />
          <Tooltip
            formatter={(v) => formatPKR(Number(v))}
            labelFormatter={(l) => `Date · ${l}`}
            contentStyle={{
              border: '1px solid #e8edf5',
              borderRadius: 8,
              fontSize: 11,
              boxShadow: '0 5px 20px #203c6510',
            }}
          />
          <Area
            name="Revenue"
            type="monotone"
            dataKey="revenue"
            stroke="#5276ed"
            fill="url(#revenue-fill)"
            strokeWidth={2.3}
            activeDot={{ r: 4 }}
          />
          <Area
            name="Expenses"
            type="monotone"
            dataKey="expenses"
            stroke="#e6ae56"
            fill="transparent"
            strokeDasharray="5 4"
            strokeWidth={1.6}
          />
          {showProfit && (
            <Area
              name="Net profit"
              type="monotone"
              dataKey="profit"
              stroke="#35ac8f"
              fill="transparent"
              strokeWidth={1.8}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function PaymentChart({
  values,
  onSelect,
}: {
  values: { name: string; value: number }[];
  onSelect?: (name?: string) => void;
}) {
  const total = values.reduce((n, v) => n + v.value, 0);
  return (
    <div className="payment-chart-wrap">
      <div
        className="payment-donut"
        role="button"
        tabIndex={0}
        aria-label={t.copy.view_payment_records}
        onClick={() => onSelect?.()}
        onKeyDown={(e) => e.key === 'Enter' && onSelect?.()}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 190, height: 180 }}
        >
          <PieChart>
            <Pie
              data={total ? values : [{ name: 'No sales', value: 1 }]}
              dataKey="value"
              innerRadius={58}
              outerRadius={75}
              paddingAngle={total ? 4 : 0}
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {(total ? values : [{ name: 'No sales', value: 1 }]).map((v, i) => (
                <Cell key={v.name} fill={total ? CHART_COLORS[i] : '#edf1f7'} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-label">
          <small>{t.copy.total_sales}</small>
          <strong>{formatPKR(total)}</strong>
        </div>
      </div>
      <div className="payment-legend">
        {values.map((v, i) => (
          <button key={v.name} onClick={() => onSelect?.(v.name)}>
            <span>
              <i style={{ background: CHART_COLORS[i] }} />
              {v.name}
            </span>
            <strong>
              {total ? Math.round((v.value / total) * 100) : 0}
              {t.copy.symbol_4}
            </strong>
            <small>{formatPKR(v.value)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
