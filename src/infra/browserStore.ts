import type { KeyValueStore } from '../app/ports';
import { MemoryStore } from '../app/testing';

/** localStorage adapter. Falls back to memory if storage is blocked (private mode, kiosk policy). */
export function browserStore(): KeyValueStore {
  try {
    const ls = window.localStorage;
    const probe = '__cc_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      getItem: (k) => ls.getItem(k),
      setItem: (k, v) => ls.setItem(k, v),
      removeItem: (k) => ls.removeItem(k),
      keys: () => Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k): k is string => k !== null),
    };
  } catch {
    return new MemoryStore();
  }
}
