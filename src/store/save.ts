import { DEFAULT_CATEGORIES, UNCATEGORIZED } from '../domain/categories';
import { isValidIso } from '../domain/dates';
import { hash } from '../domain/ids';
import type { Account, Budget, Category, Goal, Rule, Settings, State, Subscription, Transaction } from '../domain/types';
import { DEFAULT_SETTINGS } from './defaults';

export const SAVE_FORMAT = 'kevbudget';
export const SAVE_VERSION = 2;

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  /** Empreinte du contenu : détecte une sauvegarde tronquée ou modifiée à la main. */
  checksum: string;
  state: State;
}

type Json = Record<string, unknown>;
type Migration = (raw: Json) => Json;

/**
 * Migrations successives : la clé est la version de départ.
 * v1 → v2 : le libellé bancaire brut, autrefois rangé dans `note`, passe dans `rawLabel`,
 * et le jour de début de mois budgétaire apparaît dans les réglages.
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (s) => {
    const txs = Array.isArray(s.transactions) ? (s.transactions as Json[]) : [];
    const settings = (s.settings ?? {}) as Json;
    return {
      ...s,
      transactions: txs.map((t) => (t.importKey && typeof t.note === 'string' && !t.rawLabel ? { ...t, rawLabel: t.note, note: undefined } : t)),
      settings: { monthStartDay: 1, ...settings },
    };
  },
};

export function serialize(state: State, now = new Date()): SaveFile {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: now.toISOString(), checksum: hash(JSON.stringify(state)), state };
}

export type LoadResult = { ok: true; state: State; migratedFrom: number | null; repaired: number } | { ok: false; error: string };

const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown, fallback = ''): string => (typeof x === 'string' ? x : fallback);
const int = (x: unknown, fallback = 0): number => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : fallback);

/** Valide et répare élément par élément : un enregistrement abîmé est écarté, pas toute la sauvegarde. */
export function sanitize(raw: Json): { state: State; repaired: number } {
  let repaired = 0;
  const list = <T>(x: unknown, fix: (o: Json) => T | null): T[] => {
    if (!Array.isArray(x)) {
      if (x !== undefined) repaired++;
      return [];
    }
    const out: T[] = [];
    for (const o of x) {
      const v = isObj(o) ? fix(o) : null;
      if (v) out.push(v);
      else repaired++;
    }
    return out;
  };

  const categories = list<Category>(raw.categories, (o) => {
    const id = str(o.id);
    if (!id || !str(o.name)) return null;
    const kind = o.kind === 'income' || o.kind === 'transfer' ? o.kind : 'expense';
    return { id, name: str(o.name), icon: str(o.icon, '•'), color: str(o.color, '#9a948c'), kind, ...(o.locked ? { locked: true } : {}) };
  });
  // Les catégories système doivent toujours exister.
  for (const sys of DEFAULT_CATEGORIES.filter((c) => c.locked)) {
    if (!categories.some((c) => c.id === sys.id)) {
      categories.push({ ...sys });
      repaired++;
    }
  }
  const catIds = new Set(categories.map((c) => c.id));

  const accounts = list<Account>(raw.accounts, (o) => {
    const id = str(o.id);
    if (!id) return null;
    const openedOn = isValidIso(str(o.openedOn)) ? str(o.openedOn) : '2000-01-01';
    return { id, name: str(o.name, 'Compte'), openingBalance: int(o.openingBalance), openedOn, color: str(o.color, '#2f7d74') };
  });
  if (accounts.length === 0) {
    accounts.push({ id: 'acc_principal', name: 'Compte courant', openingBalance: 0, openedOn: '2000-01-01', color: '#2f7d74' });
    repaired++;
  }
  const accIds = new Set(accounts.map((a) => a.id));
  const firstAcc = accounts[0]?.id ?? 'acc_principal';

  const transactions = list<Transaction>(raw.transactions, (o) => {
    const id = str(o.id);
    const date = str(o.date);
    if (!id || !isValidIso(date) || typeof o.amount !== 'number' || !Number.isFinite(o.amount)) return null;
    const t: Transaction = {
      id,
      accountId: accIds.has(str(o.accountId)) ? str(o.accountId) : firstAcc,
      date,
      amount: Math.round(o.amount),
      label: str(o.label, 'Opération'),
      categoryId: catIds.has(str(o.categoryId)) ? str(o.categoryId) : UNCATEGORIZED,
    };
    if (typeof o.rawLabel === 'string') t.rawLabel = o.rawLabel;
    if (typeof o.note === 'string' && o.note) t.note = o.note;
    if (typeof o.importKey === 'string') t.importKey = o.importKey;
    if (typeof o.subscriptionId === 'string') t.subscriptionId = o.subscriptionId;
    return t;
  });

  const budgets = list<Budget>(raw.budgets, (o) =>
    catIds.has(str(o.categoryId)) && int(o.monthly) > 0 ? { categoryId: str(o.categoryId), monthly: int(o.monthly) } : null,
  );

  const subscriptions = list<Subscription>(raw.subscriptions, (o) => {
    const f = o.frequency;
    if (!str(o.id) || !isValidIso(str(o.nextDue)) || (f !== 'weekly' && f !== 'monthly' && f !== 'quarterly' && f !== 'yearly')) return null;
    return {
      id: str(o.id),
      name: str(o.name, 'Abonnement'),
      amount: Math.abs(int(o.amount)),
      frequency: f,
      nextDue: str(o.nextDue),
      categoryId: catIds.has(str(o.categoryId)) ? str(o.categoryId) : UNCATEGORIZED,
      matcher: str(o.matcher),
      active: o.active !== false,
    };
  });

  const goals = list<Goal>(raw.goals, (o) => {
    if (!str(o.id) || int(o.target) <= 0) return null;
    const g: Goal = { id: str(o.id), name: str(o.name, 'Objectif'), icon: str(o.icon, '🎯'), target: int(o.target), saved: Math.max(0, int(o.saved)), color: str(o.color, '#6f8f4e') };
    if (isValidIso(str(o.deadline))) g.deadline = str(o.deadline);
    return g;
  });

  const rules = list<Rule>(raw.rules, (o) =>
    str(o.id) && str(o.pattern) && catIds.has(str(o.categoryId)) ? { id: str(o.id), pattern: str(o.pattern), categoryId: str(o.categoryId), learned: o.learned === true } : null,
  );

  const s = isObj(raw.settings) ? raw.settings : {};
  const theme = s.theme === 'light' || s.theme === 'dark' ? s.theme : 'auto';
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    householdName: str(s.householdName, DEFAULT_SETTINGS.householdName).slice(0, 60),
    monthStartDay: Math.min(28, Math.max(1, int(s.monthStartDay, 1))),
    theme,
    onboarded: s.onboarded === true,
  };

  return { state: { accounts, categories, transactions, budgets, subscriptions, goals, rules, settings }, repaired };
}

/** Charge une sauvegarde (texte JSON ou objet), la migre et la répare au besoin. */
export function load(input: string | unknown, migrations: Record<number, Migration> = MIGRATIONS, current = SAVE_VERSION): LoadResult {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return { ok: false, error: "Ce fichier n'est pas une sauvegarde lisible (JSON invalide)." };
    }
  }
  if (!isObj(data) || data.format !== SAVE_FORMAT || !isObj(data.state)) {
    return { ok: false, error: "Ce fichier n'est pas une sauvegarde Kevbudget." };
  }
  const version = int(data.version, 0);
  if (version < 1) return { ok: false, error: 'Version de sauvegarde inconnue.' };
  if (version > current) return { ok: false, error: 'Cette sauvegarde vient d’une version plus récente de Kevbudget. Mettez l’application à jour.' };
  let raw: Json = data.state;
  for (let v = version; v < current; v++) {
    const m = migrations[v];
    if (!m) return { ok: false, error: `Migration manquante depuis la version ${v}.` };
    raw = m(raw);
  }
  const { state, repaired } = sanitize(raw);
  return { ok: true, state, migratedFrom: version < current ? version : null, repaired };
}

/** Vérifie l'empreinte d'un fichier de sauvegarde (indicatif : on charge quand même après réparation). */
export function checksumOk(file: SaveFile): boolean {
  return file.checksum === hash(JSON.stringify(file.state));
}
