'use client';
import { paymentCash } from '@/lib/calc/balances';
import { t } from '@/lib/i18n';
import { Modal, Empty, EditButton, Badge } from '@/components/ui';
import { openEditor } from '@/lib/editor-registry';
import { formatPKR } from '@/lib/money';
import { displayDate, dateKey } from '@/lib/dates';
import { invoiceDrillValue } from '@/lib/calc/summaries';
import type { PaymentMode } from '@/lib/types';
import type { ReportData } from '@/lib/hooks/use-report';
export type DrillKind =
  | 'returns'
  | 'discounts'
  | 'revenue'
  | 'cogs'
  | 'grossProfit'
  | 'operatingExpenses'
  | 'netProfit'
  | 'outstanding'
  | 'purchases'
  | 'cash'
  | 'credit'
  | 'payments'
  | 'stock'
  | 'product';
export interface Drill {
  kind: DrillKind;
  title: string;
  day?: string;
  productId?: string;
  collectionMode?: 'cash' | 'raast';
  paymentMode?: PaymentMode;
}
export function ReportDrilldown({
  selection,
  onClose,
  data,
}: {
  selection: Drill | null;
  onClose: () => void;
  data: ReportData;
}) {
  const invoices = data.invoices.filter(
    (i) =>
      (!selection?.day || dateKey(i.date) === selection.day) &&
      (!selection?.paymentMode || i.paymentMode === selection.paymentMode) &&
      (!selection?.collectionMode ||
        (i.paymentMode === 'raast' ? 'raast' : 'cash') === selection.collectionMode) &&
      (!selection?.productId || i.lines.some((l) => l.productId === selection.productId)),
  );
  const expenses = data.expenses.filter(
    (e) => !selection?.day || dateKey(e.date) === selection.day,
  );
  const kind = selection?.kind;
  const showInvoices =
    kind &&
    ['revenue', 'cogs', 'grossProfit', 'netProfit', 'cash', 'credit', 'product'].includes(kind);
  const showExpenses = kind === 'operatingExpenses' || kind === 'netProfit';
  const payments = data.ledger.filter(
    (l) =>
      l.type === 'payment' &&
      !l.refInvoiceId &&
      (!selection?.day || dateKey(l.date) === selection.day) &&
      (!selection?.collectionMode || l.mode === selection.collectionMode),
  );
  const returns = data.returns.filter(
    (r) =>
      (!selection?.day || dateKey(r.date) === selection.day) &&
      (!selection?.collectionMode || r.mode === selection.collectionMode) &&
      (!selection?.productId || r.lines.some((l) => l.productId === selection.productId)),
  );
  const discounts = payments.filter((l) => (l.discountAmount || 0) > 0);
  const showReturns =
    !selection?.paymentMode &&
    kind &&
    ['returns', 'revenue', 'cogs', 'grossProfit', 'netProfit', 'cash', 'product'].includes(kind);
  const showDiscounts =
    !selection?.paymentMode &&
    kind &&
    ['discounts', 'revenue', 'grossProfit', 'netProfit'].includes(kind);
  return (
    <Modal
      open={Boolean(selection)}
      onOpenChange={(open) => !open && onClose()}
      title={selection?.title || 'Report details'}
      description={t.copy.open_any_record_to_edit_or_delete_it_reports_update_automatically}
    >
      <div className="drilldown-list">
        {(kind === 'grossProfit' || kind === 'netProfit') && (
          <p className="drill-empty">
            Invoice amounts below are gross profit (revenue less cost). Subtract operating expenses
            to get net profit. Return adjustments and settlement discounts are shown below.
          </p>
        )}
        {showInvoices && (
          <>
            <div className="drill-group-label">{t.copy.invoices}</div>
            {invoices
              .filter((i) => kind !== 'credit' || i.balanceDue > 0)
              .map((i) => (
                <div className="drill-row" key={i.id}>
                  <div>
                    <strong>
                      {i.invoiceNo}
                      {t.copy.symbol}
                      {i.customerName}
                    </strong>
                    <p>
                      {displayDate(i.date)}
                      {t.copy.symbol}
                      {i.lines.length}
                      {t.copy.items_2}
                    </p>
                  </div>
                  <span>{formatPKR(invoiceDrillValue(i, kind || '', selection?.productId))}</span>
                  <EditButton
                    label={`Edit ${i.invoiceNo}`}
                    onClick={() => {
                      onClose();
                      openEditor('invoice', i.id);
                    }}
                  />
                </div>
              ))}
          </>
        )}
        {showExpenses && (
          <>
            <div className="drill-group-label">{t.copy.operating_expenses}</div>
            {expenses.map((e) => (
              <div className="drill-row" key={e.id}>
                <div>
                  <strong>{e.description}</strong>
                  <p>
                    {displayDate(e.date)}
                    {t.copy.symbol}
                    {e.category}
                  </p>
                </div>
                <span>{formatPKR(e.amount)}</span>
                <EditButton
                  label={`Edit ${e.description}`}
                  onClick={() => {
                    onClose();
                    openEditor('expense', e.id);
                  }}
                />
              </div>
            ))}
          </>
        )}
        {kind === 'outstanding' &&
          data.customers
            .filter((c) => c.balance > 0)
            .map((c) => (
              <div className="drill-row" key={c.id}>
                <div>
                  <strong>{c.name}</strong>
                  <p>{c.phone}</p>
                </div>
                <span className="text-red">{formatPKR(c.balance)}</span>
                <EditButton
                  label={`Edit ${c.name}`}
                  onClick={() => {
                    onClose();
                    openEditor('customer', c.id);
                  }}
                />
              </div>
            ))}
        {kind === 'purchases' &&
          data.purchases.map((p) => (
            <div className="drill-row" key={p.id}>
              <div>
                <strong>{p.supplierName}</strong>
                <p>
                  {displayDate(p.date)}
                  {t.copy.due}
                  {formatPKR(p.total - p.paidAmount)}
                </p>
              </div>
              <span>{formatPKR(p.total)}</span>
              <EditButton
                label={`Edit purchase from ${p.supplierName}`}
                onClick={() => {
                  onClose();
                  openEditor('purchase', p.id);
                }}
              />
            </div>
          ))}
        {(kind === 'payments' || kind === 'cash') && (
          <>
            <div className="drill-group-label">{t.copy.customer_payments_received}</div>
            {payments.map((l) => (
              <div className="drill-row" key={l.id}>
                <div>
                  <strong>
                    {data.customers.find((c) => c.id === l.customerId)?.name || 'Customer payment'}
                  </strong>
                  <p>
                    {displayDate(l.date)}
                    {t.copy.symbol}
                    {l.note} <Badge>{l.mode}</Badge>
                  </p>
                </div>
                <span>{formatPKR(paymentCash(l))}</span>
                <EditButton
                  label={`Edit payment ${l.note}`}
                  onClick={() => {
                    onClose();
                    openEditor('ledger', l.id);
                  }}
                />
              </div>
            ))}
            {!payments.length && (
              <p className="drill-empty">{t.copy.no_separate_customer_payments_in_this_period}</p>
            )}
          </>
        )}
        {showReturns && (
          <>
            <div className="drill-group-label">Returns / refunds</div>
            {returns.map((r) => (
              <div className="drill-row" key={`${r.invoiceId}-${r.id}`}>
                <div>
                  <strong>
                    {r.invoiceNo} · {r.customerName}
                  </strong>
                  <p>
                    {displayDate(r.date)} · {r.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}
                  </p>
                </div>
                <span>
                  {formatPKR(
                    -(kind === 'cash'
                      ? r.refundAmount
                      : kind === 'cogs'
                        ? r.cost
                        : kind === 'grossProfit' || kind === 'netProfit'
                          ? r.total - r.cost
                          : kind === 'product'
                            ? r.lines
                                .filter((l) => l.productId === selection?.productId)
                                .reduce((n, l) => n + l.total, 0)
                            : r.total),
                  )}
                </span>
                <EditButton
                  label={`Edit return on ${r.invoiceNo}`}
                  onClick={() => {
                    onClose();
                    openEditor('invoice', r.invoiceId);
                  }}
                />
              </div>
            ))}
          </>
        )}
        {showDiscounts && (
          <>
            <div className="drill-group-label">Payment settlement discounts</div>
            {discounts.map((l) => (
              <div className="drill-row" key={l.id}>
                <div>
                  <strong>
                    {data.customers.find((c) => c.id === l.customerId)?.name || 'Customer'}
                  </strong>
                  <p>
                    {displayDate(l.date)} · Cash received {formatPKR(paymentCash(l))}
                  </p>
                </div>
                <span>{formatPKR(-(l.discountAmount || 0))}</span>
                <EditButton
                  label="Edit payment discount"
                  onClick={() => {
                    onClose();
                    openEditor('ledger', l.id);
                  }}
                />
              </div>
            ))}
          </>
        )}
        {(kind === 'stock' || kind === 'product') && (
          <>
            <div className="drill-group-label">{t.copy.products_2}</div>
            {data.products
              .filter((p) =>
                selection?.productId
                  ? p.id === selection.productId
                  : p.isActive && p.stockQty <= p.lowStockThreshold,
              )
              .map((p) => (
                <div className="drill-row" key={p.id}>
                  <div>
                    <strong>{p.name}</strong>
                    <p>{p.sku}</p>
                  </div>
                  <Badge tone="amber">
                    {p.stockQty} {p.unit}
                  </Badge>
                  <EditButton
                    label={`Edit ${p.name}`}
                    onClick={() => {
                      onClose();
                      openEditor('product', p.id);
                    }}
                  />
                </div>
              ))}
          </>
        )}
        {((showInvoices &&
          !invoices.length &&
          !showExpenses &&
          !returns.length &&
          !discounts.length) ||
          (showExpenses && !expenses.length && !showInvoices)) && (
          <Empty title={t.copy.no_records_in_this_period} />
        )}
      </div>
    </Modal>
  );
}
