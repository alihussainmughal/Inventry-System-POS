'use client';
import { displayShopName } from '@/lib/brand';
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query } from 'firebase/firestore';
import { localMode, where, orderBy, limit, type Constraint } from '@/lib/local/protocol';
import { localTransport, subscribeLocal } from '@/lib/local/client';
import { firestoreConstraints } from '@/lib/local/firestore-query';
import { getClient } from '@/lib/firebase/client';
import { fromDoc } from '@/lib/firebase/converters';
import { useAuth } from '@/components/shared/auth-provider';
import { DEFAULT_SHOP, type CollectionName, type EntityMap } from '@/lib/types';
import { message } from '@/lib/utils';
interface Options {
  enabled?: boolean;
  start?: Date;
  end?: Date;
  customerId?: string;
  entityId?: string;
  returnPeriod?: string;
  limit?: number;
  direction?: 'asc' | 'desc';
  order?: string;
}
export function useRecords<K extends CollectionName>(kind: K, options: Options = {}) {
  const { admin } = useAuth();
  const [state, setState] = useState<{ records: EntityMap[K][]; loading: boolean; error: string }>({
    records: [],
    loading: true,
    error: '',
  });
  const enabled = options.enabled !== false;
  const rangeField = kind === 'auditLogs' ? 'at' : 'date';
  const start = options.start?.getTime(),
    end = options.end?.getTime(),
    customerId = options.customerId,
    entityId = options.entityId,
    returnPeriod = options.returnPeriod,
    max = options.limit,
    field =
      options.order ||
      (kind === 'products' || kind === 'customers'
        ? 'nameLower'
        : kind === 'auditLogs'
          ? 'at'
          : kind === 'settings' || kind === 'categories'
            ? 'createdAt'
            : 'date'),
    direction = options.direction || (field === 'nameLower' ? 'asc' : 'desc');
  useEffect(() => {
    if (!admin || !enabled) return;
    const constraints: Constraint[] = [];
    if (start !== undefined) constraints.push(where(rangeField, '>=', new Date(start)));
    if (end !== undefined) constraints.push(where(rangeField, '<', new Date(end)));
    if (customerId) constraints.push(where('customerId', '==', customerId));
    if (entityId) constraints.push(where('entityId', '==', entityId));
    if (returnPeriod) constraints.push(where('returnPeriods', 'array-contains', returnPeriod));
    else constraints.push(orderBy(field, direction));
    if (max) constraints.push(limit(max));
    if (localMode) {
      let active = true,
        request = 0;
      const unsubscribe = subscribeLocal(async () => {
        const current = ++request;
        try {
          const records = await localTransport.list(kind, constraints);
          if (active && current === request) setState({ records, loading: false, error: '' });
        } catch (error) {
          if (active && current === request)
            setState({ records: [], loading: false, error: message(error) });
        }
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }
    return onSnapshot(
      query(collection(getClient().db, kind), ...firestoreConstraints(constraints)),
      (snap) =>
        setState({
          records: snap.docs.map((d) => fromDoc<EntityMap[K]>(d)),
          loading: false,
          error: '',
        }),
      (error) => setState({ records: [], loading: false, error: message(error) }),
    );
  }, [
    admin,
    enabled,
    kind,
    start,
    end,
    customerId,
    entityId,
    returnPeriod,
    max,
    field,
    direction,
    rangeField,
  ]);
  return state;
}
export function useRecord<K extends CollectionName>(kind: K, id?: string) {
  const { admin } = useAuth();
  const [state, setState] = useState<{
    record: EntityMap[K] | null;
    loading: boolean;
    error: string;
  }>({ record: null, loading: Boolean(id), error: '' });
  useEffect(() => {
    if (!admin || !id) return;
    if (localMode) {
      let active = true,
        request = 0;
      const unsubscribe = subscribeLocal(async () => {
        const current = ++request;
        try {
          const record = await localTransport.get(kind, id);
          if (active && current === request) setState({ record, loading: false, error: '' });
        } catch (error) {
          if (active && current === request)
            setState({ record: null, loading: false, error: message(error) });
        }
      });
      return () => {
        active = false;
        unsubscribe();
      };
    }
    return onSnapshot(
      doc(getClient().db, kind, id),
      (snap) =>
        setState({
          record: snap.exists() ? fromDoc<EntityMap[K]>(snap) : null,
          loading: false,
          error: '',
        }),
      (error) => setState({ record: null, loading: false, error: message(error) }),
    );
  }, [admin, kind, id]);
  return state;
}
export const useProducts = () => useRecords('products');
export const useCustomers = () => useRecords('customers');
export const useInvoices = (options: Options = { limit: 100 }) => useRecords('invoices', options);
export function useShop() {
  const { record } = useRecord('settings', 'shop');
  const shop = record || DEFAULT_SHOP;
  return { ...shop, shopName: displayShopName(shop.shopName) };
}
export function useDebounced<T>(value: T, delay = 180) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
