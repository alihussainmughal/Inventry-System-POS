import { Timestamp, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { Base } from '@/lib/types';
export function encode(value: unknown): unknown {
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, val]) => val !== undefined)
        .map(([key, val]) => [key, encode(val)]),
    );
  return value;
}
export function decode(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate();
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, decode(val)]));
  return value;
}
export function fromDoc<T extends Base>(snapshot: QueryDocumentSnapshot<DocumentData>): T {
  return { ...(decode(snapshot.data()) as Omit<T, 'id'>), id: snapshot.id } as T;
}
export function data(value: unknown): DocumentData {
  const root =
    value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'id'))
      : value;
  return encode(root) as DocumentData;
}
