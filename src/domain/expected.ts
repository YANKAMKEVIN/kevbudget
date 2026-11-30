import { indexCategories, kindOf } from './budget';
import { inPeriod, periodOf, shiftMonth } from './dates';
import { merchantKey, prettyLabel } from './rules';
import type { Cents, IsoDate, IsoMonth, State } from './types';

export interface ExpectedIncome {
  key: string;
  label: string;
  amount: Cents;
}

/**
 * Rentrées régulières (salaires, allocations…) pas encore arrivées ce mois-ci.
 * Une source est jugée régulière si elle est tombée lors de chacun des deux mois précédents ;
 * on attend alors le plus petit des deux montants (estimation prudente).
 */
export function expectedIncome(state: State, month: IsoMonth, on: IsoDate): ExpectedIncome[] {
  const start = state.settings.monthStartDay;
  const current = periodOf(month, start);
  if (on >= current.to) return [];
  const idx = indexCategories(state.categories);
  const prev = [shiftMonth(month, -1), shiftMonth(month, -2)].map((m) => periodOf(m, start));
  const seen: Map<string, { amount: Cents; label: string }>[] = prev.map(() => new Map());
  const received = new Set<string>();
  for (const t of state.transactions) {
    if (t.amount <= 0 || kindOf(t, idx) !== 'income') continue;
    const key = merchantKey(t.rawLabel ?? t.label);
    if (key.length < 3) continue;
    if (inPeriod(t.date, current) && t.date <= on) received.add(key);
    prev.forEach((p, i) => {
      if (!inPeriod(t.date, p)) return;
      const m = seen[i]!;
      m.set(key, { amount: (m.get(key)?.amount ?? 0) + t.amount, label: m.get(key)?.label ?? t.label });
    });
  }
  const out: ExpectedIncome[] = [];
  for (const [key, last] of seen[0]!) {
    const before = seen[1]!.get(key);
    if (!before || received.has(key)) continue;
    out.push({ key, label: last.label || prettyLabel(key), amount: Math.min(last.amount, before.amount) });
  }
  return out.sort((a, b) => b.amount - a.amount);
}
