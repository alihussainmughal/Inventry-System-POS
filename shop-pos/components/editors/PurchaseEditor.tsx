'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Input, Button } from '@/components/ui';
import { SearchPicker } from '@/components/shared/search-picker';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { purchaseSchema, type PurchaseForm } from '@/lib/validators';
import { purchasePreview } from '@/lib/calc/summaries';
import { savePurchase, deletePurchase } from '@/lib/services/purchases';
import { closeEditor } from '@/lib/editor-registry';
import { dateKey, shopDate } from '@/lib/dates';
import { formatPKR } from '@/lib/money';
import { useProducts } from '@/lib/hooks/use-records';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
import type { Purchase, PurchaseLine } from '@/lib/types';
export function PurchaseEditor({ record }: { record?: Purchase }) {
  const [initialVersion] = useState(record?.updatedAt);
  const { records, loading: productsLoading, error: productsError } = useProducts();
  const {
    control,
    register,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: record || {
      date: new Date(),
      supplierName: '',
      lines: [],
      paidAmount: 0,
      addToInventory: true,
      note: '',
    },
  });
  const value = useWatch({ control }) as PurchaseForm;
  const total = purchasePreview(value.lines);
  const update = (index: number, patch: Partial<PurchaseLine>) =>
    setValue(
      'lines',
      value.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)),
    );
  function addProduct(id: string) {
    const product = records.find((p) => p.id === id);
    if (!product) return;
    const existing = value.lines.findIndex((line) => line.productId === id);
    if (existing >= 0) {
      update(existing, { qty: Math.round((value.lines[existing].qty + 1) * 1000) / 1000 });
      return;
    }
    const line: PurchaseLine = {
      productId: id,
      name: product.name,
      qty: 1,
      unitCost: product.purchasePrice,
      lineTotal: product.purchasePrice,
    };
    const blank = value.lines.findIndex(
      (line) => !line.productId && !line.name.trim() && line.unitCost === 0,
    );
    setValue(
      'lines',
      blank >= 0 ? value.lines.map((old, i) => (i === blank ? line : old)) : [...value.lines, line],
    );
  }
  return (
    <EditorFrame
      title={t.copy.stock_purchases_are_inventory_not_operating_expenses}
      id={record?.id}
      busy={isSubmitting}
      onDelete={record ? () => deletePurchase(record.id) : undefined}
      deleteText={`${record?.addToInventory ? 'Received stock will be removed, even if that takes stock below zero. Latest purchase costs will be restored. ' : ''}Supplier outstanding will be reduced by ${formatPKR((record?.total || 0) - (record?.paidAmount || 0))}.`}
    >
      <form
        id="entity-form"
        className="form-stack"
        onSubmit={handleSubmit(async (values) => {
          try {
            await savePurchase(values, record?.id, undefined, initialVersion);
            toast.success(t.saved);
            closeEditor();
          } catch (error) {
            setError('root', { message: message(error) });
          }
        })}
      >
        <div className="form-grid">
          <Field label={t.copy.date}>
            <Input
              type="date"
              value={dateKey(value.date)}
              onChange={(e) => e.target.value && setValue('date', shopDate(e.target.value))}
            />
          </Field>
          <Field label={t.copy.supplier_name} error={errors.supplierName?.message}>
            <Input {...register('supplierName')} />
          </Field>
        </div>
        <label className="check-label">
          <input type="checkbox" {...register('addToInventory')} />
          {t.copy.add_linked_product_quantities_to_inventory}
        </label>
        <div className="purchase-search">
          <div className="field-title">Search and add a product</div>
          <SearchPicker
            label="Search purchase products by name or SKU"
            loading={productsLoading}
            options={records
              .filter((p) => p.isActive)
              .map((p) => ({
                id: p.id,
                label: p.name,
                detail: `${p.sku} · Cost ${formatPKR(p.purchasePrice)}`,
                searchText: `${p.name} ${p.sku} ${p.category}`,
              }))}
            onSelect={addProduct}
            emptyText="No matching products. Try another name or SKU, or add a free-text item."
          />
          <p className="muted">
            Click a result or press Enter to add. Adding it again increases the quantity.
          </p>
          {productsError && (
            <p className="error-banner" role="alert">
              {productsError}
            </p>
          )}
        </div>
        <div className="purchase-lines-table">
          <div className="purchase-column-labels">
            <span>Product / description</span>
            <span>Qty</span>
            <span>Unit cost</span>
            <span>Total</span>
            <span />
          </div>
          {!value.lines.length && (
            <p className="purchase-empty">Search above to add products, or add a free-text item.</p>
          )}
          {value.lines.map((line, index) => (
            <div className="purchase-entry-row" key={index}>
              <div className="purchase-item-cell">
                {line.productId && (
                  <small className="purchase-item-sku">
                    {records.find((p) => p.id === line.productId)?.sku || 'Linked product'}
                  </small>
                )}
                <Input
                  aria-label={`Description for purchase line ${index + 1}`}
                  placeholder="Item description"
                  value={line.name}
                  onChange={(e) => update(index, { name: e.target.value })}
                />
              </div>
              <Input
                aria-label={`Quantity for purchase line ${index + 1}`}
                type="number"
                min="0.001"
                step="0.001"
                value={line.qty}
                onChange={(e) => update(index, { qty: Number(e.target.value) })}
              />
              <MoneyInput
                label={`Unit cost for purchase line ${index + 1}`}
                value={line.unitCost}
                onChange={(v) => update(index, { unitCost: v })}
              />
              <strong className="money">{formatPKR(Math.round(line.qty * line.unitCost))}</strong>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove purchase line ${index + 1}`}
                onClick={() =>
                  setValue(
                    'lines',
                    value.lines.filter((_, i) => i !== index),
                  )
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            setValue('lines', [
              ...value.lines,
              { productId: null, name: '', qty: 1, unitCost: 0, lineTotal: 0 },
            ])
          }
        >
          <Plus size={14} />
          Add free-text item
        </Button>
        <div className="invoice-totals">
          <div className="grand-total">
            <span>{t.copy.purchase_total}</span>
            <strong>{formatPKR(total)}</strong>
          </div>
        </div>
        <Field label={t.copy.amount_paid} error={errors.paidAmount?.message}>
          <MoneyInput value={value.paidAmount} onChange={(v) => setValue('paidAmount', v)} />
        </Field>
        <div className="change-row">
          <span>{t.copy.supplier_outstanding}</span>
          <strong className="text-red">{formatPKR(total - value.paidAmount)}</strong>
        </div>
        <Field label={t.copy.note}>
          <textarea className="input" {...register('note')} />
        </Field>
        {Object.keys(errors).length > 0 && (
          <p className="error-banner">
            {errors.root?.message ||
              'Check the supplier, items, positive quantities and non-negative amounts.'}
          </p>
        )}
      </form>
    </EditorFrame>
  );
}
