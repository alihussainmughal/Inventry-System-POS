'use client';
import { BillDiscountFields } from './sale-adjustments';
import { dateKey, shopDate } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Pause, ShoppingBag, ArrowRight, Clock3, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Field, Badge, Empty, Modal, Skeleton } from '@/components/ui';
import { SearchPicker } from '@/components/shared/search-picker';
import { useProducts, useShop } from '@/lib/hooks/use-records';
import { CartLines, CustomerPicker, PaymentFields, productLine } from './invoice-fields';
import { Receipt } from './receipt';
import { SaleDetails } from './sale-details';
import { NEW_SALE_EVENT } from '@/lib/pos-events';
import { formatPKR } from '@/lib/money';
import { invoicePreview } from '@/lib/calc/summaries';
import { quantities } from '@/lib/calc/stock';
import { saveInvoice } from '@/lib/services/invoices';
import { invoiceSchema, type InvoiceForm } from '@/lib/validators';
import type { Product } from '@/lib/types';
import { message } from '@/lib/utils';
import { openEditor } from '@/lib/editor-registry';
import { useAuth } from '@/components/shared/auth-provider';
const newSale = (): InvoiceForm => ({
  date: new Date(),
  customerId: null,
  customerName: 'Walk-in customer',
  lines: [],
  paymentMode: 'cash',
  amountPaid: 0,
  raastRef: '',
  note: '',
  carNumber: '',
  mileage: null,
});
interface Held {
  id: string;
  name: string;
  cart: InvoiceForm;
}
export function PosPage() {
  const { records, loading, error } = useProducts();
  const shop = useShop();
  const { user } = useAuth();
  const [cart, setCart] = useState<InvoiceForm>(newSale);
  const [busy, setBusy] = useState(false);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [held, setHeld] = useState<Held[]>([]);
  const [showHeld, setShowHeld] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [tendered, setTendered] = useState(false);
  const [saleKey, setSaleKey] = useState(0);
  const cartFormRef = useRef<HTMLFormElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const storageKey = `motorco-held-${user?.uid}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Held[];
        const valid = parsed.map((h) => ({
          ...h,
          cart: invoiceSchema
            .extend({ lines: invoiceSchema.shape.lines.element.array().max(60) })
            .parse({ ...h.cart, date: new Date(h.cart.date) }),
        }));
        queueMicrotask(() => setHeld(valid));
      }
    } catch {
      toast.error('Could not restore held carts. Stored data was invalid.');
    }
  }, [storageKey]);
  const updateHeld = (next: Held[]) => {
    localStorage.setItem(storageKey, JSON.stringify(next));
    setHeld(next);
  };
  const active = records.filter((p) => p.isActive);
  const { subtotal, total, error: totalsError } = invoicePreview(cart.lines, cart);
  const effectiveCart = useMemo(
    () => ({
      ...cart,
      amountPaid: !tendered && cart.paymentMode !== 'credit' ? total : cart.amountPaid,
    }),
    [cart, tendered, total],
  );
  const startNewSale = useCallback(() => {
    if (busy) {
      toast.info('Please wait for this sale to finish saving.');
      return;
    }
    if (
      !receiptId &&
      (cart.lines.length || cart.customerId || cart.carNumber || cart.mileage != null || cart.note)
    ) {
      const next = [
        ...held,
        { id: crypto.randomUUID(), name: cart.customerName, cart: effectiveCart },
      ];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        toast.error('Could not hold the current sale. Your cart is still open.');
        return;
      }
      setHeld(next);
      toast.success('Current sale moved to Held carts.');
    }
    setCart(newSale());
    setTendered(false);
    setReceiptId(null);
    setSaveError('');
    setShowHeld(false);
    setSaleKey((key) => key + 1);
  }, [busy, receiptId, cart, held, effectiveCart, storageKey]);
  useEffect(() => {
    window.addEventListener(NEW_SALE_EVENT, startNewSale);
    return () => window.removeEventListener(NEW_SALE_EVENT, startNewSale);
  }, [startNewSale]);
  const checkout = useCallback(async () => {
    if (busy || !cartFormRef.current?.reportValidity()) return;
    try {
      setBusy(true);
      setSaveError('');
      const invoice = await saveInvoice(effectiveCart);
      setReceiptId(invoice.id);
      toast.success(`Invoice ${invoice.invoiceNo} saved.`);
    } catch (error) {
      setSaveError(message(error));
    } finally {
      setBusy(false);
    }
  }, [busy, effectiveCart]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus({ preventScroll: true });
      }
      if (e.key === 'F9' && !receiptId) {
        e.preventDefault();
        void checkout();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [checkout, receiptId]);
  function add(p: Product) {
    if (busy) return;
    if (cart.lines.length >= 60 && !cart.lines.some((line) => line.productId === p.id)) {
      toast.error('Use up to 60 different products per invoice.');
      return;
    }
    setCart((old) => {
      const index = old.lines.findIndex((l) => l.productId === p.id);
      return {
        ...old,
        lines:
          index < 0
            ? [...old.lines, productLine(p)]
            : old.lines.map((l, i) => (i === index ? { ...l, qty: l.qty + 1 } : l)),
      };
    });
    searchRef.current?.focus({ preventScroll: true });
  }
  const needed = quantities(cart.lines);
  const shortages = records.filter((p) => (needed[p.id] || 0) > p.stockQty && needed[p.id]);
  if (receiptId) return <Receipt id={receiptId} onNew={startNewSale} />;
  return (
    <>
      <div className="pos-layout pos-search-layout" key={saleKey}>
        <form
          ref={cartFormRef}
          className="cart panel"
          onSubmit={(event) => {
            event.preventDefault();
            void checkout();
          }}
        >
          <div className="panel-header pos-sale-header">
            <h1>
              <ShoppingBag size={17} />
              Current sale <span className="count-pill">{cart.lines.length}</span>
            </h1>
            <div className="heading-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowHeld(true)}
                disabled={busy}
              >
                <Clock3 size={14} />
                Held carts <Badge>{held.length}</Badge>
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy || !cart.lines.length}
                onClick={() => {
                  try {
                    updateHeld([
                      ...held,
                      { id: crypto.randomUUID(), name: cart.customerName, cart: effectiveCart },
                    ]);
                    setCart(newSale());
                    setTendered(false);
                    setSaveError('');
                    setSaleKey((key) => key + 1);
                    toast.success('Cart held. Resume it any time.');
                  } catch {
                    toast.error('Could not hold the current sale. Your cart is still open.');
                  }
                }}
              >
                <Pause size={14} />
                Hold
              </Button>
            </div>
          </div>
          <div className="pos-sale-scroll">
            <div className="pos-sale-meta">
              <div className="sale-customer-row">
                <Field label="Sale date">
                  <Input
                    type="date"
                    required
                    value={dateKey(cart.date)}
                    onChange={(event) => {
                      if (event.target.value)
                        setCart((v) => ({ ...v, date: shopDate(event.target.value) }));
                    }}
                  />
                </Field>
                <CustomerPicker
                  value={cart.customerId}
                  onChange={(id, name) =>
                    setCart((v) => ({ ...v, customerId: id, customerName: name }))
                  }
                />
              </div>
              <SaleDetails
                compact
                value={cart}
                onChange={(patch) => setCart((v) => ({ ...v, ...patch }))}
              />
            </div>
            <div className="pos-sale-columns">
              <section className="pos-sale-items" aria-label="Sale items">
                <div className="pos-product-search">
                  <SearchPicker
                    label="Search product name / SKU or scan barcode"
                    inputRef={searchRef}
                    autoFocus
                    minimumQueryLength={1}
                    loading={loading}
                    emptyText="No matching products. Check the name or SKU."
                    options={active.map((p) => ({
                      id: p.id,
                      label: p.name,
                      searchText: `${p.name} ${p.sku} ${p.category}`,
                      exactMatch: p.sku,
                      detail: `${p.sku} · ${formatPKR(p.salePrice)} · ${p.stockQty} ${p.unit} in stock`,
                    }))}
                    onSelect={(id) => {
                      const product = active.find((p) => p.id === id);
                      if (product) add(product);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => openEditor('product')}
                    aria-label="Add new product"
                  >
                    <Plus size={16} />
                  </Button>
                </div>
                {error && (
                  <p className="error-banner" role="alert">
                    {error}
                  </p>
                )}
                <div className="pos-items-scroll">
                  {loading ? (
                    <Skeleton />
                  ) : cart.lines.length ? (
                    <CartLines
                      compact
                      lines={cart.lines}
                      onChange={(lines) => setCart((v) => ({ ...v, lines }))}
                    />
                  ) : (
                    <Empty
                      title="Search to add an item"
                      text="Type a product name or SKU above, or scan a barcode. Press Enter to add; search again to increase its quantity."
                    />
                  )}
                </div>
              </section>
              <aside className="pos-payment-summary" aria-label="Payment and discounts">
                <BillDiscountFields
                  value={cart}
                  onChange={(patch) => setCart((v) => ({ ...v, ...patch }))}
                />
                <div className="invoice-totals">
                  <div>
                    <span>Subtotal</span>
                    <strong>{formatPKR(subtotal)}</strong>
                  </div>
                  <div>
                    <span>Discount</span>
                    <span>− {formatPKR(subtotal - total)}</span>
                  </div>
                </div>
                <PaymentFields
                  value={effectiveCart}
                  total={total}
                  onChange={(patch) => {
                    if ('paymentMode' in patch) setTendered(false);
                    else if ('amountPaid' in patch) setTendered(true);
                    setCart((v) => ({ ...v, ...patch }));
                  }}
                />
                {totalsError && (
                  <p role="alert" className="error-banner">
                    {totalsError}
                  </p>
                )}
                {shortages.length > 0 && (
                  <div className="warning-banner">
                    {shortages.map((p) => p.name).join(', ')} will fall below zero.
                    {shop.allowNegativeStock
                      ? ' Negative stock is allowed.'
                      : ' Checkout requires more stock.'}
                  </div>
                )}
              </aside>
            </div>
          </div>
          <div className="pos-sale-footer">
            {saveError && (
              <p className="error-banner" role="alert">
                {saveError}
              </p>
            )}
            <div className="pos-footer-total" aria-live="polite">
              <span>Total amount</span>
              <strong>{formatPKR(total)}</strong>
              <small>{cart.lines.length} items · F2 search · F9 checkout</small>
            </div>
            <Button
              className="checkout-button"
              disabled={
                busy ||
                !cart.lines.length ||
                Boolean(totalsError) ||
                (!shop.allowNegativeStock && shortages.length > 0)
              }
              type="submit"
            >
              {busy ? 'Completing sale…' : 'Complete sale'}
              <span>
                {formatPKR(total)} <ArrowRight size={16} />
              </span>
            </Button>
          </div>
        </form>
      </div>
      <Modal
        open={showHeld}
        onOpenChange={setShowHeld}
        title={t.copy.held_carts_2}
        description={t.copy.resume_a_saved_cart_your_current_cart_will_be_held_automatically}
      >
        {held.length ? (
          held.map((h) => (
            <div className="held-row" key={h.id}>
              <div>
                <strong>{h.name}</strong>
                <p>
                  {h.cart.lines.length}
                  {t.copy.items_2}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  let next = held.filter((x) => x.id !== h.id);
                  if (cart.lines.length)
                    next = [
                      ...next,
                      { id: crypto.randomUUID(), name: cart.customerName, cart: effectiveCart },
                    ];
                  updateHeld(next);
                  setCart(h.cart);
                  setSaleKey((key) => key + 1);
                  setTendered(true);
                  setShowHeld(false);
                }}
              >
                {t.copy.resume}
              </Button>
              <button
                className="icon-btn"
                aria-label={`Remove held cart for ${h.name}`}
                onClick={() => updateHeld(held.filter((x) => x.id !== h.id))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        ) : (
          <Empty title={t.copy.no_held_carts} text="Hold a sale to come back to it later." />
        )}
      </Modal>
    </>
  );
}
