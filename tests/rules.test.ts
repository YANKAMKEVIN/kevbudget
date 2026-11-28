import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, INCOME_OTHER, SAVINGS, UNCATEGORIZED } from '../src/domain/categories';
import { categorize, learn, merchantKey, normalize, prettyLabel } from '../src/domain/rules';

describe('normalisation des libellés', () => {
  it('retire accents, casse et ponctuation', () => {
    expect(normalize('  Prélèvement  SÉPA / EDF ')).toBe('prelevement sepa edf');
  });
  it('extrait le marchand', () => {
    expect(merchantKey('CB CARREFOUR MARKET 12/03 X4521')).toBe('carrefour market');
    expect(merchantKey('PRLV SEPA NETFLIX.COM')).toBe('netflix.com');
    expect(merchantKey('PAIEMENT PAR CARTE X1234 LECLERC BORDEAUX 22/11')).toBe('leclerc bordeaux');
    expect(merchantKey('12/03')).toBe('');
  });
  it('produit un libellé lisible', () => {
    expect(prettyLabel('CB CARREFOUR MARKET 12/03 X4521')).toBe('Carrefour Market');
    expect(prettyLabel('12/03')).toBe('12/03');
  });
});

describe('classement automatique', () => {
  const cases: [string, number, string][] = [
    ['CB CARREFOUR MARKET 12/03', -5432, 'cat_courses'],
    ['PRLV SEPA EDF CLIENTS PARTICULIERS', -9800, 'cat_energie'],
    ['PRLV SEPA NETFLIX.COM', -1349, 'cat_abonnements'],
    ['CB UBER EATS PARIS', -2380, 'cat_restos'],
    ['CB UBER TRIP', -1500, 'cat_transport'],
    ['PRLV SEPA ASSURANCE VIE LINXEA', -10000, SAVINGS],
    ['PRLV SEPA MAIF ASSURANCE', -8640, 'cat_assurances'],
    ['VIR SEPA RECU SALAIRE ACME', 250000, 'cat_salaire'],
    ['CB BOUTIQUE INCONNUE', -1000, UNCATEGORIZED],
    ['VIR RECU MAMIE', 5000, INCOME_OTHER],
  ];
  it.each(cases)('%s → %s', (label, amount, cat) => {
    expect(categorize(label, amount, DEFAULT_RULES)).toBe(cat);
  });

  it('respecte les frontières de mots', () => {
    expect(categorize('CB MEDFIT CLUB', -2000, DEFAULT_RULES)).toBe(UNCATEGORIZED);
    expect(categorize('CB BPCE FRAIS', -200, DEFAULT_RULES)).toBe(UNCATEGORIZED);
  });

  it('une correction manuelle prime sur les règles par défaut', () => {
    const rules = learn(DEFAULT_RULES, 'CB CARREFOUR MARKET 12/03', 'cat_enfants');
    expect(categorize('CB CARREFOUR MARKET 15/04', -2000, rules)).toBe('cat_enfants');
    expect(categorize('CB CARREFOUR CITY', -2000, rules)).toBe('cat_courses');
  });

  it('réapprendre remplace la règle apprise au lieu de l’empiler', () => {
    let rules = learn(DEFAULT_RULES, 'CB LA TABLE DE LUCIEN', 'cat_restos');
    rules = learn(rules, 'CB LA TABLE DE LUCIEN', 'cat_loisirs');
    expect(rules.filter((r) => r.learned)).toHaveLength(1);
    expect(categorize('CB LA TABLE DE LUCIEN', -100, rules)).toBe('cat_loisirs');
  });

  it("n'apprend pas d'un libellé sans marchand", () => {
    expect(learn(DEFAULT_RULES, '12/03', 'cat_restos')).toHaveLength(DEFAULT_RULES.length);
  });
});
