'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Field, Input } from '@/components/ui';
import { MoneyInput } from '@/components/shared/record-utils';
import { EditorFrame } from './EditorFrame';
import { productSchema, type ProductForm } from '@/lib/validators';
import type { Product } from '@/lib/types';
import { saveProduct, hideProduct } from '@/lib/services/products';
import { closeEditor } from '@/lib/editor-registry';
import { useShop } from '@/lib/hooks/use-records';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
export function ProductEditor({ record }: { record?: Product }) {
  const [initialVersion] = useState(record?.updatedAt);
  const shop = useShop();
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: record || {
      name: '',
      category: 'Engine parts',
      sku: '',
      purchasePrice: 0,
      salePrice: 0,
      stockQty: 0,
      lowStockThreshold: shop.defaultLowStockThreshold,
      unit: 'pcs',
      isActive: true,
    },
  });
  const values = useWatch({ control });
  return (
    <EditorFrame
      title={
        record
          ? 'Product details · Price edits preserve past invoice snapshots.'
          : 'Add a product to your inventory.'
      }
      id={record?.id}
      busy={isSubmitting}
      onDelete={record ? () => hideProduct(record.id, undefined, initialVersion) : undefined}
      deleteLabel="Delete item"
      deleteText="Delete this item from inventory and POS. Past invoices and stock history are kept. Use Show deleted items and enable Active to restore it."
    >
      <form
        id="entity-form"
        className="form-grid"
        onSubmit={handleSubmit(async (values) => {
          try {
            await saveProduct(values, record?.id, undefined, initialVersion);
            toast.success(t.saved);
            closeEditor();
          } catch (error) {
            setError('root', { message: message(error) });
          }
        })}
      >
        <div className="span-2">
          <Field label={t.copy.product_name} error={errors.name?.message}>
            <Input autoFocus {...register('name')} />
          </Field>
        </div>
        <Field label={t.copy.category} error={errors.category?.message}>
          <Input list="product-categories" {...register('category')} />
          <datalist id="product-categories">
            {[
              'Engine parts',
              'Filters',
              'Lubricants',
              'Brakes',
              'Electrical',
              'Suspension',
              'Accessories',
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
        </Field>
        <Field label={t.copy.part_number_sku} error={errors.sku?.message}>
          <Input {...register('sku')} />
        </Field>
        <Field label={t.copy.purchase_price} error={errors.purchasePrice?.message}>
          <MoneyInput
            value={values.purchasePrice || 0}
            onChange={(v) => setValue('purchasePrice', v)}
          />
        </Field>
        <Field label={t.copy.sale_price} error={errors.salePrice?.message}>
          <MoneyInput value={values.salePrice || 0} onChange={(v) => setValue('salePrice', v)} />
        </Field>
        <Field label={t.copy.stock_quantity} error={errors.stockQty?.message}>
          <Input type="number" step="0.001" {...register('stockQty', { valueAsNumber: true })} />
        </Field>
        <Field label={t.copy.low_stock_threshold} error={errors.lowStockThreshold?.message}>
          <Input
            type="number"
            step="0.001"
            {...register('lowStockThreshold', { valueAsNumber: true })}
          />
        </Field>
        <Field label={t.copy.unit}>
          <Input {...register('unit')} />
        </Field>
        <label className="check-label">
          <input type="checkbox" {...register('isActive')} />
          {t.copy.active_available_for_sale}
        </label>
        {(values.stockQty || 0) < 0 && (
          <div className="warning-banner span-2">
            {t.copy.stock_is_below_zero_review_your_next_supplier_purchase}
          </div>
        )}
        {errors.root && <p className="error-banner span-2">{errors.root.message}</p>}
      </form>
    </EditorFrame>
  );
}
