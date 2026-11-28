import type { State } from '../domain/types';
import { reduce, type Action } from './actions';

export interface Saver {
  save(state: State): Promise<void>;
}

type Listener = (s: State) => void;

const MAX_UNDO = 30;

/**
 * Source de vérité unique : état immuable, réducteur pur, historique d'annulation
 * et sauvegarde différée (regroupe les rafales de modifications en une écriture).
 */
export class Store {
  private listeners = new Set<Listener>();
  private past: { state: State; label: string }[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: Promise<void> = Promise.resolve();
  lastError: unknown = null;

  constructor(
    private current: State,
    private readonly saver: Saver | null = null,
    private readonly delayMs = 300,
  ) {}

  get state(): State {
    return this.current;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  dispatch(action: Action, undoLabel?: string): State {
    const next = reduce(this.current, action);
    if (next === this.current) return next;
    if (undoLabel) {
      this.past.push({ state: this.current, label: undoLabel });
      if (this.past.length > MAX_UNDO) this.past.shift();
    }
    this.set(next);
    return next;
  }

  get undoLabel(): string | null {
    return this.past[this.past.length - 1]?.label ?? null;
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (!prev) return false;
    this.set(prev.state);
    return true;
  }

  private set(next: State): void {
    this.current = next;
    for (const l of this.listeners) l(next);
    this.schedule();
  }

  private schedule(): void {
    if (!this.saver) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Écrit immédiatement (fermeture d'onglet, passage en arrière-plan, tests). */
  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.saver) return Promise.resolve();
    const snapshot = this.current;
    this.pending = this.pending
      .then(() => this.saver?.save(snapshot))
      .then(() => {
        this.lastError = null;
      })
      .catch((e: unknown) => {
        this.lastError = e;
      });
    return this.pending;
  }
}
