'use client';
import { BillDiscountFields } from './sale-adjustments';
import { dateKey, shopDate } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Package,
  Plus,
  Pause,
  ShoppingBag,
  ArrowRight,
  Clock3,
  Trash2,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeading, Button, Input, Field, Badge, Empty, Modal, Skeleton } from '@/components/ui';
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
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All parts');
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
  const categories = ['All parts', ...new Set(active.map((p) => p.category))];
  const visible = active.filter(
    (p) =>
      (category === 'All parts' || p.category === category) &&
      `${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase()),
  );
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
    setSearch('');
    setCategory('All parts');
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
    setSearch('');
    searchRef.current?.focus({ preventScroll: true });
  }
  const needed = quantities(cart.lines);
  const shortages = records.filter((p) => (needed[p.id] || 0) > p.stockQty && needed[p.id]);
  if (receiptId) return <Receipt id={receiptId} onNew={startNewSale} />;
  return (
    <>
      <PageHeading
        eyebrow={t.copy.the_sales_counter}
        title={t.copy.point_of_sale}
        description={t.copy.find_a_part_build_a_cart_and_you_re_ready_to_go}
        action={
          <Button variant="secondary" onClick={() => setShowHeld(true)}>
            <Clock3 size={15} />
            {t.copy.held_carts}
            <Badge>{held.length}</Badge>
          </Button>
        }
      />
      <div className="pos-layout" key={saleKey}>
        <section className="pos-catalog">
          <div className="pos-search">
            <Search size={20} />
            <Input
              ref={searchRef}
              autoFocus
              aria-label={t.copy.scan_barcode_or_search_products}
              placeholder={t.copy.scan_a_barcode_or_search_name_sku}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && visible[0]) {
                  e.preventDefault();
                  add(
                    visible.find((p) => p.sku.toLowerCase() === search.toLowerCase()) || visible[0],
                  );
                }
              }}
            />
            <kbd>{t.copy.f2}</kbd>
          </div>
          <div className="category-chips">
            {categories.map((c) => (
              <button
                className={category === c ? 'selected' : ''}
                onClick={() => setCategory(c)}
                key={c}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="catalog-caption">
            <span>
              {visible.length}
              {t.copy.products_available}
            </span>
            <button onClick={() => openEditor('product')}>
              <Plus size={12} />
              {t.copy.add_product}
            </button>
          </div>
          {error && <p className="error-banner">{error}</p>}
          {loading ? (
            <Skeleton />
          ) : visible.length ? (
            <div className="product-grid">
              {visible.map((p) => (
                <div className="product-card" key={p.id}>
                  <button
                    type="button"
                    className="product-add-surface"
                    aria-label={`Add ${p.name} to cart`}
                    onClick={() => add(p)}
                  />
                  <div className="product-card-top">
                    <span className="part-art">
                      <Package size={30} strokeWidth={1.3} />
                    </span>
                    <span className="add-product" aria-hidden="true">
                      <Plus size={16} />
                    </span>
                  </div>
                  <span className="product-category">{p.category}</span>
                  <h3>{p.name}</h3>
                  <button
                    type="button"
                    className="product-edit-control icon-btn"
                    aria-label={`Edit ${p.name}`}
                    onClick={() => openEditor('product', p.id)}
                  >
                    <Pencil size={12} />
                  </button>
                  <small>{p.sku}</small>
                  <div className="product-card-bottom">
                    <strong>{formatPKR(p.salePrice)}</strong>
                    <span className={p.stockQty <= p.lowStockThreshold ? 'low' : ''}>
                      {p.stockQty}
                      {t.copy.in_stock}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title={t.copy.no_matching_products} text="Try a product name or part number." />
          )}
        </section>
        <form
          ref={cartFormRef}
          className="cart panel"
          onSubmit={(e) => {
            e.preventDefault();
            void checkout();
          }}
        >
          <div className="panel-header">
            <h2>
              <ShoppingBag size={17} />
              {t.copy.current_sale}
              <span className="count-pill">{cart.lines.length}</span>
            </h2>
            <Button
              type="button"
              variant="ghost"
              disabled={!cart.lines.length}
              onClick={() => {
                updateHeld([
                  ...held,
                  { id: crypto.randomUUID(), name: cart.customerName, cart: effectiveCart },
                ]);
                setCart(newSale());
                setTendered(false);
                setSaleKey((key) => key + 1);
                toast.success('Cart held. Resume it any time.');
              }}
            >
              <Pause size={14} />
              {t.copy.hold}
            </Button>
          </div>
          <div className="cart-scroll-body">
            <div className="cart-customer">
              <Field label="Sale date">
                <Input
                  type="date"
                  required
                  value={dateKey(cart.date)}
                  onChange={(e) => {
                    const date = e.target.value;
                    if (date) setCart((v) => ({ ...v, date: shopDate(date) }));
                  }}
                />
              </Field>
              <CustomerPicker
                value={cart.customerId}
                onChange={(id, name) =>
                  setCart((v) => ({ ...v, customerId: id, customerName: name }))
                }
              />
              <SaleDetails
                value={cart}
                onChange={(patch) => setCart((value) => ({ ...value, ...patch }))}
              />
            </div>
            {cart.lines.length ? (
              <CartLines
                lines={cart.lines}
                onChange={(lines) => setCart((v) => ({ ...v, lines }))}
              />
            ) : (
              <Empty
                title={t.copy.your_cart_is_ready}
                text="Add a product from the left to start a sale."
              />
            )}
            <div className="cart-checkout">
              <BillDiscountFields
                value={cart}
                onChange={(patch) => setCart((v) => ({ ...v, ...patch }))}
              />
              {totalsError && (
                <p role="alert" className="error-banner">
                  {totalsError}
                </p>
              )}
              {shortages.length > 0 && (
                <div className="warning-banner">
                  {shortages.map((p) => p.name).join(', ')}
                  {t.copy.will_fall_below_zero}
                  {shop.allowNegativeStock
                    ? ' Negative stock is allowed.'
                    : ' Checkout requires more stock.'}
                </div>
              )}
              <div className="invoice-totals">
                <div>
                  <span>{t.copy.subtotal}</span>
                  <strong>{formatPKR(subtotal)}</strong>
                </div>
                <div>
                  <span>{t.copy.discount}</span>
                  <span>
                    {t.copy.symbol_3}
                    {formatPKR(subtotal - total)}
                  </span>
                </div>
                <div className="grand-total">
                  <span>{t.copy.total}</span>
                  <strong>{formatPKR(total)}</strong>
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
              {saveError && (
                <p className="error-banner" role="alert">
                  {saveError}
                </p>
              )}
              <Button
                className="checkout-button"
                disabled={busy || !cart.lines.length || Boolean(totalsError)}
                type="submit"
              >
                {busy ? 'Completing sale…' : 'Complete sale'}
                <span>
                  {formatPKR(total)} <ArrowRight size={16} />
                </span>
              </Button>
              <div className="checkout-hint">
                {t.copy.f9_to_checkout_all_changes_saved_together}
              </div>
            </div>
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
