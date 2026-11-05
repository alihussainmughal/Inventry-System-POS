import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  type Firestore,
  type Transaction,
} from 'firebase/firestore';
import {
  localMode,
  type LocalTransport,
  type LocalTransaction,
  type Constraint,
} from '@/lib/local/protocol';
import { localTransport, localIdentity } from '@/lib/local/client';
import { firestoreConstraints } from '@/lib/local/firestore-query';
import { getClient } from '@/lib/firebase/client';
import { data, fromDoc } from '@/lib/firebase/converters';
import {
  DEFAULT_SHOP,
  type Base,
  type CollectionName,
  type EntityMap,
  type Shop,
} from '@/lib/types';
export interface ServiceContext {
  db: Firestore | null;
  local?: LocalTransport;
  actorId: string;
  actorEmail: string;
}
export function serviceContext(context?: ServiceContext): ServiceContext {
  if (context) return context;
  if (localMode) {
    const user = localIdentity();
    return {
      db: null,
      local: localTransport,
      actorId: user.uid,
      actorEmail: user.email || 'Owner',
    };
  }
  const { db, auth } = getClient();
  if (!auth.currentUser) throw new Error('Sign in to save changes.');
  if (typeof navigator !== 'undefined' && !navigator.onLine)
    throw new Error('Reconnect to save. No accounting changes have been applied.');
  return { db, actorId: auth.currentUser.uid, actorEmail: auth.currentUser.email || 'Admin' };
}
export function newId(db: Firestore | null, kind: CollectionName) {
  return db ? doc(collection(db, kind)).id : crypto.randomUUID();
}
export function stamped<T extends Base>(
  value: Omit<T, keyof Base>,
  id: string,
  now: Date,
  old?: T | null,
): T {
  return { ...value, id, createdAt: old?.createdAt || now, updatedAt: now } as T;
}
export class RevisionChanged extends Error {}
export class UnitOfWork {
  readonly now = new Date();
  readonly cache = new Map<string, Base | null>();
  readonly writes = new Map<string, Base | null>();
  constructor(
    readonly tx: Transaction | null,
    readonly context: ServiceContext,
    readonly localTx?: LocalTransaction,
  ) {}
  async get<K extends CollectionName>(kind: K, id: string): Promise<EntityMap[K] | null> {
    const path = `${kind}/${id}`;
    if (this.writes.has(path)) return this.writes.get(path) as EntityMap[K] | null;
    if (this.cache.has(path)) return this.cache.get(path) as EntityMap[K] | null;
    let result: EntityMap[K] | null;
    if (this.localTx) result = await this.localTx.get(kind, id);
    else {
      const snap = await this.tx!.get(doc(this.context.db!, path));
      result = snap.exists() ? fromDoc<EntityMap[K]>(snap) : null;
    }
    this.cache.set(path, result);
    return result;
  }
  put<K extends CollectionName>(kind: K, id: string, value: EntityMap[K]) {
    this.writes.set(`${kind}/${id}`, value);
  }
  remove(kind: CollectionName, id: string) {
    this.writes.set(`${kind}/${id}`, null);
  }
  audit(
    entityType: string,
    entityId: string,
    before: Base | null,
    after: Base | null,
    summary: string,
  ) {
    const id = newId(this.context.db, 'auditLogs');
    this.put('auditLogs', id, {
      id,
      createdAt: this.now,
      updatedAt: this.now,
      at: this.now,
      actorId: this.context.actorId,
      actorEmail: this.context.actorEmail,
      action: after ? (before ? 'update' : 'create') : 'delete',
      entityType,
      entityId,
      summary,
      before: before ? { ...before } : null,
      after: after ? { ...after } : null,
    });
  }
  async flush() {
    const size = new TextEncoder().encode(JSON.stringify([...this.writes])).byteLength;
    if (size > 6 * 1024 * 1024)
      throw new Error(
        'This operation exceeds the safe transaction payload size. Use a smaller import or a managed migration. No changes applied.',
      );
    if (this.localTx) {
      await this.localTx.commit(
        [...this.writes].map(([path, value]) => {
          const [kind, id] = path.split('/');
          return { kind: kind as CollectionName, id, value };
        }),
      );
      return;
    }
    for (const [path, value] of this.writes) {
      if (value) this.tx!.set(doc(this.context.db!, path), data(value));
      else this.tx!.delete(doc(this.context.db!, path));
    }
  }
}
export async function atomic<T>(
  context: ServiceContext,
  work: (u: UnitOfWork, shop: Shop) => Promise<T>,
  expectedRevision?: number,
) {
  const execute = async (u: UnitOfWork) => {
    const old = await u.get('settings', 'shop');
    const shop = old || DEFAULT_SHOP;
    if (expectedRevision !== undefined && shop.revision !== expectedRevision)
      throw new RevisionChanged('Data changed. Refresh and try again.');
    const result = await work(u, shop);
    const next = await u.get('settings', 'shop');
    u.put('settings', 'shop', {
      ...(next || shop),
      createdAt: old?.createdAt || u.now,
      updatedAt: u.now,
      revision: shop.revision + 1,
    });
    await u.flush();
    return result;
  };
  if (context.local)
    return context.local.transaction((tx) => execute(new UnitOfWork(null, context, tx)));
  return runTransaction(context.db!, (tx) => execute(new UnitOfWork(tx, context)));
}
export async function listRecords<K extends CollectionName>(
  context: ServiceContext,
  kind: K,
  constraints: Constraint[] = [],
): Promise<EntityMap[K][]> {
  if (context.local) return context.local.list(kind, constraints);
  const snapshots = await getDocs(
    query(collection(context.db!, kind), ...firestoreConstraints(constraints)),
  );
  return snapshots.docs.map((s) => fromDoc<EntityMap[K]>(s));
}
export async function getRecord<K extends CollectionName>(
  context: ServiceContext,
  kind: K,
  id: string,
): Promise<EntityMap[K] | null> {
  if (context.local) return context.local.get(kind, id);
  const snap = await getDoc(doc(context.db!, kind, id));
  return snap.exists() ? fromDoc<EntityMap[K]>(snap) : null;
}
export async function revision(context: ServiceContext) {
  return (await getRecord(context, 'settings', 'shop'))?.revision || 0;
}
export async function guarded<T, S>(
  context: ServiceContext,
  prepare: () => Promise<S>,
  work: (u: UnitOfWork, shop: Shop, snapshot: S) => Promise<T>,
) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const rev = await revision(context);
    const snapshot = await prepare();
    try {
      return await atomic(context, (u, shop) => work(u, shop, snapshot), rev);
    } catch (error) {
      if (!(error instanceof RevisionChanged)) throw error;
    }
  }
  throw new Error('The shop changed repeatedly. Please retry; nothing was saved.');
}

export function assertCurrent(record: Base | null, id?: string, expectedUpdatedAt?: Date) {
  if (id && !record) throw new Error('This record was deleted. Close the editor and refresh.');
  if (expectedUpdatedAt && record?.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw new Error(
      'This record changed while you were editing. Close and reopen it to review the latest version; your changes have not been applied.',
    );
  }
}
