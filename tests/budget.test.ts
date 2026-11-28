import { describe, expect, it } from 'vitest';
import { accountBalance, averageSpent, budgetLines, elapsedShare, history, suggestBudget, summarize, totalBalance } from '../src/domain/budget';
import { SAVINGS, TRANSFER, UNCATEGORIZED } from '../src/domain/categories';
import { state, tx } from './helpers';

describe('bilan du mois', () => {
  const s = state([
    tx('2026-11-02', 250_000, 'cat_salaire'),
    tx('2026-11-03', -112_000, 'cat_logement'),
    tx('2026-11-05', -5_000, 'cat_courses'),
    tx('2026-11-20', -7_000, 'cat_courses'),
    tx('2026-11-21', -30_000, SAVINGS),
    tx('2026-11-22', -10_000, TRANSFER),
    tx('2026-11-23', -1_500, UNCATEGORIZED),
    tx('2026-10-30', -99_999, 'cat_courses'),
  ]);

  it('sépare revenus, dépenses, épargne et virements internes', () => {
    const m = summarize(s, '2026-11');
    expect(m.income).toBe(250_000);
    expect(m.expenses).toBe(112_000 + 12_000 + 1_500);
    expect(m.saved).toBe(30_000);
    expect(m.net).toBe(250_000 - 125_500);
    expect(m.uncategorized).toBe(1);
    expect(m.count).toBe(7);
  });

  it('trie les catégories par montant décroissant', () => {
    expect(summarize(s, '2026-11').byCategory.map((c) => c.categoryId)).toEqual(['cat_logement', 'cat_courses', UNCATEGORIZED]);
  });

  it('un remboursement réduit la dépense de sa catégorie', () => {
    const r = state([tx('2026-11-05', -5_000, 'cat_shopping'), tx('2026-11-09', 2_000, 'cat_shopping')]);
    expect(summarize(r, '2026-11').expenses).toBe(3_000);
  });

  it('respecte le jour de début du mois budgétaire', () => {
    const paie = { ...s, settings: { ...s.settings, monthStartDay: 25 } };
    const m = summarize(paie, '2026-11');
    // Du 25 octobre au 24 novembre : inclut l'opération du 30 octobre.
    expect(m.byCategory.find((c) => c.categoryId === 'cat_courses')?.spent).toBe(99_999 + 12_000);
  });
});

describe('budgets', () => {
  const base = state(
    [tx('2026-11-03', -20_000, 'cat_courses'), tx('2026-11-04', -16_000, 'cat_restos'), tx('2026-11-05', -9_000, 'cat_transport')],
    {
      budgets: [
        { categoryId: 'cat_courses', monthly: 60_000 },
        { categoryId: 'cat_restos', monthly: 15_000 },
        { categoryId: 'cat_transport', monthly: 10_000 },
      ],
    },
  );

  it('calcule reste, ratio et statut', () => {
    const lines = budgetLines(base, '2026-11', '2026-11-10');
    const by = Object.fromEntries(lines.map((l) => [l.categoryId, l]));
    expect(by.cat_restos?.status).toBe('over');
    expect(by.cat_restos?.remaining).toBe(-1_000);
    expect(by.cat_transport?.status).toBe('watch');
    expect(by.cat_courses?.status).toBe('ok'); // 33 % dépensé à 33 % du mois : dans le rythme
  });

  it('juge le rythme par rapport au temps écoulé', () => {
    const early = budgetLines(base, '2026-11', '2026-11-03').find((l) => l.categoryId === 'cat_courses');
    const late = budgetLines(base, '2026-11', '2026-11-28').find((l) => l.categoryId === 'cat_courses');
    expect(early?.status).toBe('watch');
    expect(late?.status).toBe('ok');
  });

  it('part écoulée bornée', () => {
    expect(elapsedShare('2026-11', 1, '2026-10-01')).toBe(0);
    expect(elapsedShare('2026-11', 1, '2026-11-30')).toBe(1);
    expect(elapsedShare('2026-11', 1, '2026-12-15')).toBe(1);
    expect(elapsedShare('2026-11', 1, '2026-11-15')).toBeCloseTo(0.5);
  });
});

describe('soldes et historique', () => {
  it('solde = solde initial + mouvements depuis l’ouverture', () => {
    const s = state([tx('2026-02-01', -1_000, 'cat_courses'), tx('2025-12-01', -5_000, 'cat_courses'), tx('2026-03-01', 2_000, 'cat_salaire')]);
    s.accounts = [{ ...s.accounts[0]!, openingBalance: 10_000 }];
    expect(accountBalance(s, 'acc_principal')).toBe(11_000);
    expect(accountBalance(s, 'acc_principal', '2026-02-15')).toBe(9_000);
    expect(accountBalance(s, 'inconnu')).toBe(0);
    expect(totalBalance(s)).toBe(11_000);
  });

  it('historique dans l’ordre chronologique et moyenne sur mois actifs', () => {
    const s = state([tx('2026-09-10', -30_000, 'cat_courses'), tx('2026-10-10', -50_000, 'cat_courses'), tx('2026-11-10', -1, 'cat_courses')]);
    expect(history(s, '2026-11', 3).map((h) => h.month)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(averageSpent(s, 'cat_courses', '2026-11')).toBe(40_000);
    expect(suggestBudget(s, 'cat_courses', '2026-11')).toBe(40_000);
    expect(suggestBudget(s, 'cat_restos', '2026-11')).toBe(0);
  });
});
