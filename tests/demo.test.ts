import { describe, expect, it } from 'vitest';
import { summarize, totalBalance } from '../src/domain/budget';
import { UNCATEGORIZED } from '../src/domain/categories';
import { shiftMonth } from '../src/domain/dates';
import { detectRecurring } from '../src/domain/subscriptions';
import { demoState } from '../src/demo/demo';
import { load, serialize } from '../src/store/save';

describe('foyer de démonstration', () => {
  const on = '2026-11-27';
  const s = demoState(on);

  it('est déterministe', () => {
    expect(demoState(on)).toEqual(s);
  });

  it('n’a aucune opération dans le futur et des identifiants uniques', () => {
    expect(s.transactions.every((t) => t.date <= on)).toBe(true);
    expect(new Set(s.transactions.map((t) => t.id)).size).toBe(s.transactions.length);
    expect(new Set(s.transactions.map((t) => t.importKey)).size).toBe(s.transactions.length);
  });

  it('a des mois crédibles : revenus > dépenses, un peu à classer', () => {
    for (let i = 1; i <= 5; i++) {
      const m = summarize(s, shiftMonth('2026-11', -i));
      expect(m.income).toBeGreaterThan(400_000);
      expect(m.expenses).toBeGreaterThan(250_000);
      expect(m.expenses).toBeLessThan(m.income);
    }
    const share = s.transactions.filter((t) => t.categoryId === UNCATEGORIZED).length / s.transactions.length;
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(0.15);
    expect(totalBalance(s)).toBeGreaterThan(0);
  });

  it('les abonnements suivis sont à jour et d’autres restent à découvrir', () => {
    expect(s.subscriptions.filter((x) => x.matcher !== 'amazon prime').every((x) => x.nextDue > on)).toBe(true);
    const found = detectRecurring(s.transactions, s.subscriptions).map((c) => c.matcher);
    expect(found).toEqual(expect.arrayContaining(['free mobile', 'edf clients']));
  });

  it('passe la sauvegarde sans réparation', () => {
    const r = load(JSON.stringify(serialize(s)));
    expect(r.ok && r.repaired).toBe(0);
  });
});
