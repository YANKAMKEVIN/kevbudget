import { UNCATEGORIZED } from '../domain/categories';
import { addDays } from '../domain/dates';
import { matchesSubscription, advance } from '../domain/subscriptions';
import { categorize, learn, merchantKey } from '../domain/rules';
import type { Account, Budget, Category, Goal, Settings, State, Subscription, Transaction } from '../domain/types';

export type Action =
  | { type: 'tx/add'; tx: Transaction }
  | { type: 'tx/update'; tx: Transaction; learn?: boolean }
  | { type: 'tx/delete'; id: string }
  | { type: 'tx/import'; txs: Transaction[] }
  | { type: 'budget/set'; budget: Budget }
  | { type: 'sub/upsert'; sub: Subscription }
  | { type: 'sub/delete'; id: string }
  | { type: 'goal/upsert'; goal: Goal }
  | { type: 'goal/delete'; id: string }
  | { type: 'goal/contribute'; id: string; amount: number }
  | { type: 'cat/upsert'; category: Category }
  | { type: 'cat/delete'; id: string }
  | { type: 'account/upsert'; account: Account }
  | { type: 'account/delete'; id: string }
  | { type: 'settings/set'; patch: Partial<Settings> }
  | { type: 'rules/recategorize' }
  | { type: 'state/replace'; state: State };

const upsert = <T extends { id: string }>(list: readonly T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

const byDateDesc = (a: Transaction, b: Transaction) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/**
 * Rattache les opérations aux abonnements et fait avancer leur prochaine échéance
 * au-delà du dernier prélèvement constaté.
 */
export function reconcileSubscriptions(state: State): State {
  let changed = false;
  const subs = state.subscriptions.map((s) => {
    if (!s.active) return s;
    let next = s.nextDue;
    for (const t of state.transactions) {
      if (!matchesSubscription(t, s)) continue;
      // Un prélèvement jusqu'à 10 jours avant l'échéance la règle.
      let guard = 0;
      while (t.date >= addDays(next, -10) && guard++ < 60) next = advance(next, s.frequency);
    }
    if (next !== s.nextDue) changed = true;
    return next === s.nextDue ? s : { ...s, nextDue: next };
  });
  const txs = state.transactions.map((t) => {
    if (t.subscriptionId) return t;
    const sub = state.subscriptions.find((s) => s.active && matchesSubscription(t, s));
    if (!sub) return t;
    changed = true;
    return { ...t, subscriptionId: sub.id };
  });
  return changed ? { ...state, subscriptions: subs, transactions: txs } : state;
}


export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'tx/add':
      return reconcileSubscriptions({ ...state, transactions: [action.tx, ...state.transactions].sort(byDateDesc) });
    case 'tx/update': {
      const before = state.transactions.find((t) => t.id === action.tx.id);
      let next: State = { ...state, transactions: upsert(state.transactions, action.tx).sort(byDateDesc) };
      if (action.learn && before && before.categoryId !== action.tx.categoryId) {
        const source = action.tx.rawLabel ?? action.tx.label;
        const rules = learn(state.rules, source, action.tx.categoryId);
        const key = merchantKey(source);
        // Applique la correction aux autres opérations « à classer » du même marchand.
        const transactions = next.transactions.map((t) =>
          t.categoryId === UNCATEGORIZED && key && merchantKey(t.rawLabel ?? t.label) === key ? { ...t, categoryId: action.tx.categoryId } : t,
        );
        next = { ...next, rules, transactions };
      }
      return next;
    }
    case 'tx/delete':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) };
    case 'tx/import':
      return reconcileSubscriptions({ ...state, transactions: [...action.txs, ...state.transactions].sort(byDateDesc) });
    case 'budget/set': {
      const rest = state.budgets.filter((b) => b.categoryId !== action.budget.categoryId);
      return { ...state, budgets: action.budget.monthly > 0 ? [...rest, action.budget] : rest };
    }
    case 'sub/upsert':
      return reconcileSubscriptions({ ...state, subscriptions: upsert(state.subscriptions, action.sub) });
    case 'sub/delete':
      return {
        ...state,
        subscriptions: state.subscriptions.filter((s) => s.id !== action.id),
        transactions: state.transactions.map((t) => (t.subscriptionId === action.id ? { ...t, subscriptionId: undefined } : t)),
      };
    case 'goal/upsert':
      return { ...state, goals: upsert(state.goals, action.goal) };
    case 'goal/delete':
      return { ...state, goals: state.goals.filter((g) => g.id !== action.id) };
    case 'goal/contribute':
      return { ...state, goals: state.goals.map((g) => (g.id === action.id ? { ...g, saved: Math.max(0, g.saved + action.amount) } : g)) };
    case 'cat/upsert':
      return { ...state, categories: upsert(state.categories, action.category) };
    case 'cat/delete': {
      const cat = state.categories.find((c) => c.id === action.id);
      if (!cat || cat.locked) return state;
      return {
        ...state,
        categories: state.categories.filter((c) => c.id !== action.id),
        transactions: state.transactions.map((t) => (t.categoryId === action.id ? { ...t, categoryId: UNCATEGORIZED } : t)),
        budgets: state.budgets.filter((b) => b.categoryId !== action.id),
        rules: state.rules.filter((r) => r.categoryId !== action.id),
        subscriptions: state.subscriptions.map((s) => (s.categoryId === action.id ? { ...s, categoryId: UNCATEGORIZED } : s)),
      };
    }
    case 'account/upsert':
      return { ...state, accounts: upsert(state.accounts, action.account) };
    case 'account/delete':
      if (state.accounts.length <= 1) return state;
      return {
        ...state,
        accounts: state.accounts.filter((a) => a.id !== action.id),
        transactions: state.transactions.filter((t) => t.accountId !== action.id),
      };
    case 'settings/set':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'rules/recategorize':
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          t.categoryId === UNCATEGORIZED ? { ...t, categoryId: categorize(t.rawLabel ?? t.label, t.amount, state.rules) } : t,
        ),
      };
    case 'state/replace':
      return action.state;
  }
}
