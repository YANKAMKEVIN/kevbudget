import { describe, expect, it } from 'vitest';
import { advance, detectRecurring, matchesSubscription, monthlyCost, upcoming, yearlyCost } from '../src/domain/subscriptions';
import type { Subscription } from '../src/domain/types';
import { tx } from './helpers';

const sub = (patch: Partial<Subscription> = {}): Subscription => ({
  id: 's1',
  name: 'Netflix',
  amount: 1_349,
  frequency: 'monthly',
  nextDue: '2026-11-14',
  categoryId: 'cat_abonnements',
  matcher: 'netflix',
  active: true,
  ...patch,
});

describe('coûts', () => {
  it('ramène chaque fréquence à un coût mensuel', () => {
    expect(monthlyCost({ amount: 1_000, frequency: 'monthly' })).toBe(1_000);
    expect(monthlyCost({ amount: 1_000, frequency: 'weekly' })).toBe(4_333);
    expect(monthlyCost({ amount: 3_000, frequency: 'quarterly' })).toBe(1_000);
    expect(monthlyCost({ amount: 6_990, frequency: 'yearly' })).toBe(583);
    expect(yearlyCost({ amount: 1_000, frequency: 'monthly' })).toBe(12_000);
  });
  it('avance d’une échéance', () => {
    expect(advance('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advance('2026-11-30', 'weekly')).toBe('2026-12-07');
    expect(advance('2026-11-30', 'quarterly')).toBe('2027-02-28');
    expect(advance('2028-02-29', 'yearly')).toBe('2029-02-28');
  });
});

describe('échéancier', () => {
  it('déroule les récurrences dans la fenêtre', () => {
    const list = upcoming([sub({ nextDue: '2026-10-14' }), sub({ id: 's2', name: 'Hebdo', frequency: 'weekly', nextDue: '2026-11-02' })], '2026-11-01', '2026-11-30');
    expect(list.filter((d) => d.subscription.id === 's1').map((d) => d.date)).toEqual(['2026-11-14']);
    expect(list.filter((d) => d.subscription.id === 's2').map((d) => d.date)).toEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
    expect(list[0]?.date).toBe('2026-11-02');
  });
  it('ignore les abonnements en pause', () => {
    expect(upcoming([sub({ active: false })], '2026-11-01', '2026-11-30')).toEqual([]);
  });
});

describe('rapprochement', () => {
  it('reconnaît un prélèvement à ±15 %', () => {
    expect(matchesSubscription(tx('2026-11-14', -1_349, 'x', 'PRLV SEPA NETFLIX.COM'), sub())).toBe(true);
    expect(matchesSubscription(tx('2026-11-14', -1_499, 'x', 'Netflix'), sub())).toBe(true);
    expect(matchesSubscription(tx('2026-11-14', -5_000, 'x', 'Netflix'), sub())).toBe(false);
    expect(matchesSubscription(tx('2026-11-14', 1_349, 'x', 'Netflix remboursement'), sub())).toBe(false);
    expect(matchesSubscription(tx('2026-11-14', -1_349, 'x', 'Spotify'), sub())).toBe(false);
  });
});

describe('détection des abonnements', () => {
  const monthly = ['2026-07-02', '2026-08-02', '2026-09-03', '2026-10-02', '2026-11-02'].map((d) => tx(d, -1_799, 'cat_abonnements', 'PRLV SEPA SPOTIFY FAMILY'));
  const groceries = ['2026-11-01', '2026-11-04', '2026-11-09', '2026-11-20'].map((d, i) => tx(d, -(3_000 + i * 2_500), 'cat_courses', 'CB LIDL'));
  const yearly = [tx('2025-03-10', -6_990, 'cat_abonnements', 'AMAZON PRIME'), tx('2026-03-11', -6_990, 'cat_abonnements', 'AMAZON PRIME')];

  it('repère un prélèvement mensuel stable et prédit la prochaine échéance', () => {
    const c = detectRecurring([...monthly, ...groceries], []);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ matcher: 'spotify family', amount: 1_799, frequency: 'monthly', nextDue: '2026-12-02', occurrences: 5 });
  });
  it('repère un abonnement annuel', () => {
    expect(detectRecurring(yearly, [])[0]?.frequency).toBe('yearly');
  });
  it('ignore ce qui est déjà suivi', () => {
    expect(detectRecurring(monthly, [sub({ matcher: 'spotify' })])).toEqual([]);
  });
  it('ignore des montants trop variables ou trop peu d’occurrences', () => {
    expect(detectRecurring(groceries, [])).toEqual([]);
    expect(detectRecurring(monthly.slice(0, 2), [])).toEqual([]);
  });
});
