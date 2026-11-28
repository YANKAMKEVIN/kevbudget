import { describe, expect, it } from 'vitest';
import { UNCATEGORIZED } from '../src/domain/categories';
import { forecast, insights } from '../src/domain/insights';
import { demoState } from '../src/demo/demo';
import { state, tx } from './helpers';

describe('prévision de fin de mois', () => {
  it('projette le rythme variable et ajoute les prélèvements à venir', () => {
    const s = state([tx('2026-11-01', 300_000, 'cat_salaire'), tx('2026-11-05', -10_000, 'cat_courses'), tx('2026-11-08', -5_000, 'cat_courses')], {
      subscriptions: [{ id: 's', name: 'Box', amount: 4_000, frequency: 'monthly', nextDue: '2026-11-20', categoryId: 'cat_telecom', matcher: 'box', active: true }],
    });
    const f = forecast(s, '2026-11', '2026-11-10');
    // 15 000 en 10 jours → 1 500/j × 20 jours restants + 4 000 de box.
    expect(f.daysLeft).toBe(20);
    expect(f.scheduled).toBe(4_000);
    expect(f.projectedExpenses).toBe(15_000 + 4_000 + 30_000);
    expect(f.projectedNet).toBe(300_000 - 49_000);
  });

  it('dernier jour : plus rien à projeter', () => {
    const s = state([tx('2026-11-05', -10_000, 'cat_courses')]);
    expect(forecast(s, '2026-11', '2026-11-30')).toMatchObject({ daysLeft: 0, projectedExpenses: 10_000 });
  });
});

describe('conseils', () => {
  it('signale dépassement, opérations à classer et hausse inhabituelle', () => {
    const s = state(
      [
        tx('2026-08-10', -10_000, 'cat_restos'),
        tx('2026-09-10', -10_000, 'cat_restos'),
        tx('2026-10-10', -10_000, 'cat_restos'),
        tx('2026-11-03', -25_000, 'cat_restos'),
        tx('2026-11-04', -500, UNCATEGORIZED),
        tx('2026-11-01', 200_000, 'cat_salaire'),
      ],
      { budgets: [{ categoryId: 'cat_restos', monthly: 20_000 }] },
    );
    const list = insights(s, '2026-11', '2026-11-10');
    const ids = list.map((i) => i.id);
    expect(ids[0]).toBe('over_cat_restos');
    expect(ids).toContain('uncat');
    expect(ids).toContain('spike_cat_restos');
    expect(ids).toContain('fc');
    // Trié du plus grave au plus rassurant.
    const rank = { bad: 0, warn: 1, info: 2, good: 3 };
    expect(list.map((i) => rank[i.tone])).toEqual([...list.map((i) => rank[i.tone])].sort());
  });

  it('foyer vide : aucun conseil inventé', () => {
    expect(insights(state(), '2026-11', '2026-11-10')).toEqual([]);
  });

  it('le foyer de démonstration produit des conseils variés', () => {
    const list = insights(demoState('2026-11-27'), '2026-11', '2026-11-27');
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(new Set(list.map((i) => i.tone)).size).toBeGreaterThanOrEqual(2);
  });
});
