import { parseBankDate } from '../domain/dates';
import { parseAmount } from '../domain/money';
import { normalize } from '../domain/rules';

export interface Mapping {
  /** Index de la ligne d'en-tête (−1 si le fichier n'en a pas). */
  headerRow: number;
  date: number;
  /** Une ou plusieurs colonnes concaténées pour former le libellé. */
  label: number[];
  /** Colonne « montant » signé, ou paire débit/crédit. */
  amount: number | null;
  debit: number | null;
  credit: number | null;
  dateOrder: 'dmy' | 'mdy';
  /** Le débit est-il écrit en positif dans sa colonne ? (presque toujours vrai) */
  debitPositive: boolean;
  bank: string;
}

const DATE_KEYS = ['date operation', 'date de l operation', 'date op', 'dateop', 'date', 'started date', 'completed date', 'booking date', 'date comptable'];
const VALUE_DATE = ['date valeur', 'date de valeur', 'dateval', 'value date'];
const LABEL_KEYS = ['libelle', 'label', 'description', 'payee', 'beneficiaire', 'detail', 'intitule', 'nature', 'payment reference', 'counterparty', 'merchant'];
const AMOUNT_KEYS = ['montant', 'amount', 'somme', 'valeur'];
const DEBIT_KEYS = ['debit', 'debit euros', 'sortie', 'withdrawal'];
const CREDIT_KEYS = ['credit', 'credit euros', 'entree', 'deposit'];
const SKIP_LABEL = ['categorie', 'category', 'devise', 'currency', 'type', 'solde', 'balance', 'compte', 'account', 'state', 'fee', 'product', 'categoryparent', 'iban'];

const BANKS: { name: string; signature: string[] }[] = [
  { name: 'Boursorama', signature: ['dateop', 'dateval', 'supplierfound'] },
  { name: 'Revolut', signature: ['started date', 'completed date', 'product'] },
  { name: 'N26', signature: ['payee', 'payment reference', 'amount eur'] },
  { name: 'Crédit Agricole', signature: ['debit euros', 'credit euros'] },
  { name: 'BNP Paribas', signature: ['libelle court', 'type operation'] },
  { name: 'Société Générale', signature: ['detail de l ecriture'] },
  { name: 'Fortuneo', signature: ['date operation', 'date valeur', 'libelle', 'debit', 'credit'] },
];

const has = (cell: string, keys: string[]) => keys.some((k) => cell === k || cell.startsWith(`${k} `) || cell.endsWith(` ${k}`) || cell.includes(k));
const looksLikeDate = (c: string) => parseBankDate(c) !== null;
const looksLikeAmount = (c: string) => /\d/.test(c) && parseAmount(c) !== null;

function findHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const cells = (rows[i] ?? []).map(normalize);
    const hasDate = cells.some((c) => has(c, ['date']));
    const hasOther = cells.some((c) => has(c, [...LABEL_KEYS, ...AMOUNT_KEYS, ...DEBIT_KEYS]));
    if (hasDate && hasOther) return i;
  }
  return -1;
}

/** Sans en-tête : déduit les rôles des colonnes d'après le contenu des premières lignes. */
function inferFromData(rows: string[][]): Mapping | null {
  const sample = rows.slice(0, 30);
  const width = Math.max(...sample.map((r) => r.length));
  const score = (pred: (c: string) => boolean, col: number) => sample.filter((r) => pred(r[col] ?? '')).length / sample.length;
  let date = -1;
  for (let c = 0; c < width; c++) if (score(looksLikeDate, c) > 0.8) { date = c; break; }
  if (date < 0) return null;
  let amount = -1;
  for (let c = 0; c < width; c++) if (c !== date && !sample.every((r) => looksLikeDate(r[c] ?? '')) && score(looksLikeAmount, c) > 0.8) { amount = c; break; }
  if (amount < 0) return null;
  let label = -1;
  let longest = 0;
  for (let c = 0; c < width; c++) {
    if (c === date || c === amount) continue;
    const avg = sample.reduce((a, r) => a + (/[a-z]/i.test(r[c] ?? '') ? (r[c] ?? '').length : 0), 0) / sample.length;
    if (avg > longest) [label, longest] = [c, avg];
  }
  if (label < 0) return null;
  return { headerRow: -1, date, label: [label], amount, debit: null, credit: null, dateOrder: 'dmy', debitPositive: true, bank: 'Format détecté' };
}

/** Repère la ligne d'en-tête, les colonnes et la banque d'origine d'un relevé. */
export function detectMapping(rows: string[][]): Mapping | null {
  const h = findHeaderRow(rows);
  if (h < 0) return inferFromData(rows);
  const cells = (rows[h] ?? []).map(normalize);
  const pick = (keys: string[], exclude: number[] = []) => {
    for (const k of keys) {
      const i = cells.findIndex((c, j) => !exclude.includes(j) && (c === k || c.startsWith(k)));
      if (i >= 0) return i;
    }
    return cells.findIndex((c, j) => !exclude.includes(j) && has(c, keys));
  };
  const valueDate = pick(VALUE_DATE);
  const date = pick(DATE_KEYS, valueDate >= 0 ? [valueDate] : []);
  const debit = cells.findIndex((c) => has(c, DEBIT_KEYS) && !has(c, ['carte']));
  const credit = cells.findIndex((c) => has(c, CREDIT_KEYS));
  const amount = debit >= 0 && credit >= 0 ? -1 : pick(AMOUNT_KEYS);
  const used = [date, valueDate, debit, credit, amount];
  const labels = cells
    .map((c, i) => ({ c, i }))
    .filter(({ c, i }) => !used.includes(i) && has(c, LABEL_KEYS) && !SKIP_LABEL.some((s) => c.includes(s)))
    .map(({ i }) => i);
  // BNP / SG : « libellé court » + « libellé opération » se répètent souvent ; on garde le plus détaillé en premier.
  const label = labels.length > 2 ? labels.slice(-2) : labels;
  if (date < 0 || label.length === 0 || (amount < 0 && (debit < 0 || credit < 0))) return null;
  const bank = BANKS.find((b) => b.signature.every((s) => cells.some((c) => c.includes(s))))?.name ?? 'Banque';
  // Format américain (Revolut, N26 exportent en ISO ; certains outils en MM/JJ/AAAA).
  const data = rows.slice(h + 1, h + 40).map((r) => r[date] ?? '');
  const mdy = data.some((d) => /^\d{1,2}[/.-](\d{1,2})/.exec(d) && Number(/^\d{1,2}[/.-](\d{1,2})/.exec(d)?.[1]) > 12);
  const debitValues = debit >= 0 ? rows.slice(h + 1, h + 40).map((r) => parseAmount(r[debit] ?? '')).filter((x): x is number => x !== null && x !== 0) : [];
  return {
    headerRow: h,
    date,
    label,
    amount: amount >= 0 ? amount : null,
    debit: debit >= 0 && amount < 0 ? debit : null,
    credit: credit >= 0 && amount < 0 ? credit : null,
    dateOrder: mdy ? 'mdy' : 'dmy',
    debitPositive: debitValues.length === 0 || debitValues.filter((x) => x > 0).length >= debitValues.length / 2,
    bank,
  };
}
