import type { Cents } from './types';

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const fmtRound = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** Normalise les espaces insécables d'Intl pour un affichage et des tests stables. */
const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, '\u00a0');

export function formatEuros(cents: Cents, opts: { round?: boolean; sign?: boolean } = {}): string {
  const value = cents / 100;
  const s = clean((opts.round ? fmtRound : fmt).format(Math.abs(value)));
  if (cents < 0) return `−${s}`;
  if (opts.sign && cents > 0) return `+${s}`;
  return s;
}

/**
 * Lit un montant saisi ou issu d'un relevé bancaire français :
 * « 1 234,56 », « -12,5 », « 1.234,56 », « 1,234.56 », « 12 € », « (45,00) ».
 * Retourne des centimes, ou `null` si illisible.
 */
export function parseAmount(raw: string): Cents | null {
  let s = raw.trim().replace(/[\s\u00a0\u202f€]|EUR/gi, '');
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('+')) s = s.slice(1);
  else if (s.startsWith('-') || s.startsWith('−')) {
    negative = !negative;
    s = s.slice(1);
  }
  if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let intPart: string;
  let decPart = '';
  if (lastComma >= 0 && lastDot >= 0) {
    const decSep = lastComma > lastDot ? ',' : '.';
    const thouSep = decSep === ',' ? '.' : ',';
    s = s.split(thouSep).join('');
    [intPart = '', decPart = ''] = s.split(decSep);
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? ',' : '.';
    const parts = s.split(sep);
    const tail = parts[parts.length - 1] ?? '';
    // « 1.234 » ou « 1,234,567 » : séparateurs de milliers ; sinon séparateur décimal.
    if (parts.length > 2 || (tail.length === 3 && sep === '.' && parts.length === 2 && parts[0] !== '0')) {
      if (parts.length > 2 && tail.length !== 3) return null;
      intPart = parts.join('');
    } else {
      intPart = parts[0] ?? '';
      decPart = tail;
    }
  } else {
    intPart = s;
  }
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(decPart) || (intPart === '' && decPart === '')) return null;
  if (decPart.length > 2) return null;
  const cents = Number(intPart || '0') * 100 + Number((decPart + '00').slice(0, 2));
  if (!Number.isFinite(cents)) return null;
  return negative ? -cents : cents;
}

export const sum = (values: readonly Cents[]): Cents => values.reduce((a, b) => a + b, 0);

/** Pourcentage borné 0…∞ arrondi, robuste à un dénominateur nul. */
export function ratio(part: Cents, whole: Cents): number {
  if (whole <= 0) return part > 0 ? 1 : 0;
  return part / whole;
}
