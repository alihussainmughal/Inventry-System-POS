'use client';
import { useEditor, closeEditor } from '@/lib/editor-registry';
import { Modal } from '@/components/ui';
export function GlobalEditorHost() { const request = useEditor(); return <Modal open={Boolean(request)} onOpenChange={open => !open && closeEditor()} title="Record editor" drawer><p className="muted">Select a record to edit.</p></Modal>; }
