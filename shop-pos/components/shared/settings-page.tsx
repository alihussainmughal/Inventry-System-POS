'use client';
import { displayShopName } from '@/lib/brand';
import { useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Download, Upload, RefreshCw, ShieldCheck, Database, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeading, Button, Field, Input, Modal, Badge, Skeleton } from '@/components/ui';
import { useRecord } from '@/lib/hooks/use-records';
import { DEFAULT_SHOP, type Shop } from '@/lib/types';
import { settingsSchema, type SettingsForm } from '@/lib/validators';
import { saveSettings } from '@/lib/services/settings';
import {
  previewMaintenance,
  applyMaintenance,
  type MaintenancePlan,
} from '@/lib/services/maintenance';
import { exportBackup, previewImport, applyImport, type ImportPlan } from '@/lib/services/backup';
import { download, message } from '@/lib/utils';
import { dateKey } from '@/lib/dates';
import { localMode } from '@/lib/local/protocol';
import { emulatorMode } from '@/lib/firebase/client';
import { t } from '@/lib/i18n';
function ShopSettings({ shop }: { shop: Shop }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SettingsForm>({ resolver: zodResolver(settingsSchema), defaultValues: shop });
  return (
    <form
      className="panel settings-form"
      onSubmit={handleSubmit(async (values) => {
        try {
          await saveSettings(values);
          toast.success(t.saved);
        } catch (error) {
          setError('root', { message: message(error) });
        }
      })}
    >
      <div className="panel-header">
        <div>
          <h2>{t.copy.shop_details}</h2>
          <p>{t.copy.these_details_appear_on_your_receipts_and_invoices}</p>
        </div>
        <Badge>{t.copy.pkr_asia_karachi_2}</Badge>
      </div>
      <div className="panel-body form-grid">
        <Field label={t.copy.shop_name} error={errors.shopName?.message}>
          <Input {...register('shopName')} />
        </Field>
        <Field label={t.copy.phone} error={errors.phone?.message}>
          <Input {...register('phone')} />
        </Field>
        <div className="span-2">
          <Field label={t.copy.shop_address} error={errors.address?.message}>
            <Input {...register('address')} />
          </Field>
        </div>
        <Field label={t.copy.invoice_prefix} error={errors.invoicePrefix?.message}>
          <Input {...register('invoicePrefix')} />
        </Field>
        <Field label={t.copy.next_invoice_number} error={errors.nextInvoiceNo?.message}>
          <Input type="number" min="1" {...register('nextInvoiceNo', { valueAsNumber: true })} />
        </Field>
        <div className="span-2">
          <Field label={t.copy.receipt_footer} error={errors.receiptFooter?.message}>
            <textarea className="input" {...register('receiptFooter')} />
          </Field>
        </div>
        <Field
          label={t.copy.default_low_stock_threshold}
          error={errors.defaultLowStockThreshold?.message}
        >
          <Input
            type="number"
            min="0"
            step="0.001"
            {...register('defaultLowStockThreshold', { valueAsNumber: true })}
          />
        </Field>
        <label className="check-label">
          <input type="checkbox" {...register('allowNegativeStock')} />
          {t.copy.allow_selling_below_zero_stock}
        </label>
        <p className="settings-help span-2">
          {t.copy.new_products_use_the_default_threshold_existing_products_retain_t}
        </p>
        {errors.root && <p className="error-banner span-2">{errors.root.message}</p>}
      </div>
      <div className="settings-form-footer">
        <span>
          <ShieldCheck size={13} />
          {t.copy.only_your_admin_account_can_access_this_shop}
        </span>
        <Button type="submit" disabled={isSubmitting}>
          <Save size={14} />
          {isSubmitting ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
    </form>
  );
}
export function SettingsPage() {
  const { record, loading, error } = useRecord('settings', 'shop');
  const [busy, setBusy] = useState('');
  const [review, setReview] = useState<
    { type: 'maintenance'; plan: MaintenancePlan } | { type: 'import'; plan: ImportPlan } | null
  >(null);
  const file = useRef<HTMLInputElement>(null);
  const changes = review?.plan.changes || [];
  async function preview(kind: MaintenancePlan['kind']) {
    try {
      setBusy(kind);
      const plan = await previewMaintenance(kind);
      setReview({ type: 'maintenance', plan });
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <PageHeading
        eyebrow={t.copy.make_it_yours}
        title={t.copy.settings}
        description={t.copy.your_shop_s_details_preferences_and_maintenance_tools}
        action={
          <Badge tone={emulatorMode ? 'amber' : 'green'}>
            {localMode
              ? 'Local PC · SQLite'
              : emulatorMode
                ? 'Local Firebase emulators'
                : 'Firebase production'}
          </Badge>
        }
      />
      {error && <p className="error-banner">{error}</p>}
      {loading ? (
        <Skeleton />
      ) : (
        <ShopSettings
          key={record?.id || 'shop'}
          shop={{
            ...(record || DEFAULT_SHOP),
            shopName: displayShopName((record || DEFAULT_SHOP).shopName),
          }}
        />
      )}
      <section className="panel settings-section">
        <div className="panel-header">
          <div>
            <h2>{t.copy.maintenance_reconciliation}</h2>
            <p>{t.copy.review_exact_changes_before_applying_running_a_repair_twice_gives}</p>
          </div>
          <RefreshCw size={18} className="muted" />
        </div>
        {[
          {
            kind: 'stock',
            title: t.copy.rebuild_stock_from_movements,
            text: t.copy.reconcile_product_quantities_with_the_complete_stock_movement_his,
          },
          {
            kind: 'balances',
            title: t.copy.rebuild_customer_balances_from_ledger,
            text: t.copy.recompute_balances_and_opening_balances_from_debits_and_credits,
          },
          {
            kind: 'totals',
            title: t.copy.recalculate_invoice_totals,
            text: t.copy.repair_invoice_totals_canonical_invoice_ledger_entries_and_custom,
          },
        ].map((item) => (
          <div className="settings-row" key={item.kind}>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
            <Button
              variant="secondary"
              disabled={Boolean(busy)}
              onClick={() => void preview(item.kind as MaintenancePlan['kind'])}
            >
              {busy === item.kind ? 'Reading…' : 'Preview changes'}
              <ArrowRight size={14} />
            </Button>
          </div>
        ))}
      </section>
      <section className="panel settings-section">
        <div className="panel-header">
          <div>
            <h2>{t.copy.backup_restore}</h2>
            <p>{t.copy.keep_a_complete_copy_of_business_records_and_the_audit_trail}</p>
          </div>
          <Database size={18} className="muted" />
        </div>
        <div className="settings-row">
          <div>
            <h3>{t.copy.export_full_json_backup}</h3>
            <p>{t.copy.includes_invoices_products_customers_ledgers_purchases_expenses_a}</p>
          </div>
          <Button
            variant="secondary"
            disabled={Boolean(busy)}
            onClick={async () => {
              try {
                setBusy('export');
                const backup = await exportBackup();
                download(
                  `autozone-backup-${dateKey()}.json`,
                  JSON.stringify(backup, null, 2),
                  'application/json',
                );
                toast.success('Backup exported. Store it somewhere safe.');
              } catch (error) {
                toast.error(message(error));
              } finally {
                setBusy('');
              }
            }}
          >
            <Download size={14} />
            {busy === 'export' ? 'Exporting…' : 'Export backup'}
          </Button>
        </div>
        <div className="settings-row">
          <div>
            <h3>{t.copy.restore_from_a_backup}</h3>
            <p>{t.copy.replaces_business_records_after_validation_and_preview_existing_a}</p>
          </div>
          <Button
            variant="secondary"
            disabled={Boolean(busy)}
            onClick={() => file.current?.click()}
          >
            <Upload size={14} />
            {busy === 'import' ? 'Validating…' : 'Choose JSON file'}
          </Button>
          <input
            type="file"
            accept=".json,application/json"
            hidden
            ref={file}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                setBusy('import');
                if (f.size > 20 * 1024 * 1024)
                  throw new Error(
                    'This backup is too large for in-browser restore. Use a managed migration.',
                  );
                const plan = await previewImport(JSON.parse(await f.text()));
                setReview({ type: 'import', plan });
              } catch (error) {
                toast.error(message(error));
              } finally {
                setBusy('');
                e.target.value = '';
              }
            }}
          />
        </div>
      </section>
      <Modal
        open={Boolean(review)}
        onOpenChange={(open) => !open && !busy && setReview(null)}
        title={review?.type === 'import' ? 'Review backup restore' : 'Review maintenance changes'}
        description={t.copy.nothing_changes_until_you_apply_this_preview_if_new_shop_activity}
      >
        {review?.type === 'import' && (
          <p className="warning-banner">
            {t.copy.this_restores_the_selected_backup_including_deleting_business_rec}
            {review.plan.historicalAuditCount}
            {t.copy.historical_audit_entries_will_also_be_preserved}
          </p>
        )}
        <p className="review-count">
          {changes.length
            ? `${changes.length} records will change.`
            : 'Everything is already consistent. No business changes are needed.'}
        </p>
        <div className="maintenance-diff">
          {changes.map((change) => (
            <details key={`${change.collection}/${change.id}`}>
              <summary>{change.label}</summary>
              <div className="json-diff">
                <div>
                  <small>{t.copy.before}</small>
                  <pre>{JSON.stringify(change.before, null, 2)}</pre>
                </div>
                <div>
                  <small>{t.copy.after}</small>
                  <pre>{JSON.stringify(change.after, null, 2)}</pre>
                </div>
              </div>
            </details>
          ))}
        </div>
        <div className="confirm-actions">
          <Button variant="secondary" onClick={() => setReview(null)} disabled={Boolean(busy)}>
            {t.copy.close_preview}
          </Button>
          {(changes.length > 0 ||
            (review?.type === 'import' && review.plan.historicalAuditCount > 0)) && (
            <Button
              disabled={Boolean(busy)}
              onClick={async () => {
                if (!review) return;
                try {
                  setBusy('apply');
                  const count =
                    review.type === 'import'
                      ? await applyImport(review.plan)
                      : await applyMaintenance(review.plan);
                  toast.success(`${count} records updated. All changes committed together.`);
                  setReview(null);
                } catch (error) {
                  toast.error(message(error));
                } finally {
                  setBusy('');
                }
              }}
            >
              {busy === 'apply'
                ? 'Applying…'
                : review?.type === 'import'
                  ? 'Restore this backup'
                  : 'Apply changes'}
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}
