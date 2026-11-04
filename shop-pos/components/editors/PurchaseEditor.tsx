'use client';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Input, Select, Button } from '@/components/ui';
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
  const { records } = useProducts();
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
        <Field label={t.copy.add_an_inventory_product}>
          <Select
            value=""
            onChange={(e) => {
              const p = records.find((p) => p.id === e.target.value);
              if (p)
                setValue('lines', [
                  ...value.lines,
                  {
                    productId: p.id,
                    name: p.name,
                    qty: 1,
                    unitCost: p.purchasePrice,
                    lineTotal: p.purchasePrice,
                  },
                ]);
            }}
          >
            <option value="">{t.copy.choose_product}</option>
            {records.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {t.copy.symbol}
                {p.sku}
              </option>
            ))}
          </Select>
        </Field>
        {value.lines.map((line, index) => (
          <div className="purchase-line" key={index}>
            <div className="purchase-line-header">
              <Field label={line.productId ? 'Linked product name' : 'Item description'}>
                <Input
                  value={line.name}
                  onChange={(e) => update(index, { name: e.target.value })}
                />
              </Field>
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
            <div className="form-grid">
              <Field label={t.copy.quantity}>
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={line.qty}
                  onChange={(e) => update(index, { qty: Number(e.target.value) })}
                />
              </Field>
              <Field label={t.copy.unit_cost}>
                <MoneyInput
                  value={line.unitCost}
                  onChange={(v) => update(index, { unitCost: v })}
                />
              </Field>
            </div>
            <div className="purchase-line-total">
              <span>
                {line.productId
                  ? 'Updates inventory when enabled'
                  : 'Untracked item · no stock changes'}
              </span>
              <strong>{formatPKR(Math.round(line.qty * line.unitCost))}</strong>
            </div>
          </div>
        ))}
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
          {t.copy.add_a_free_text_item}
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
