import { describe, expect, it } from 'vitest';
import { addDays, addMonths, budgetMonthOf, dayLabel, diffDays, isValidIso, monthLabel, parseBankDate, periodOf, shiftMonth } from '../src/domain/dates';

describe('arithmétique des dates', () => {
  it('ajoute des jours en traversant mois et années', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
  it('ajoute des mois en bornant le jour', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-05-10', -12)).toBe('2025-05-10');
  });
  it('calcule des écarts en jours, y compris au changement d’heure', () => {
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    expect(diffDays('2026-01-10', '2026-01-01')).toBe(-9);
  });
  it('valide les dates ISO', () => {
    expect(isValidIso('2026-02-29')).toBe(false);
    expect(isValidIso('2028-02-29')).toBe(true);
    expect(isValidIso('2026-13-01')).toBe(false);
    expect(isValidIso('26-01-01')).toBe(false);
  });
  it('décale les mois', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 2)).toBe('2027-01');
  });
});

describe('périodes budgétaires', () => {
  it('mois calendaire par défaut', () => {
    expect(periodOf('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
  it('mois de paie commençant le 25', () => {
    expect(periodOf('2026-03', 25)).toEqual({ from: '2026-02-25', to: '2026-03-24' });
    expect(budgetMonthOf('2026-02-26', 25)).toBe('2026-03');
    expect(budgetMonthOf('2026-02-24', 25)).toBe('2026-02');
    expect(budgetMonthOf('2026-12-28', 25)).toBe('2027-01');
  });
  it('jour de début au-delà de la fin de février', () => {
    const p = periodOf('2026-03', 30);
    expect(p.from).toBe('2026-02-28');
    expect(p.to).toBe('2026-03-29');
  });
  it('les périodes successives se touchent sans trou ni chevauchement', () => {
    for (const start of [1, 5, 25, 28]) {
      for (let i = 0; i < 24; i++) {
        const m = shiftMonth('2026-01', i);
        const a = periodOf(m, start);
        const b = periodOf(shiftMonth(m, 1), start);
        expect(addDays(a.to, 1)).toBe(b.from);
      }
    }
  });
});

describe('dates de relevés bancaires', () => {
  it.each([
    ['24/11/2026', '2026-11-24'],
    ['24-11-26', '2026-11-24'],
    ['24.11.2026', '2026-11-24'],
    ['2026-11-24', '2026-11-24'],
    ['2026-11-20 12:31:04', '2026-11-20'],
    ['1/2/2026', '2026-02-01'],
  ])('%s → %s', (raw, iso) => {
    expect(parseBankDate(raw)).toBe(iso);
  });
  it('format américain sur demande', () => {
    expect(parseBankDate('11/24/2026', 'mdy')).toBe('2026-11-24');
  });
  it.each(['31/02/2026', 'Solde au', '', '2026/13/01'])('refuse « %s »', (raw) => {
    expect(parseBankDate(raw)).toBeNull();
  });
});

describe('libellés', () => {
  it('mois et jours en français', () => {
    expect(monthLabel('2026-08')).toBe('août 2026');
    expect(monthLabel('2026-02', true)).toBe('févr.');
    expect(dayLabel('2026-11-27', '2026-11-27')).toBe("Aujourd'hui");
    expect(dayLabel('2026-11-26', '2026-11-27')).toBe('Hier');
    expect(dayLabel('2026-11-28', '2026-11-27')).toBe('Demain');
    expect(dayLabel('2026-03-04', '2026-11-27')).toBe('4 mars');
    expect(dayLabel('2025-03-04', '2026-11-27')).toBe('4 mars 2025');
  });
});
