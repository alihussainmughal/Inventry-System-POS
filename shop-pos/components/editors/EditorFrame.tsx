'use client';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button, Modal, Empty } from '@/components/ui';
import { closeEditor } from '@/lib/editor-registry';
import { useRecords } from '@/lib/hooks/use-records';
import { displayDate } from '@/lib/dates';
import { message } from '@/lib/utils';
import { t } from '@/lib/i18n';
export function AuditHistory({ id }: { id: string }) {
  const { records, loading, error } = useRecords('auditLogs', { entityId: id, limit: 100 });
  if (error) return <p className="error-banner">{error}</p>;
  if (loading) return <p>{t.copy.loading_history}</p>;
  return records.length ? (
    <div>
      {records.map((log) => (
        <details key={log.id} className="history-entry">
          <summary>
            <strong>{log.summary}</strong>
            <small>
              {displayDate(log.at, 'dd MMM yyyy, HH:mm')}
              {t.copy.symbol}
              {log.actorEmail}
            </small>
          </summary>
          <div className="json-diff">
            <div>
              <small>{t.copy.before}</small>
              <pre>{JSON.stringify(log.before, null, 2)}</pre>
            </div>
            <div>
              <small>{t.copy.after}</small>
              <pre>{JSON.stringify(log.after, null, 2)}</pre>
            </div>
          </div>
        </details>
      ))}
    </div>
  ) : (
    <Empty title={t.copy.no_edits_yet} text="Every saved change will be recorded here." />
  );
}
export function EditorFrame({
  title,
  id,
  children,
  busy,
  onDelete,
  deleteText,
  deleteLabel = 'Delete',
  formId = 'entity-form',
}: {
  title: string;
  id?: string;
  children: ReactNode;
  busy?: boolean;
  onDelete?: () => Promise<unknown>;
  deleteText?: string;
  deleteLabel?: string;
  formId?: string;
}) {
  const [tab, setTab] = useState('details');
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <div className="editor-title-note">{title}</div>
      <div className="tabs">
        <button className={tab === 'details' ? 'active' : ''} onClick={() => setTab('details')}>
          {t.details}
        </button>
        {id && (
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
            {t.history}
          </button>
        )}
      </div>
      <div className="editor-body">
        <div hidden={tab !== 'details'}>{children}</div>
        {tab === 'history' && id && <AuditHistory id={id} />}
      </div>
      <div className="editor-footer">
        {id && onDelete && (
          <Button variant="danger" disabled={busy || deleting} onClick={() => setConfirm(true)}>
            {deleteLabel}
          </Button>
        )}
        <div className="spacer" />
        <Button variant="secondary" onClick={closeEditor} disabled={busy || deleting}>
          {t.cancel}
        </Button>
        {tab === 'details' && (
          <Button type="submit" form={formId} disabled={busy || deleting}>
            {busy ? 'Saving…' : t.save}
          </Button>
        )}
      </div>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title={`${deleteLabel} this record?`}
        description={deleteText || 'This change will be recorded in the audit log.'}
      >
        <p className="confirm-copy">{deleteText}</p>
        <div className="confirm-actions">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            {t.copy.keep_record}
          </Button>
          <Button
            variant="danger"
            disabled={deleting}
            onClick={async () => {
              try {
                setDeleting(true);
                await onDelete?.();
                toast.success(t.deleted);
                closeEditor();
              } catch (error) {
                toast.error(message(error));
              } finally {
                setDeleting(false);
              }
            }}
          >
            {deleting ? 'Applying…' : deleteLabel}
          </Button>
        </div>
      </Modal>
    </>
  );
}
