import { describe, expect, it } from 'vitest';
import { formatEuros, parseAmount, ratio, sum } from '../src/domain/money';

const nb = (s: string) => s.replace(/\u00a0/g, ' ');

describe('parseAmount', () => {
  it.each([
    ['12,50', 1250],
    ['-12,50', -1250],
    ['−8,00', -800],
    ['1 234,56', 123456],
    ['1\u00a0234,56', 123456],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['-23.80', -2380],
    ['12', 1200],
    ['12 €', 1200],
    ['+4,5', 450],
    ['(45,00)', -4500],
    ['45,00-', -4500],
    ['0,07', 7],
    ['2 650,00', 265000],
    ['1.234', 123400],
    ['1,234,567', 123456700],
  ])('%s → %i centimes', (raw, cents) => {
    expect(parseAmount(raw)).toBe(cents);
  });

  it.each(['', 'abc', '12,345', '1,2,3', '--', '€'])('refuse « %s »', (raw) => {
    expect(parseAmount(raw)).toBeNull();
  });
});

describe('formatEuros', () => {
  it('formate à la française', () => {
    expect(nb(formatEuros(123456))).toBe('1 234,56 €');
    expect(nb(formatEuros(-500))).toBe('−5,00 €');
    expect(nb(formatEuros(1999, { round: true }))).toBe('20 €');
    expect(nb(formatEuros(1000, { sign: true }))).toBe('+10,00 €');
    expect(nb(formatEuros(0, { sign: true }))).toBe('0,00 €');
  });
});

describe('outils', () => {
  it('somme et ratio robustes', () => {
    expect(sum([100, -50, 25])).toBe(75);
    expect(sum([])).toBe(0);
    expect(ratio(50, 100)).toBe(0.5);
    expect(ratio(10, 0)).toBe(1);
    expect(ratio(0, 0)).toBe(0);
  });
});
