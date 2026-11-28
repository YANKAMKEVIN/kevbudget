import { addDays, addMonths, diffDays } from './dates';
import { merchantKey, normalize } from './rules';
import type { Cents, Frequency, IsoDate, Subscription, Transaction } from './types';

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  weekly: 'chaque semaine',
  monthly: 'chaque mois',
  quarterly: 'chaque trimestre',
  yearly: 'chaque année',
};

/** Coût mensuel équivalent, en centimes arrondis. */
export function monthlyCost(s: Pick<Subscription, 'amount' | 'frequency'>): Cents {
  switch (s.frequency) {
    case 'weekly':
      return Math.round((s.amount * 52) / 12);
    case 'monthly':
      return s.amount;
    case 'quarterly':
      return Math.round(s.amount / 3);
    case 'yearly':
      return Math.round(s.amount / 12);
  }
}

export const yearlyCost = (s: Pick<Subscription, 'amount' | 'frequency'>): Cents => monthlyCost(s) * 12;

export function advance(date: IsoDate, f: Frequency): IsoDate {
  switch (f) {
    case 'weekly':
      return addDays(date, 7);
    case 'monthly':
      return addMonths(date, 1);
    case 'quarterly':
      return addMonths(date, 3);
    case 'yearly':
      return addMonths(date, 12);
  }
}

export interface Due {
  subscription: Subscription;
  date: IsoDate;
}

/** Échéances à venir dans [from, to], récurrences déroulées, triées par date. */
export function upcoming(subs: readonly Subscription[], from: IsoDate, to: IsoDate): Due[] {
  const out: Due[] = [];
  for (const s of subs) {
    if (!s.active) continue;
    let d = s.nextDue;
    // Rattrape une échéance passée sans faire exploser la boucle.
    for (let guard = 0; d < from && guard < 600; guard++) d = advance(d, s.frequency);
    for (let guard = 0; d <= to && guard < 600; guard++) {
      out.push({ subscription: s, date: d });
      d = advance(d, s.frequency);
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.subscription.name.localeCompare(b.subscription.name)));
}

/** L'opération correspond-elle à cet abonnement (libellé + montant à ±15 %) ? */
export function matchesSubscription(t: Transaction, s: Subscription): boolean {
  if (t.amount >= 0 || !s.matcher) return false;
  if (!normalize(t.label).includes(normalize(s.matcher))) return false;
  return Math.abs(-t.amount - s.amount) <= Math.max(200, s.amount * 0.15);
}

export interface Candidate {
  name: string;
  matcher: string;
  amount: Cents;
  frequency: Frequency;
  nextDue: IsoDate;
  categoryId: string;
  occurrences: number;
}

const WINDOWS: { f: Frequency; min: number; max: number; minCount: number }[] = [
  { f: 'weekly', min: 6, max: 8, minCount: 4 },
  { f: 'monthly', min: 26, max: 35, minCount: 3 },
  { f: 'quarterly', min: 85, max: 97, minCount: 2 },
  { f: 'yearly', min: 355, max: 375, minCount: 2 },
];

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

/**
 * Repère les prélèvements récurrents (même marchand, montant stable, intervalle régulier)
 * qui ne sont pas encore suivis comme abonnements.
 */
export function detectRecurring(txs: readonly Transaction[], known: readonly Subscription[]): Candidate[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.amount >= 0) continue;
    const key = merchantKey(t.label);
    if (key.length < 3) continue;
    const g = groups.get(key);
    if (g) g.push(t);
    else groups.set(key, [t]);
  }
  const knownMatchers = known.map((s) => normalize(s.matcher));
  const out: Candidate[] = [];
  for (const [key, list] of groups) {
    if (knownMatchers.some((m) => m && (key.includes(m) || m.includes(key)))) continue;
    const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
    const amounts = sorted.map((t) => -t.amount);
    const med = median(amounts);
    const stable = amounts.every((a) => Math.abs(a - med) <= Math.max(150, med * 0.1));
    if (!stable) continue;
    const gaps = sorted.slice(1).map((t, i) => diffDays(sorted[i]?.date ?? t.date, t.date));
    if (gaps.length === 0) continue;
    const gap = median(gaps);
    const w = WINDOWS.find((x) => gap >= x.min && gap <= x.max);
    if (!w || sorted.length < w.minCount) continue;
    if (!gaps.every((g) => g >= w.min * 0.7 && g <= w.max * 1.3)) continue;
    const last = sorted[sorted.length - 1];
    if (!last) continue;
    out.push({
      name: key.replace(/(^|\s)([a-z])/g, (_, s: string, c: string) => s + c.toUpperCase()),
      matcher: key,
      amount: Math.round(med),
      frequency: w.f,
      nextDue: advance(last.date, w.f),
      categoryId: last.categoryId,
      occurrences: sorted.length,
    });
  }
  return out.sort((a, b) => monthlyCost(b) - monthlyCost(a));
}
