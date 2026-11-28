import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { indexCategories, type CategoryIndex } from '../domain/budget';
import { today } from '../domain/dates';
import type { State } from '../domain/types';
import type { Action } from '../store/actions';
import type { Persistence } from '../store/storage';
import type { Store } from '../store/store';

export interface AppCtx {
  store: Store;
  persistence: Persistence;
  /** Date du jour, injectable pour les tests et les captures (`?today=AAAA-MM-JJ`). */
  now: string;
  toast: (message: string, undo?: boolean) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ value, children }: { value: AppCtx; children: ComponentChildren }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider manquant');
  return c;
}

/** État courant + dispatch ; re-rend à chaque changement du magasin. */
export function useStore(): [State, (a: Action, undoLabel?: string) => void] {
  const { store } = useApp();
  const [s, set] = useState(store.state);
  useEffect(() => {
    set(store.state);
    return store.subscribe(set);
  }, [store]);
  return [s, (a, label) => void store.dispatch(a, label)];
}

export function useCategories(): CategoryIndex {
  const [s] = useStore();
  return useMemo(() => indexCategories(s.categories), [s.categories]);
}

export const todayFromUrl = (): string => {
  const q = new URLSearchParams(location.search).get('today');
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : today();
};
