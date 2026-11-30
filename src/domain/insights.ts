import { averageSpent, budgetLines, indexCategories, summarize, type MonthSummary } from './budget';
import { addDays, diffDays, periodOf } from './dates';
import { formatEuros, sum } from './money';
import { expectedIncome } from './expected';
import { matchesSubscription, monthlyCost, upcoming } from './subscriptions';
import type { Cents, IsoDate, IsoMonth, State } from './types';

export interface Forecast {
  /** Dépenses projetées en fin de période (positif). */
  projectedExpenses: Cents;
  /** Solde net projeté (revenus perçus + rentrées régulières attendues − dépenses projetées). */
  projectedNet: Cents;
  /** Rentrées régulières (salaires, allocations) pas encore arrivées dans la période. */
  expectedIncome: Cents;
  /** Échéances d'abonnements restant à tomber dans la période. */
  scheduled: Cents;
  daysLeft: number;
}

/**
 * Projection de fin de mois : rentrées régulières attendues, dépenses déjà faites + abonnements encore à prélever
 * + rythme quotidien des dépenses variables (hors abonnements) sur les jours restants.
 */
export function forecast(state: State, month: IsoMonth, on: IsoDate, s: MonthSummary = summarize(state, month)): Forecast {
  const p = periodOf(month, state.settings.monthStartDay);
  const clampedOn = on < p.from ? p.from : on > p.to ? p.to : on;
  const daysDone = diffDays(p.from, clampedOn) + 1;
  const daysLeft = Math.max(0, diffDays(clampedOn, p.to));
  const subs = state.subscriptions.filter((x) => x.active);
  const scheduled = sum(upcoming(subs, addDays(clampedOn, 1), p.to).map((d) => d.subscription.amount));
  const subSpent = sum(
    state.transactions
      .filter((t) => t.date >= p.from && t.date <= clampedOn && subs.some((x) => matchesSubscription(t, x)))
      .map((t) => -t.amount),
  );
  const variable = Math.max(0, s.expenses - subSpent);
  const pace = daysDone > 0 ? variable / daysDone : 0;
  const projectedExpenses = Math.round(s.expenses + scheduled + pace * daysLeft);
  const expected = sum(expectedIncome(state, month, clampedOn).map((e) => e.amount));
  return { projectedExpenses, projectedNet: s.income + expected - projectedExpenses, scheduled, daysLeft, expectedIncome: expected };
}

export type Tone = 'good' | 'info' | 'warn' | 'bad';

export interface Insight {
  id: string;
  tone: Tone;
  icon: string;
  title: string;
  body: string;
}

/** Messages courts et actionnables, du plus important au moins important. */
export function insights(state: State, month: IsoMonth, on: IsoDate): Insight[] {
  const idx = indexCategories(state.categories);
  const s = summarize(state, month, idx);
  const out: Insight[] = [];
  const name = (id: string) => idx.get(id)?.name ?? 'Catégorie';

  for (const line of budgetLines(state, month, on, s)) {
    if (line.status === 'over') {
      out.push({ id: `over_${line.categoryId}`, tone: 'bad', icon: '⚠️', title: `${name(line.categoryId)} : budget dépassé`, body: `${formatEuros(-line.remaining, { round: true })} au-delà des ${formatEuros(line.limit, { round: true })} prévus.` });
    } else if (line.status === 'watch' && line.ratio < 1) {
      out.push({ id: `watch_${line.categoryId}`, tone: 'warn', icon: '👀', title: `${name(line.categoryId)} : à surveiller`, body: `${Math.round(line.ratio * 100)} % du budget utilisé à ${Math.round(line.elapsed * 100)} % du mois. Reste ${formatEuros(line.remaining, { round: true })}.` });
    }
  }

  if (s.uncategorized > 0) {
    out.push({ id: 'uncat', tone: 'info', icon: '🗂️', title: `${s.uncategorized} opération${s.uncategorized > 1 ? 's' : ''} à classer`, body: 'Classez-les une fois : Kevbudget retiendra le marchand pour la suite.' });
  }

  // Plus forte hausse vs la moyenne des 3 mois précédents (au moins +30 % et +30 €).
  let spike: { id: string; delta: Cents; pct: number } | null = null;
  for (const c of s.byCategory) {
    const avg = averageSpent(state, c.categoryId, month);
    if (avg <= 0) continue;
    const delta = c.spent - avg;
    const pct = delta / avg;
    if (pct >= 0.3 && delta >= 3000 && (!spike || delta > spike.delta)) spike = { id: c.categoryId, delta, pct };
  }
  if (spike) {
    out.push({ id: `spike_${spike.id}`, tone: 'warn', icon: '📈', title: `${name(spike.id)} en hausse`, body: `+${Math.round(spike.pct * 100)} % par rapport à vos 3 derniers mois (${formatEuros(spike.delta, { round: true, sign: true })}).` });
  }

  const subsMonthly = sum(state.subscriptions.filter((x) => x.active).map(monthlyCost));
  if (subsMonthly > 0) {
    out.push({ id: 'subs', tone: 'info', icon: '🔁', title: `Abonnements : ${formatEuros(subsMonthly, { round: true })} par mois`, body: `Soit ${formatEuros(subsMonthly * 12, { round: true })} par an. Un tri régulier peut libérer de la marge.` });
  }

  if (s.income > 0 && s.count > 0) {
    const f = forecast(state, month, on, s);
    if (f.projectedNet >= 0) {
      out.push({ id: 'fc', tone: 'good', icon: '🌱', title: `Fin de mois estimée : ${formatEuros(f.projectedNet, { round: true, sign: true })}`, body: `Au rythme actuel, il devrait vous rester de quoi épargner ce mois-ci.` });
    } else {
      out.push({ id: 'fc', tone: 'bad', icon: '🌧️', title: `Fin de mois estimée : ${formatEuros(f.projectedNet, { round: true })}`, body: `Au rythme actuel, les dépenses dépasseraient les revenus. Il reste ${f.daysLeft} jours pour ajuster.` });
    }
  }

  const rank: Record<Tone, number> = { bad: 0, warn: 1, info: 2, good: 3 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
