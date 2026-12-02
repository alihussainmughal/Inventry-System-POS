'use client';
import { useMemo, useState, useRef } from 'react';
import {
  Plus,
  Download,
  Upload,
  Package,
  TriangleAlert,
  Boxes,
  ArrowUpDown,
  Trash2,
} from 'lucide-react';
import Papa from 'papaparse';
import { toast } from 'sonner';
import {
  PageHeading,
  Button,
  SearchInput,
  Select,
  Badge,
  EditButton,
  Empty,
  Skeleton,
  Input,
  Modal,
} from '@/components/ui';
import { Edited, LoadError } from '@/components/shared/record-utils';
import { useProducts, useDebounced } from '@/lib/hooks/use-records';
import { openEditor } from '@/lib/editor-registry';
import { inventoryValue, marginPercent } from '@/lib/calc/summaries';
import { formatPKR, rupees, toPaisa } from '@/lib/money';
import { saveProduct, importProducts, hideProduct } from '@/lib/services/products';
import { categoryValues, normalizeProductText } from '@/lib/calc/products';
import { productSchema, type ProductForm } from '@/lib/validators';
import { download, message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import type { Product } from '@/lib/types';
function InlineValue({
  product,
  field,
}: {
  product: Product;
  field: 'salePrice' | 'purchasePrice' | 'stockQty';
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const money = field !== 'stockQty';
  async function save() {
    try {
      setSaving(true);
      const value = money ? toPaisa(draft) : Number(draft);
      await saveProduct({ ...product, [field]: value }, product.id, undefined, product.updatedAt);
      setEditing(false);
      toast.success(t.saved);
    } catch (error) {
      toast.error(message(error));
    } finally {
      setSaving(false);
    }
  }
  return editing ? (
    <Input
      className="inline-cell-input"
      autoFocus
      disabled={saving}
      aria-label={`Edit ${field} for ${product.name}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setEditing(false);
      }}
    />
  ) : (
    <button
      className="inline-cell"
      onClick={() => {
        setDraft(money ? rupees(product[field]) : String(product[field]));
        setEditing(true);
      }}
      title={t.copy.click_to_edit}
    >
      {money ? (
        formatPKR(product[field])
      ) : (
        <>
          <strong className={product.stockQty <= product.lowStockThreshold ? 'text-red' : ''}>
            {product.stockQty}
          </strong>
          <small> {product.unit}</small>
        </>
      )}
    </button>
  );
}
export function InventoryPage() {
  const { records, loading, error } = useProducts();
  const [search, setSearch] = useState('');
  const term = useDebounced(search).toLowerCase();
  const [category, setCategory] = useState('all');
  const [low, setLow] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [sort, setSort] = useState('name');
  const [count, setCount] = useState(25);
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ProductForm[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const active = records.filter((p) => p.isActive);
  const valuesByCategory = categoryValues(active);
  const lowStock = active.filter((p) => p.stockQty <= p.lowStockThreshold);
  const categories = categoryValues(records).map((group) => group.category);
  const filtered = useMemo(
    () =>
      records
        .filter(
          (p) =>
            (hidden || p.isActive) &&
            (!low || p.stockQty <= p.lowStockThreshold) &&
            (category === 'all' ||
              normalizeProductText(p.category) === normalizeProductText(category)) &&
            `${p.name} ${p.sku}`.toLowerCase().includes(term),
        )
        .sort((a, b) =>
          sort === 'stock'
            ? a.stockQty - b.stockQty
            : sort === 'price'
              ? b.salePrice - a.salePrice
              : a.name.localeCompare(b.name),
        ),
    [records, hidden, low, category, term, sort],
  );
  function exportCsv() {
    download(
      'inventory.csv',
      Papa.unparse(
        filtered.map((p) => ({
          name: p.name,
          category: p.category,
          sku: p.sku,
          purchasePrice: rupees(p.purchasePrice),
          salePrice: rupees(p.salePrice),
          stockQty: p.stockQty,
          lowStockThreshold: p.lowStockThreshold,
          unit: p.unit,
          isActive: p.isActive,
        })),
      ),
      'text/csv',
    );
  }
  return (
    <>
      <PageHeading
        eyebrow={t.copy.products_stock}
        title={t.copy.inventory}
        description={t.copy.the_right_parts_the_right_quantities_ready_for_your_next_sale}
        action={
          <>
            <Button variant="secondary" onClick={exportCsv}>
              <Download size={15} />
              {t.copy.export}
            </Button>
            <Button onClick={() => openEditor('product')}>
              <Plus size={16} />
              {t.copy.add_product}
            </Button>
          </>
        }
      />
      <div className="mini-stats">
        <div>
          <span className="stat-icon blue">
            <Boxes size={19} />
          </span>
          <div>
            <small>{t.copy.active_products}</small>
            <strong>
              {active.length}
              <span>
                {t.copy.across}
                {categories.length}
                {t.copy.categories}
              </span>
            </strong>
          </div>
        </div>
        <div>
          <span className="stat-icon amber">
            <TriangleAlert size={18} />
          </span>
          <div>
            <small>{t.copy.low_stock}</small>
            <strong>
              {lowStock.length}
              <span>{t.copy.need_your_attention}</span>
            </strong>
          </div>
          <button className="stat-link" onClick={() => setLow(!low)}>
            {t.copy.view_items_2}
          </button>
        </div>
        <div>
          <span className="stat-icon green">
            <Package size={19} />
          </span>
          <div>
            <small>
              {category === 'all' ? 'Filtered stock value · cost' : `${category} · stock value`}
            </small>
            <strong>
              {formatPKR(inventoryValue(filtered))}
              <span>{filtered.length} items matching current filters</span>
            </strong>
          </div>
        </div>
      </div>
      <LoadError error={error} />
      <details className="panel category-value-panel">
        <summary>
          Category stock values <span>{valuesByCategory.length} categories · active items</span>
        </summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Items</th>
                <th>Stock at cost</th>
                <th>Stock at sale price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {valuesByCategory.map((group) => (
                <tr key={group.category}>
                  <td>
                    <strong>{group.category}</strong>
                  </td>
                  <td>{group.products}</td>
                  <td>{formatPKR(group.cost)}</td>
                  <td>{formatPKR(group.retail)}</td>
                  <td>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setCategory(group.category);
                        setSearch('');
                        setLow(false);
                        setHidden(false);
                        setCount(25);
                      }}
                    >
                      View items
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>All active stock</th>
                <th>{active.length}</th>
                <th>{formatPKR(valuesByCategory.reduce((sum, group) => sum + group.cost, 0))}</th>
                <th>{formatPKR(valuesByCategory.reduce((sum, group) => sum + group.retail, 0))}</th>
                <th />
              </tr>
            </tfoot>
          </table>
        </div>
      </details>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>
              {t.copy.all_products}
              <span className="count-pill">{filtered.length}</span>
            </h2>
            <p>{t.copy.click_a_price_or_stock_quantity_to_make_a_quick_edit}</p>
          </div>
          <Button variant="ghost" onClick={() => file.current?.click()}>
            <Upload size={14} />
            {t.copy.import_csv}
          </Button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const parsed = Papa.parse<Record<string, string>>(await f.text(), {
                  header: true,
                  skipEmptyLines: true,
                });
                if (parsed.errors.length) throw new Error(parsed.errors[0].message);
                if (parsed.data.length > 100)
                  throw new Error('Import up to 100 products at a time.');
                const rows = parsed.data.map((r, i) => {
                  try {
                    return productSchema.parse({
                      ...r,
                      purchasePrice: toPaisa(r.purchasePrice || '0'),
                      salePrice: toPaisa(r.salePrice || '0'),
                      stockQty: Number(r.stockQty || 0),
                      lowStockThreshold: Number(r.lowStockThreshold || 5),
                      unit: r.unit || 'pcs',
                      isActive: r.isActive !== 'false',
                    });
                  } catch {
                    throw new Error(
                      `Row ${i + 2} is invalid. Use the exported CSV headers and rupee prices.`,
                    );
                  }
                });
                setPreview(rows);
              } catch (error) {
                toast.error(message(error));
              }
              e.target.value = '';
            }}
          />
        </div>
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t.copy.search_product_name_or_sku}
          />
          <Select
            aria-label={t.copy.category}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">{t.copy.all_categories}</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <div className="spacer" />
          <label className="check-label">
            <input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />
            {t.copy.low_stock_only}
          </label>
          <Select
            aria-label={t.copy.sort_products}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="name">{t.copy.name_a_z}</option>
            <option value="stock">{t.copy.lowest_stock}</option>
            <option value="price">{t.copy.highest_price}</option>
          </Select>
        </div>
        {loading ? (
          <Skeleton />
        ) : filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t.copy.product_name}</th>
                  <th>{t.copy.category}</th>
                  <th>{t.copy.purchase_price}</th>
                  <th>{t.copy.sale_price_margin}</th>
                  <th>
                    {t.copy.stock}
                    <ArrowUpDown size={10} className="inline" />
                  </th>
                  <th>{t.copy.status}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, count).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cell-main">
                        <div className="item-icon">
                          <Package size={17} />
                        </div>
                        <div>
                          <button
                            className="record-link"
                            onClick={() => openEditor('product', p.id)}
                          >
                            <strong>{p.name}</strong>
                          </button>
                          <span className="subtext">
                            {p.sku} <Edited record={p} />
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>
                      <InlineValue product={p} field="purchasePrice" />
                    </td>
                    <td>
                      <InlineValue product={p} field="salePrice" />
                      <span className="subtext">
                        {marginPercent(p)}
                        {t.copy.margin}
                      </span>
                    </td>
                    <td>
                      <InlineValue product={p} field="stockQty" />
                    </td>
                    <td>
                      <Badge
                        tone={
                          !p.isActive
                            ? 'neutral'
                            : p.stockQty <= 0
                              ? 'red'
                              : p.stockQty <= p.lowStockThreshold
                                ? 'amber'
                                : 'green'
                        }
                      >
                        {!p.isActive
                          ? 'Deleted'
                          : p.stockQty <= 0
                            ? 'Out of stock'
                            : p.stockQty <= p.lowStockThreshold
                              ? 'Low stock'
                              : 'In stock'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <EditButton
                          label={`Edit ${p.name}`}
                          onClick={() => openEditor('product', p.id)}
                        />
                        {p.isActive && (
                          <button
                            className="icon-btn text-red"
                            aria-label={`Delete ${p.name}`}
                            title="Delete item"
                            onClick={() => {
                              setDeleting(p);
                              setDeleteError('');
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={t.copy.no_products_found}
            text="Try another search or add your first product."
            action={<Button onClick={() => openEditor('product')}>{t.copy.add_product}</Button>}
          />
        )}
        <div className="table-footer">
          <span>
            {t.copy.showing}
            {Math.min(count, filtered.length)}
            {t.copy.of}
            {filtered.length}
            {t.copy.products}
          </span>
          <label className="check-label">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            {t.copy.include_hidden}
          </label>
          {count < filtered.length && (
            <Button variant="secondary" onClick={() => setCount((v) => v + 25)}>
              {t.copy.load_more}
            </Button>
          )}
        </div>
      </section>
      <Modal
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDeleting(null);
        }}
        title="Delete inventory item"
        description="This removes the item from inventory and POS. Past invoices and stock history are kept. You can restore it from Show deleted items."
      >
        <p>
          <strong>{deleting?.name}</strong> · {deleting?.sku}
        </p>
        {deleteError && (
          <p role="alert" className="error-banner">
            {deleteError}
          </p>
        )}
        <div className="confirm-actions">
          <Button variant="secondary" disabled={deleteBusy} onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={deleteBusy}
            onClick={async () => {
              if (!deleting) return;
              setDeleteBusy(true);
              setDeleteError('');
              try {
                await hideProduct(deleting.id, undefined, deleting.updatedAt);
                setDeleting(null);
                toast.success('Item deleted from inventory.');
              } catch (error) {
                setDeleteError(message(error));
              } finally {
                setDeleteBusy(false);
              }
            }}
          >
            {deleteBusy ? 'Deleting…' : 'Delete item'}
          </Button>
        </div>
      </Modal>
      <div className="bottom-hint">
        {t.copy.every_stock_correction_is_recorded_your_past_sales_keep_their_ori}
      </div>
      <Modal
        open={Boolean(preview)}
        onOpenChange={(open) => !open && setPreview(null)}
        title={t.copy.review_csv_import}
        description={t.copy.prices_in_the_csv_are_rupees_each_row_creates_a_new_product}
      >
        <p>
          {preview?.length}
          {t.copy.products_will_be_added_with_opening_stock_movements_and_audit_ent}
        </p>
        <div className="import-preview">
          {preview?.map((r, i) => (
            <div key={i}>
              <strong>{r.name}</strong>
              <span>
                {r.sku}
                {t.copy.symbol}
                {r.stockQty} {r.unit}
                {t.copy.symbol}
                {formatPKR(r.salePrice)}
              </span>
            </div>
          ))}
        </div>
        <div className="confirm-actions">
          <Button variant="secondary" onClick={() => setPreview(null)}>
            {t.copy.cancel}
          </Button>
          <Button
            disabled={importing}
            onClick={async () => {
              try {
                setImporting(true);
                await importProducts(preview || []);
                setPreview(null);
                toast.success(t.saved);
              } catch (error) {
                toast.error(message(error));
              } finally {
                setImporting(false);
              }
            }}
          >
            {t.copy.import_products}
          </Button>
        </div>
      </Modal>
    </>
  );
}
