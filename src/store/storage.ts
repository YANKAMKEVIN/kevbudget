import type { State } from '../domain/types';
import { load, serialize, type LoadResult } from './save';

/** Stockage clé → texte. IndexedDB en production, mémoire dans les tests. */
export interface Backend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export function memoryBackend(seed: Record<string, string> = {}): Backend & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => void data.set(k, v),
    del: async (k) => void data.delete(k),
    keys: async () => [...data.keys()],
  };
}

const DB = 'kevbudget';
const STORE = 'kv';

export function indexedDbBackend(factory: IDBFactory = indexedDB): Backend {
  let dbp: Promise<IDBDatabase> | null = null;
  const open = () =>
    (dbp ??= new Promise((resolve, reject) => {
      const req = factory.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(req.result as T);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        }),
    );
  return {
    get: async (k) => (await run<string | undefined>('readonly', (s) => s.get(k))) ?? null,
    set: (k, v) => run<void>('readwrite', (s) => s.put(v, k)).then(() => undefined),
    del: (k) => run<void>('readwrite', (s) => s.delete(k)).then(() => undefined),
    keys: async () => (await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())).map(String),
  };
}

export function localStorageBackend(ls: Storage = localStorage, prefix = 'kevbudget:'): Backend {
  return {
    get: async (k) => ls.getItem(prefix + k),
    set: async (k, v) => ls.setItem(prefix + k, v),
    del: async (k) => ls.removeItem(prefix + k),
    keys: async () => Object.keys(ls).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
  };
}

export const CURRENT_KEY = 'save:current';
const BACKUP_PREFIX = 'save:backup:';
export const MAX_BACKUPS = 5;

export type Restored = LoadResult & { source?: 'current' | 'backup' | 'none'; backupDate?: string };

/**
 * Persistance robuste : écriture de la sauvegarde courante + une copie de secours par jour
 * (les 5 plus récentes sont gardées). Au chargement, une sauvegarde courante illisible
 * est remplacée par la copie de secours la plus récente qui se charge.
 */
export class Persistence {
  constructor(
    private readonly backend: Backend,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async save(state: State): Promise<void> {
    const text = JSON.stringify(serialize(state, this.now()));
    await this.backend.set(CURRENT_KEY, text);
    const day = this.now().toISOString().slice(0, 10);
    await this.backend.set(BACKUP_PREFIX + day, text);
    await this.prune();
  }

  async backups(): Promise<string[]> {
    return (await this.backend.keys())
      .filter((k) => k.startsWith(BACKUP_PREFIX))
      .map((k) => k.slice(BACKUP_PREFIX.length))
      .sort()
      .reverse();
  }

  private async prune(): Promise<void> {
    const days = await this.backups();
    for (const d of days.slice(MAX_BACKUPS)) await this.backend.del(BACKUP_PREFIX + d);
  }

  async restore(): Promise<Restored> {
    const current = await this.backend.get(CURRENT_KEY);
    if (current !== null) {
      const res = load(current);
      if (res.ok) return { ...res, source: 'current' };
    }
    for (const day of await this.backups()) {
      const text = await this.backend.get(BACKUP_PREFIX + day);
      if (text === null) continue;
      const res = load(text);
      if (res.ok) return { ...res, source: 'backup', backupDate: day };
    }
    if (current === null) return { ok: false, error: 'aucune sauvegarde', source: 'none' };
    return { ok: false, error: 'Sauvegarde illisible et aucune copie de secours valable.', source: 'none' };
  }

  async restoreBackup(day: string): Promise<LoadResult> {
    const text = await this.backend.get(BACKUP_PREFIX + day);
    return text === null ? { ok: false, error: 'Copie introuvable.' } : load(text);
  }

  async wipe(): Promise<void> {
    for (const k of await this.backend.keys()) if (k.startsWith('save:')) await this.backend.del(k);
  }
}

/** Choisit le meilleur stockage disponible dans le navigateur. */
export function browserBackend(): Backend {
  try {
    if (typeof indexedDB !== 'undefined') return indexedDbBackend();
  } catch {
    /* navigation privée stricte : on retombe sur localStorage */
  }
  try {
    if (typeof localStorage !== 'undefined') return localStorageBackend();
  } catch {
    /* stockage bloqué */
  }
  return memoryBackend();
}
