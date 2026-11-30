import { describe, expect, it } from 'vitest';
import { expectedIncome } from '../src/domain/expected';
import { forecast } from '../src/domain/insights';
import { state, tx } from './helpers';

const salary = (date: string, amount = 250_000) => tx(date, amount, 'cat_salaire', 'Salaire Acme', { rawLabel: 'VIR SEPA RECU SALAIRE ACME' });

describe('rentrées attendues', () => {
  it('attend un salaire versé les deux mois précédents et pas encore arrivé', () => {
    const s = state([salary('2026-09-28', 260_000), salary('2026-10-28', 250_000)]);
    expect(expectedIncome(s, '2026-11', '2026-11-10')).toEqual([{ key: 'salaire acme', label: 'Salaire Acme', amount: 250_000 }]);
  });
  it('n’attend plus un salaire déjà reçu', () => {
    const s = state([salary('2026-09-28'), salary('2026-10-28'), salary('2026-11-27')]);
    expect(expectedIncome(s, '2026-11', '2026-11-28')).toEqual([]);
  });
  it('ignore une rentrée ponctuelle et les remboursements de dépenses', () => {
    const s = state([salary('2026-10-28'), tx('2026-09-10', 5_000, 'cat_shopping', 'Remb', { rawLabel: 'REMBOURSEMENT AMAZON' }), tx('2026-10-10', 5_000, 'cat_shopping', 'Remb', { rawLabel: 'REMBOURSEMENT AMAZON' })]);
    expect(expectedIncome(s, '2026-11', '2026-11-10')).toEqual([]);
  });
  it('rien d’attendu le dernier jour', () => {
    const s = state([salary('2026-09-28'), salary('2026-10-28')]);
    expect(expectedIncome(s, '2026-11', '2026-11-30')).toEqual([]);
  });
  it('la prévision compte le salaire à venir', () => {
    const s = state([salary('2026-09-28'), salary('2026-10-28'), tx('2026-11-05', -10_000, 'cat_courses')]);
    const f = forecast(s, '2026-11', '2026-11-10');
    expect(f.expectedIncome).toBe(250_000);
    expect(f.projectedNet).toBe(250_000 - f.projectedExpenses);
  });
});
