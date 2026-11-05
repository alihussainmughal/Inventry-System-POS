'use client';
import { Button, Field, Input, Select } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { dateKey, shopDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { calculateReturns, returnProducts } from '@/lib/calc/returns';
import type { InvoiceForm } from '@/lib/validators';
import type { SaleReturn } from '@/lib/types';
export function BillDiscountFields({
  value,
  onChange,
}: {
  value: InvoiceForm;
  onChange: (patch: Partial<InvoiceForm>) => void;
}) {
  return (
    <div className="bill-discount-fields">
      <Field label="Bill discount">
        <Select
          aria-label="Bill discount type"
          value={value.billDiscountType || 'amount'}
          onChange={(e) =>
            onChange({
              billDiscountType: e.target.value as 'amount' | 'percent',
              billDiscountValue: 0,
            })
          }
        >
          <option value="amount">Rs.</option>
          <option value="percent">%</option>
        </Select>
      </Field>
      <Field label={value.billDiscountType === 'percent' ? 'Discount (%)' : 'Discount (Rs.)'}>
        {value.billDiscountType === 'percent' ? (
          <Input
            aria-label="Bill discount percent"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={value.billDiscountValue || 0}
            onChange={(e) => onChange({ billDiscountValue: Number(e.target.value) })}
          />
        ) : (
          <MoneyInput
            label="Bill discount rupees"
            value={value.billDiscountValue || 0}
            onChange={(v) => onChange({ billDiscountValue: v })}
          />
        )}
      </Field>
    </div>
  );
}
export function ReturnFields({
  value,
  onChange,
}: {
  value: InvoiceForm;
  onChange: (patch: Partial<InvoiceForm>) => void;
}) {
  let products: ReturnType<typeof returnProducts> = [],
    computed: ReturnType<typeof calculateReturns> = [],
    error = '';
  try {
    products = returnProducts(value.lines, value);
    computed = calculateReturns(value);
  } catch (e) {
    error = e instanceof Error ? e.message : 'Check return quantities.';
  }
  const returns = value.returns || [];
  const update = (id: string, patch: Partial<SaleReturn>) =>
    onChange({ returns: returns.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  return (
    <section className="return-section">
      <div className="section-heading">
        <div>
          <h3>Item returns</h3>
          <p>Return items to stock. Refund cash or reduce the customer’s balance.</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={!products.length}
          onClick={() =>
            onChange({
              returns: [
                ...returns,
                {
                  id: crypto.randomUUID(),
                  date: new Date(),
                  lines: [],
                  refundAmount: 0,
                  mode: 'cash',
                  note: '',
                },
              ],
            })
          }
        >
          Add return
        </Button>
      </div>
      {returns.map((r, n) => {
        const result = computed.find((c) => c.id === r.id);
        return (
          <div className="return-card" key={r.id}>
            <div className="section-heading">
              <strong>Return {n + 1}</strong>
              <Button
                type="button"
                variant="danger"
                onClick={() => onChange({ returns: returns.filter((x) => x.id !== r.id) })}
              >
                Remove return
              </Button>
            </div>
            <Field label="Return date">
              <Input
                type="date"
                required
                value={dateKey(r.date)}
                onChange={(e) => e.target.value && update(r.id, { date: shopDate(e.target.value) })}
              />
            </Field>
            <div className="return-items">
              {products.map((p) => {
                const line = r.lines.find((l) => l.productId === p.productId);
                const elsewhere = returns
                  .filter((x) => x.id !== r.id)
                  .flatMap((x) => x.lines)
                  .filter((l) => l.productId === p.productId)
                  .reduce((sum, l) => sum + l.qty, 0);
                return (
                  <Field
                    key={p.productId}
                    label={`${p.name} · ${Math.round((p.qty - elsewhere) * 1000) / 1000} available to return`}
                  >
                    <Input
                      aria-label={`Return quantity for ${p.name}`}
                      type="number"
                      min="0"
                      max={p.qty - elsewhere}
                      step="0.001"
                      value={line?.qty || 0}
                      onChange={(e) =>
                        update(r.id, {
                          lines: [
                            ...r.lines.filter((l) => l.productId !== p.productId),
                            ...(Number(e.target.value) > 0
                              ? [{ productId: p.productId, qty: Number(e.target.value) }]
                              : []),
                          ],
                        })
                      }
                    />
                  </Field>
                );
              })}
            </div>
            <div className="form-grid">
              <Field label="Cash / online refund">
                <MoneyInput
                  label={`Refund amount for return ${n + 1}`}
                  value={r.refundAmount}
                  onChange={(v) => update(r.id, { refundAmount: v })}
                />
              </Field>
              <Field label="Refund mode">
                <Select
                  value={r.mode}
                  onChange={(e) => update(r.id, { mode: e.target.value as 'cash' | 'raast' })}
                >
                  <option value="cash">Cash</option>
                  <option value="raast">Raast</option>
                </Select>
              </Field>
            </div>
            {result && (
              <div className="return-summary">
                <span>
                  Return value <strong>{formatPKR(result.total)}</strong>
                </span>
                <span>
                  Balance reduction <strong>{formatPKR(result.balanceReduction)}</strong>
                </span>
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                try {
                  const result = calculateReturns({
                    ...value,
                    customerId: value.customerId || 'preview',
                    returns: returns.map((x) => ({ ...x, refundAmount: 0 })),
                  }).find((x) => x.id === r.id);
                  if (result) update(r.id, { refundAmount: result.total });
                } catch {}
              }}
            >
              Refund full return value
            </Button>
            <Field label="Return reason">
              <Input value={r.note} onChange={(e) => update(r.id, { note: e.target.value })} />
            </Field>
          </div>
        );
      })}
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {!returns.length && <p className="muted">No items returned on this invoice.</p>}
    </section>
  );
}
