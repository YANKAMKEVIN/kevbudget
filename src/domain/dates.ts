import type { IsoDate, IsoMonth } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toIso(d: Date): IsoDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(now: Date = new Date()): IsoDate {
  return toIso(now);
}

/** Interprète une date ISO comme minuit UTC : l'arithmétique ne dépend plus du fuseau. */
function utc(iso: IsoDate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

function fromUtc(d: Date): IsoDate {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isValidIso(iso: string): iso is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return fromUtc(utc(iso)) === iso;
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Ajoute des mois en bornant le jour (31 janv. + 1 mois = 28/29 févr.). */
export function addMonths(iso: IsoDate, months: number): IsoDate {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}

export function diffDays(from: IsoDate, to: IsoDate): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

export const monthOf = (iso: IsoDate): IsoMonth => iso.slice(0, 7);

export function shiftMonth(month: IsoMonth, delta: number): IsoMonth {
  return monthOf(addMonths(`${month}-01`, delta));
}

/**
 * Période budgétaire d'un mois donné, selon le jour de début (ex. paie le 25).
 * Avec `startDay = 25`, le mois « 2026-03 » couvre du 25 févr. au 24 mars inclus.
 */
export function periodOf(month: IsoMonth, startDay = 1): { from: IsoDate; to: IsoDate } {
  if (startDay <= 1) {
    const [y = 1970, m = 1] = month.split('-').map(Number);
    return { from: `${month}-01`, to: `${month}-${pad(daysInMonth(y, m))}` };
  }
  const prev = shiftMonth(month, -1);
  const [py = 1970, pm = 1] = prev.split('-').map(Number);
  const [y = 1970, m = 1] = month.split('-').map(Number);
  const from = `${prev}-${pad(Math.min(startDay, daysInMonth(py, pm)))}`;
  const to = addDays(`${month}-${pad(Math.min(startDay, daysInMonth(y, m)))}`, -1);
  return { from, to };
}

/** Mois budgétaire auquel appartient une date. */
export function budgetMonthOf(iso: IsoDate, startDay = 1): IsoMonth {
  const m = monthOf(iso);
  if (startDay <= 1) return m;
  const next = shiftMonth(m, 1);
  return iso >= periodOf(next, startDay).from ? next : m;
}

export const inPeriod = (iso: IsoDate, p: { from: IsoDate; to: IsoDate }) => iso >= p.from && iso <= p.to;

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function monthLabel(month: IsoMonth, short = false): string {
  const [y, m = 1] = month.split('-').map(Number);
  const name = (short ? MONTHS_SHORT : MONTHS)[m - 1] ?? '';
  return short ? name : `${name} ${y}`;
}

export function dayLabel(iso: IsoDate, now: IsoDate = today()): string {
  const delta = diffDays(iso, now);
  if (delta === 0) return "Aujourd'hui";
  if (delta === 1) return 'Hier';
  if (delta === -1) return 'Demain';
  const [y, m = 1, d] = iso.split('-').map(Number);
  const base = `${d} ${MONTHS[m - 1]}`;
  return y === Number(now.slice(0, 4)) ? base : `${base} ${y}`;
}

/**
 * Lit une date de relevé bancaire : JJ/MM/AAAA, JJ-MM-AA, JJ.MM.AAAA, AAAA-MM-JJ (avec ou sans heure).
 * `order` force l'ordre jour/mois si le fichier est au format américain.
 */
export function parseBankDate(raw: string, order: 'dmy' | 'mdy' = 'dmy'): IsoDate | null {
  const s = raw.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(s);
  if (m) {
    const iso = `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
    return isValidIso(iso) ? iso : null;
  }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T].*)?$/.exec(s);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  let y = Number(m[3]);
  if (y < 100) y += y >= 70 ? 1900 : 2000;
  const [day, month] = order === 'dmy' ? [a, b] : [b, a];
  const iso = `${y}-${pad(month)}-${pad(day)}`;
  return isValidIso(iso) ? iso : null;
}
