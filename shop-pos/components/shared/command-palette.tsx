'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { Search, ArrowUpRight, Pencil, Plus } from 'lucide-react';
import { Modal } from '@/components/ui';
import { useRecords, useDebounced, useShop } from '@/lib/hooks/use-records';
import { searchInvoiceNumber } from '@/lib/services/search';
import { openEditor } from '@/lib/editor-registry';
import { t } from '@/lib/i18n';
import { formatPKR } from '@/lib/money';
import type { EntityType, Invoice } from '@/lib/types';
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [count, setCount] = useState(100);
  const [matches, setMatches] = useState<Invoice[]>([]);
  const term = useDebounced(search);
  const router = useRouter();
  const shop = useShop();
  const products = useRecords('products', { enabled: open }),
    customers = useRecords('customers', { enabled: open }),
    invoices = useRecords('invoices', { limit: count, enabled: open }),
    expenses = useRecords('expenses', { limit: count, enabled: open }),
    purchases = useRecords('purchases', { limit: count, enabled: open }),
    ledger = useRecords('ledgerEntries', { limit: count, enabled: open });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!open || !term.trim()) return;
    let active = true;
    searchInvoiceNumber(term, shop.invoicePrefix)
      .then((records) => {
        if (active) setMatches(records);
      })
      .catch(() => {
        if (active) setMatches([]);
      });
    return () => {
      active = false;
    };
  }, [open, term, shop.invoicePrefix]);
  const groups: {
    label: string;
    type: EntityType;
    items: { id: string; label: string; detail: string }[];
  }[] = [
    {
      label: t.copy.products_2,
      type: 'product',
      items: products.records.map((p) => ({
        id: p.id,
        label: p.name,
        detail: `${p.sku} · ${formatPKR(p.salePrice)}`,
      })),
    },
    {
      label: t.copy.customers,
      type: 'customer',
      items: customers.records.map((c) => ({
        id: c.id,
        label: c.name,
        detail: `${c.phone} · ${formatPKR(c.balance)}`,
      })),
    },
    {
      label: t.copy.invoices,
      type: 'invoice',
      items: [...new Map([...invoices.records, ...matches].map((i) => [i.id, i])).values()].map(
        (i) => ({
          id: i.id,
          label: i.invoiceNo,
          detail: `${i.customerName} · ${formatPKR(i.total)}`,
        }),
      ),
    },
    {
      label: t.copy.expenses_2,
      type: 'expense',
      items: expenses.records.map((e) => ({
        id: e.id,
        label: e.description,
        detail: `${e.category} · ${formatPKR(e.amount)}`,
      })),
    },
    {
      label: t.copy.purchases_2,
      type: 'purchase',
      items: purchases.records.map((p) => ({
        id: p.id,
        label: p.supplierName,
        detail: `${p.lines.map((l) => l.name).join(', ')} · ${formatPKR(p.total)}`,
      })),
    },
    {
      label: t.copy.payments_ledger,
      type: 'ledger',
      items: ledger.records.map((l) => ({
        id: l.id,
        label: `${customers.records.find((c) => c.id === l.customerId)?.name || 'Customer'} · ${l.note || l.type}`,
        detail: `${l.type} · ${formatPKR(l.credit || l.debit)}`,
      })),
    },
  ];
  return (
    <>
      <button
        aria-label="Search all records (Ctrl or Command K)"
        className="global-search"
        onClick={() => setOpen(true)}
      >
        <Search size={17} />
        <span>{t.search}</span>
        <kbd>{t.copy.k}</kbd>
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t.copy.quick_search}
        description={t.copy.search_products_customers_invoices_payments_expenses_and_purchase}
      >
        <Command>
          <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={t.copy.invoice_name_phone_sku_or_description}
            aria-label={t.copy.search_all_records}
          />
          <Command.List>
            <Command.Empty>
              {t.copy.no_results_load_more_historical_records_below_or_try_an_invoice_n}
            </Command.Empty>
            <Command.Group heading="Go to">
              {[
                ['Overview', '/'],
                ['Point of sale', '/pos'],
                ['Inventory', '/inventory'],
                ['Invoices', '/invoices'],
                ['Customers', '/customers'],
                ['Expenses & purchases', '/expenses'],
                ['Reports', '/reports'],
                ['Activity log', '/activity'],
                ['Settings', '/settings'],
              ].map(([label, url]) => (
                <Command.Item
                  key={url}
                  value={`Go to ${label}`}
                  onSelect={() => {
                    router.push(url);
                    setOpen(false);
                  }}
                >
                  {label}
                  <ArrowUpRight size={13} />
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group heading="Create">
              {(['product', 'customer', 'invoice', 'expense', 'purchase', 'ledger'] as const).map(
                (type) => (
                  <Command.Item
                    key={type}
                    value={`Add new ${type}`}
                    onSelect={() => {
                      setOpen(false);
                      openEditor(type);
                    }}
                  >
                    {t.copy.new}
                    {type === 'ledger' ? 'payment / ledger entry' : type}
                    <Plus size={13} />
                  </Command.Item>
                ),
              )}
            </Command.Group>
            {groups.map((group) => (
              <Command.Group key={group.type} heading={group.label}>
                {group.items.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${group.type} ${item.label} ${item.detail} ${item.id}`}
                    onSelect={() => {
                      setOpen(false);
                      openEditor(group.type, item.id);
                    }}
                  >
                    <div>
                      <strong>{item.label}</strong>
                      <small className="command-detail">{item.detail}</small>
                    </div>
                    <Pencil size={13} />
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
        <div className="command-footer">
          <span>
            {t.copy.recent}
            {count}
            {t.copy.financial_records_all_products_and_customers_invoice_search_cover}
          </span>
          <button onClick={() => setCount((v) => v + 200)}>{t.copy.load_older_records}</button>
        </div>
      </Modal>
    </>
  );
}
