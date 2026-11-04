'use client';
import { t } from '@/lib/i18n';
import { useState } from 'react';
import { History, ArrowUpRight } from 'lucide-react';
import {
  PageHeading,
  Select,
  Input,
  Badge,
  SearchInput,
  Button,
  Empty,
  Skeleton,
} from '@/components/ui';
import { useRecords, useDebounced } from '@/lib/hooks/use-records';
import { displayDate, periodRange } from '@/lib/dates';
import { openEditor } from '@/lib/editor-registry';
import type { EntityType } from '@/lib/types';
import { LoadError } from './record-utils';
export const editorType: Record<string, EntityType> = {
  product: 'product',
  products: 'product',
  invoice: 'invoice',
  invoices: 'invoice',
  customer: 'customer',
  customers: 'customer',
  ledger: 'ledger',
  ledgerEntries: 'ledger',
  expense: 'expense',
  expenses: 'expense',
  purchase: 'purchase',
  purchases: 'purchase',
};
export function ActivityPage() {
  const [count, setCount] = useState(100);
  const [entity, setEntity] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const term = useDebounced(search).toLowerCase();
  const { records, loading, error } = useRecords('auditLogs', {
    limit: count,
    ...(from ? { start: periodRange(from, 'day').start } : {}),
    ...(to ? { end: periodRange(to, 'day').end } : {}),
  });
  const filtered = records.filter(
    (l) =>
      (entity === 'all' || l.entityType === entity || editorType[l.entityType] === entity) &&
      `${l.summary} ${l.actorEmail} ${l.entityId}`.toLowerCase().includes(term),
  );
  return (
    <>
      <PageHeading
        eyebrow={t.copy.a_clear_paper_trail}
        title={t.copy.activity_log}
        description={t.copy.every_change_with_who_made_it_and_exactly_what_changed}
        action={
          <Badge>
            <History size={11} />
            {t.copy.append_only_history}
          </Badge>
        }
      />
      <LoadError error={error} />
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={t.copy.search_activity_or_record_id}
          />
          <Select
            aria-label={t.copy.activity_entity}
            value={entity}
            onChange={(e) => setEntity(e.target.value)}
          >
            <option value="all">{t.copy.all_records}</option>
            {[
              'product',
              'invoice',
              'customer',
              'ledger',
              'expense',
              'purchase',
              'settings',
              'backup',
            ].map((type) => (
              <option key={type}>{type}</option>
            ))}
          </Select>
          <label className="date-label">
            {t.copy.from}
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="date-label">
            {t.copy.to}
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        {loading ? (
          <Skeleton />
        ) : filtered.length ? (
          <div className="activity-list">
            {filtered.map((log) => (
              <details key={log.id} className="activity-item">
                <summary>
                  <span className={`activity-dot ${log.action}`} />
                  <div>
                    <strong>{log.summary}</strong>
                    <p>
                      {displayDate(log.at, 'dd MMM yyyy, HH:mm:ss')}
                      {t.copy.symbol}
                      {log.actorEmail}
                      {t.copy.symbol}
                      {log.entityType}
                    </p>
                  </div>
                  <Badge
                    tone={
                      log.action === 'delete' ? 'red' : log.action === 'create' ? 'green' : 'blue'
                    }
                  >
                    {log.action}
                  </Badge>
                </summary>
                <div className="activity-detail">
                  {editorType[log.entityType] && log.action !== 'delete' && (
                    <Button
                      variant="secondary"
                      onClick={() => openEditor(editorType[log.entityType], log.entityId)}
                    >
                      {t.copy.edit_current_record}
                      <ArrowUpRight size={13} />
                    </Button>
                  )}
                  <div className="json-diff">
                    <div>
                      <h3>{t.copy.before_2}</h3>
                      <pre>{JSON.stringify(log.before, null, 2)}</pre>
                    </div>
                    <div>
                      <h3>{t.copy.after_2}</h3>
                      <pre>{JSON.stringify(log.after, null, 2)}</pre>
                    </div>
                  </div>
                  <small className="muted">
                    {t.copy.record_id}
                    {log.entityId}
                    {t.copy.actor_id}
                    {log.actorId}
                  </small>
                </div>
              </details>
            ))}
          </div>
        ) : (
          <Empty
            title={t.copy.no_activity_found}
            text="Saved changes will appear here with before-and-after snapshots."
          />
        )}
        <div className="table-footer">
          <span>
            {filtered.length}
            {t.copy.matching_entries}
          </span>
          {records.length >= count && (
            <Button variant="secondary" onClick={() => setCount((v) => v + 100)}>
              {t.copy.load_older_activity}
            </Button>
          )}
        </div>
      </section>
    </>
  );
}
