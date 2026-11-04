'use client';
import { useSyncExternalStore } from 'react';
import type { EntityType } from '@/lib/types';
export interface EditorRequest {
  type: EntityType;
  id?: string;
  customerId?: string;
}
let current: EditorRequest | null = null;
const listeners = new Set<() => void>();
export function openEditor(type: EntityType, id?: string, customerId?: string) {
  current = { type, id, customerId };
  listeners.forEach((fn) => fn());
}
export function closeEditor() {
  current = null;
  listeners.forEach((fn) => fn());
}
export function useEditor() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => current,
    () => null,
  );
}
