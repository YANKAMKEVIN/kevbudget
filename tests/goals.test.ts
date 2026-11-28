import { describe, expect, it } from 'vitest';
import { goalProgress, projectedMonths } from '../src/domain/goals';
import type { Goal } from '../src/domain/types';

const goal = (patch: Partial<Goal> = {}): Goal => ({ id: 'g', name: 'Vacances', icon: '⛵', target: 240_000, saved: 60_000, color: '#000', ...patch });

describe('objectifs d’épargne', () => {
  it('progression sans échéance', () => {
    expect(goalProgress(goal(), '2026-11-27')).toEqual({ ratio: 0.25, remaining: 180_000, monthsLeft: null, monthlyNeeded: null, done: false, late: false });
  });
  it('effort mensuel pour tenir l’échéance', () => {
    const p = goalProgress(goal({ deadline: '2027-05-27' }), '2026-11-27');
    expect(p.monthsLeft).toBe(6);
    expect(p.monthlyNeeded).toBe(30_000);
  });
  it('échéance dépassée', () => {
    const p = goalProgress(goal({ deadline: '2026-10-01' }), '2026-11-27');
    expect(p.late).toBe(true);
    expect(p.monthsLeft).toBe(1);
  });
  it('objectif atteint', () => {
    const p = goalProgress(goal({ saved: 300_000, deadline: '2026-10-01' }), '2026-11-27');
    expect(p).toMatchObject({ ratio: 1, remaining: 0, done: true, late: false, monthlyNeeded: 0 });
  });
  it('projection au rythme donné', () => {
    expect(projectedMonths(goal(), 30_000)).toBe(6);
    expect(projectedMonths(goal(), 0)).toBeNull();
    expect(projectedMonths(goal({ saved: 240_000 }), 0)).toBe(0);
  });
});
