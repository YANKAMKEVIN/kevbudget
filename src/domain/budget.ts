import { diffDays, inPeriod, periodOf, shiftMonth } from './dates';
import { sum } from './money';
import type { Category, Cents, IsoDate, IsoMonth, State, Transaction } from './types';
import { SAVINGS, UNCATEGORIZED } from './categories';

export type CategoryIndex = ReadonlyMap<string, Category>;

export const indexCategories = (cats: readonly Category[]): CategoryIndex => new Map(cats.map((c) => [c.id, c]));

export function kindOf(t: Transaction, idx: CategoryIndex) {
  return idx.get(t.categoryId)?.kind ?? (t.amount >= 0 ? 'income' : 'expense');
}

export function transactionsIn(state: State, month: IsoMonth): Transaction[] {
  const p = periodOf(month, state.settings.monthStartDay);
  return state.transactions.filter((t) => inPeriod(t.date, p));
}

export interface MonthSummary {
  month: IsoMonth;
  income: Cents;
  /** Dépenses en positif. */
  expenses: Cents;
  /** Mis de côté vers l'épargne (positif). */
  saved: Cents;
  net: Cents;
  /** Dépenses par catégorie (positif), triées décroissant. */
  byCategory: { categoryId: string; spent: Cents }[];
  uncategorized: number;
  count: number;
}

export function summarize(state: State, month: IsoMonth, idx = indexCategories(state.categories)): MonthSummary {
  const txs = transactionsIn(state, month);
  let income = 0;
  let expenses = 0;
  let saved = 0;
  const per = new Map<string, Cents>();
  for (const t of txs) {
    const kind = kindOf(t, idx);
    if (kind === 'income') income += t.amount;
    else if (kind === 'expense') {
      expenses -= t.amount;
      per.set(t.categoryId, (per.get(t.categoryId) ?? 0) - t.amount);
    } else if (t.categoryId === SAVINGS) saved -= t.amount;
  }
  const byCategory = [...per.entries()]
    .map(([categoryId, spent]) => ({ categoryId, spent }))
    .filter((c) => c.spent !== 0)
    .sort((a, b) => b.spent - a.spent);
  return {
    month,
    income,
    expenses,
    saved,
    net: income - expenses,
    byCategory,
    uncategorized: txs.filter((t) => t.categoryId === UNCATEGORIZED).length,
    count: txs.length,
  };
}

export type BudgetStatus = 'ok' | 'watch' | 'over';

export interface BudgetLine {
  categoryId: string;
  limit: Cents;
  spent: Cents;
  remaining: Cents;
  ratio: number;
  /** Part du mois écoulée (0…1) : sert à juger le rythme. */
  elapsed: number;
  status: BudgetStatus;
}

/** Part écoulée de la période budgétaire à la date `on` (bornée 0…1). */
export function elapsedShare(month: IsoMonth, startDay: number, on: IsoDate): number {
  const p = periodOf(month, startDay);
  const total = diffDays(p.from, p.to) + 1;
  const done = diffDays(p.from, on) + 1;
  return Math.max(0, Math.min(1, done / total));
}

export function budgetLines(state: State, month: IsoMonth, on: IsoDate, summary = summarize(state, month)): BudgetLine[] {
  const elapsed = elapsedShare(month, state.settings.monthStartDay, on);
  const spentBy = new Map(summary.byCategory.map((c) => [c.categoryId, c.spent]));
  return state.budgets
    .filter((b) => b.monthly > 0)
    .map((b) => {
      const spent = spentBy.get(b.categoryId) ?? 0;
      const ratio = spent / b.monthly;
      // « À surveiller » : en avance de plus de 15 points sur le rythme du mois, ou au-delà de 85 %.
      const status: BudgetStatus = ratio > 1 ? 'over' : ratio > 0.85 || ratio - elapsed > 0.15 ? 'watch' : 'ok';
      return { categoryId: b.categoryId, limit: b.monthly, spent, remaining: b.monthly - spent, ratio, elapsed, status };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

export function accountBalance(state: State, accountId: string, on?: IsoDate): Cents {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc) return 0;
  const moves = state.transactions.filter((t) => t.accountId === accountId && t.date >= acc.openedOn && (!on || t.date <= on));
  return acc.openingBalance + sum(moves.map((t) => t.amount));
}

export function totalBalance(state: State, on?: IsoDate): Cents {
  return sum(state.accounts.map((a) => accountBalance(state, a.id, on)));
}

/** Série des N derniers mois (le plus ancien d'abord) pour les graphiques. */
export function history(state: State, month: IsoMonth, n: number): MonthSummary[] {
  const idx = indexCategories(state.categories);
  return Array.from({ length: n }, (_, i) => summarize(state, shiftMonth(month, i - n + 1), idx));
}

/** Moyenne des dépenses d'une catégorie sur les mois précédents ayant de l'activité. */
export function averageSpent(state: State, categoryId: string, month: IsoMonth, lookback = 3): Cents {
  const past = history(state, shiftMonth(month, -1), lookback).filter((s) => s.count > 0);
  if (past.length === 0) return 0;
  const total = sum(past.map((s) => s.byCategory.find((c) => c.categoryId === categoryId)?.spent ?? 0));
  return Math.round(total / past.length);
}

/** Propose un budget arrondi aux 10 € supérieurs à partir de l'historique. */
export function suggestBudget(state: State, categoryId: string, month: IsoMonth): Cents {
  const avg = averageSpent(state, categoryId, month);
  return avg <= 0 ? 0 : Math.ceil(avg / 1000) * 1000;
}
