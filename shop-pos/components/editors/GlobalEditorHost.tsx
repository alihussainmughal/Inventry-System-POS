'use client';
import { useEditor,closeEditor } from '@/lib/editor-registry';
import { useRecord } from '@/lib/hooks/use-records';
import { Modal,Skeleton } from '@/components/ui';
import { ProductEditor } from './ProductEditor';
import type { EditorRequest } from '@/lib/editor-registry';
function Content({request}:{request:EditorRequest}){const {record,loading,error}=useRecord('products',request.id);if(request.id&&loading)return <Skeleton/>;if(error)return <p className="error-banner">{error}</p>;if(request.id&&!record)return <p className="editor-body">This record no longer exists.</p>;return request.type==='product'?<ProductEditor record={record||undefined}/>:<div className="editor-body">Editor loading…</div>;}
export function GlobalEditorHost(){const request=useEditor();return <Modal open={Boolean(request)} onOpenChange={open=>!open&&closeEditor()} title={request?`${request.id?'Edit':'New'} ${request.type==='ledger'?'ledger entry':request.type}`:'Editor'} drawer>{request&&<Content key={`${request.type}-${request.id||'new'}`} request={request}/>}</Modal>;}
