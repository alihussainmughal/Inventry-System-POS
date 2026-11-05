import type { Base, CollectionName, EntityMap } from '@/lib/types';

export const localMode = process.env.NEXT_PUBLIC_LOCAL_MODE === 'true';
export type ShopUser = { uid: string; email: string | null };
export type Constraint =
  | {
      type: 'where';
      field: string;
      op: '==' | '>=' | '<=' | '>' | '<' | 'array-contains';
      value: unknown;
    }
  | { type: 'order'; field: string; direction: 'asc' | 'desc' }
  | { type: 'limit'; count: number };
export const where = (
  field: string,
  op: Extract<Constraint, { type: 'where' }>['op'],
  value: unknown,
): Constraint => ({ type: 'where', field, op, value });
export const orderBy = (field: string, direction: 'asc' | 'desc' = 'asc'): Constraint => ({
  type: 'order',
  field,
  direction,
});
export const limit = (count: number): Constraint => ({ type: 'limit', count });
export type Write = { kind: CollectionName; id: string; value: Base | null };
export interface LocalTransaction {
  get<K extends CollectionName>(kind: K, id: string): Promise<EntityMap[K] | null>;
  commit(writes: Write[]): Promise<void>;
}
export interface LocalTransport {
  get<K extends CollectionName>(kind: K, id: string): Promise<EntityMap[K] | null>;
  list<K extends CollectionName>(kind: K, constraints?: Constraint[]): Promise<EntityMap[K][]>;
  transaction<T>(work: (tx: LocalTransaction) => Promise<T>): Promise<T>;
}
export class LocalConflict extends Error {}

// Encode before JSON.stringify, since Date.toJSON would otherwise erase its type.
export function encodeLocal(value: unknown): unknown {
  if (value instanceof Date) return { $shopDate: value.toISOString() };
  if (Array.isArray(value)) return value.map(encodeLocal);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, encodeLocal(v)]),
    );
  return value;
}
export function decodeLocal(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeLocal);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Object.keys(obj).length === 1 && typeof obj.$shopDate === 'string') {
      const date = new Date(obj.$shopDate);
      if (!Number.isFinite(date.getTime())) throw new Error('Invalid date.');
      return date;
    }
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, decodeLocal(v)]));
  }
  return value;
}
