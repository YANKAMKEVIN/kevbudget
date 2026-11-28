import { diffDays } from './dates';
import type { Cents, Goal, IsoDate } from './types';

export interface GoalProgress {
  ratio: number;
  remaining: Cents;
  /** Mois restants avant l'échéance (au moins 1), ou null sans échéance. */
  monthsLeft: number | null;
  /** Effort mensuel nécessaire pour tenir l'échéance. */
  monthlyNeeded: Cents | null;
  done: boolean;
  late: boolean;
}

export function goalProgress(g: Goal, on: IsoDate): GoalProgress {
  const remaining = Math.max(0, g.target - g.saved);
  const ratio = g.target > 0 ? Math.min(1, g.saved / g.target) : 0;
  const done = remaining === 0 && g.target > 0;
  if (!g.deadline) return { ratio, remaining, monthsLeft: null, monthlyNeeded: null, done, late: false };
  const days = diffDays(on, g.deadline);
  const late = days < 0 && !done;
  const monthsLeft = Math.max(1, Math.ceil(days / 30.44));
  return { ratio, remaining, monthsLeft, monthlyNeeded: done ? 0 : Math.ceil(remaining / monthsLeft), done, late };
}

/** Date estimée d'atteinte au rythme mensuel donné. */
export function projectedMonths(g: Goal, monthly: Cents): number | null {
  const remaining = g.target - g.saved;
  if (remaining <= 0) return 0;
  if (monthly <= 0) return null;
  return Math.ceil(remaining / monthly);
}
