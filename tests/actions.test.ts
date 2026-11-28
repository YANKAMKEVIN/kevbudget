import { describe, expect, it } from 'vitest';
import { UNCATEGORIZED } from '../src/domain/categories';
import { reduce, reconcileSubscriptions } from '../src/store/actions';
import { state, tx } from './helpers';

describe('réducteur', () => {
  it('ajoute en gardant l’ordre antichronologique', () => {
    let s = state([tx('2026-11-10', -100, 'cat_courses')]);
    s = reduce(s, { type: 'tx/add', tx: tx('2026-11-20', -200, 'cat_courses') });
    s = reduce(s, { type: 'tx/add', tx: tx('2026-11-01', -300, 'cat_courses') });
    expect(s.transactions.map((t) => t.date)).toEqual(['2026-11-20', '2026-11-10', '2026-11-01']);
  });

  it('une correction de catégorie apprend et reclasse les jumelles « à classer »', () => {
    const a = tx('2026-11-10', -1_000, UNCATEGORIZED, 'Table De Lucien', { rawLabel: 'CB LA TABLE DE LUCIEN 10/11' });
    const b = tx('2026-11-12', -2_000, UNCATEGORIZED, 'Table De Lucien', { rawLabel: 'CB LA TABLE DE LUCIEN 12/11' });
    const c = tx('2026-11-13', -500, UNCATEGORIZED, 'Autre', { rawLabel: 'CB AUTRE CHOSE' });
    const s = reduce(state([a, b, c]), { type: 'tx/update', tx: { ...a, categoryId: 'cat_restos' }, learn: true });
    expect(s.transactions.find((t) => t.id === b.id)?.categoryId).toBe('cat_restos');
    expect(s.transactions.find((t) => t.id === c.id)?.categoryId).toBe(UNCATEGORIZED);
    expect(s.rules.some((r) => r.learned && r.categoryId === 'cat_restos')).toBe(true);
  });

  it('sans apprentissage, seule l’opération change', () => {
    const a = tx('2026-11-10', -1_000, UNCATEGORIZED, 'CB LA TABLE DE LUCIEN');
    const s = reduce(state([a]), { type: 'tx/update', tx: { ...a, categoryId: 'cat_restos' } });
    expect(s.rules.some((r) => r.learned)).toBe(false);
  });

  it('supprimer une catégorie renvoie ses opérations à « À classer »', () => {
    let s = state([tx('2026-11-10', -1_000, 'cat_restos')], { budgets: [{ categoryId: 'cat_restos', monthly: 10_000 }] });
    s = reduce(s, { type: 'cat/delete', id: 'cat_restos' });
    expect(s.transactions[0]?.categoryId).toBe(UNCATEGORIZED);
    expect(s.budgets).toEqual([]);
    expect(s.categories.some((c) => c.id === 'cat_restos')).toBe(false);
    expect(s.rules.some((r) => r.categoryId === 'cat_restos')).toBe(false);
  });

  it('les catégories système sont protégées', () => {
    const s = state();
    expect(reduce(s, { type: 'cat/delete', id: UNCATEGORIZED })).toBe(s);
  });

  it('on ne supprime pas le dernier compte', () => {
    const s = state();
    expect(reduce(s, { type: 'account/delete', id: 'acc_principal' })).toBe(s);
  });

  it('budget à zéro = budget retiré', () => {
    let s = reduce(state(), { type: 'budget/set', budget: { categoryId: 'cat_courses', monthly: 50_000 } });
    s = reduce(s, { type: 'budget/set', budget: { categoryId: 'cat_courses', monthly: 60_000 } });
    expect(s.budgets).toEqual([{ categoryId: 'cat_courses', monthly: 60_000 }]);
    s = reduce(s, { type: 'budget/set', budget: { categoryId: 'cat_courses', monthly: 0 } });
    expect(s.budgets).toEqual([]);
  });

  it('versement sur un objectif, jamais en négatif', () => {
    let s = reduce(state(), { type: 'goal/upsert', goal: { id: 'g', name: 'V', icon: '⛵', target: 1000, saved: 0, color: '#000' } });
    s = reduce(s, { type: 'goal/contribute', id: 'g', amount: 300 });
    s = reduce(s, { type: 'goal/contribute', id: 'g', amount: -500 });
    expect(s.goals[0]?.saved).toBe(0);
  });

  it('reclasse les « à classer » après ajout de règles', () => {
    let s = state([tx('2026-11-10', -1_000, UNCATEGORIZED, 'Lidl', { rawLabel: 'CB LIDL 10/11' })]);
    s = reduce(s, { type: 'rules/recategorize' });
    expect(s.transactions[0]?.categoryId).toBe('cat_courses');
  });
});

describe('rapprochement des abonnements', () => {
  const sub = { id: 's', name: 'Netflix', amount: 1_349, frequency: 'monthly' as const, nextDue: '2026-09-14', categoryId: 'cat_abonnements', matcher: 'netflix', active: true };

  it('avance l’échéance au-delà du dernier prélèvement et rattache les opérations', () => {
    const s = reconcileSubscriptions(
      state([tx('2026-09-14', -1_349, 'x', 'NETFLIX'), tx('2026-10-14', -1_349, 'x', 'NETFLIX'), tx('2026-11-13', -1_349, 'x', 'NETFLIX')], { subscriptions: [sub] }),
    );
    expect(s.subscriptions[0]?.nextDue).toBe('2026-12-14');
    expect(s.transactions.every((t) => t.subscriptionId === 's')).toBe(true);
  });

  it('ne touche à rien sans correspondance (même référence)', () => {
    const s0 = state([tx('2026-11-13', -999, 'x', 'AUTRE')], { subscriptions: [sub] });
    expect(reconcileSubscriptions(s0)).toBe(s0);
  });

  it('supprimer l’abonnement détache ses opérations', () => {
    let s = reconcileSubscriptions(state([tx('2026-09-14', -1_349, 'x', 'NETFLIX')], { subscriptions: [sub] }));
    s = reduce(s, { type: 'sub/delete', id: 's' });
    expect(s.transactions[0]?.subscriptionId).toBeUndefined();
  });
});
