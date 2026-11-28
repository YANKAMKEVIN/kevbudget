import { parseBankDate } from '../domain/dates';
import { hash, newId } from '../domain/ids';
import { parseAmount } from '../domain/money';
import { categorize, normalize, prettyLabel } from '../domain/rules';
import type { Rule, Transaction } from '../domain/types';
import { detectMapping, type Mapping } from './detect';
import { parseCsv } from './parse';

export interface ImportIssue {
  line: number;
  reason: string;
}

export interface ImportPreview {
  mapping: Mapping;
  fresh: Transaction[];
  duplicates: number;
  issues: ImportIssue[];
  from: string | null;
  to: string | null;
}

/** Empreinte stable d'une opération : compte + date + montant + libellé + rang parmi les jumelles. */
export function importKey(accountId: string, date: string, amount: number, label: string, rank: number): string {
  return hash(`${accountId}|${date}|${amount}|${normalize(label)}|${rank}`);
}

function readAmount(row: string[], m: Mapping): number | null {
  if (m.amount !== null) return parseAmount(row[m.amount] ?? '');
  const d = (row[m.debit ?? -1] ?? '').trim();
  const c = (row[m.credit ?? -1] ?? '').trim();
  const debit = d ? parseAmount(d) : 0;
  const credit = c ? parseAmount(c) : 0;
  if (debit === null || credit === null) return null;
  if (!d && !c) return null;
  return Math.abs(credit) - (m.debitPositive ? Math.abs(debit) : -debit);
}

/**
 * Transforme les lignes d'un relevé en opérations prêtes à ajouter : dédoublonnage par empreinte,
 * catégorisation automatique, rapport des lignes illisibles. Ne modifie rien : c'est un aperçu.
 */
export function previewImport(
  rows: string[][],
  mapping: Mapping,
  accountId: string,
  existing: readonly Transaction[],
  rules: readonly Rule[],
): ImportPreview {
  const known = new Set(existing.filter((t) => t.importKey).map((t) => t.importKey));
  const ranks = new Map<string, number>();
  const fresh: Transaction[] = [];
  const issues: ImportIssue[] = [];
  let duplicates = 0;
  let from: string | null = null;
  let to: string | null = null;
  for (let i = mapping.headerRow + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const rawDate = row[mapping.date] ?? '';
    const date = parseBankDate(rawDate, mapping.dateOrder);
    const label = mapping.label.map((j) => row[j] ?? '').filter(Boolean).join(' · ').trim();
    const amount = readAmount(row, mapping);
    if (!date) {
      // Lignes de pied de relevé (« Solde au… ») : on les ignore sans bruit si elles n'ont pas de montant.
      if (rawDate || amount !== null) issues.push({ line: i + 1, reason: `date illisible « ${rawDate} »` });
      continue;
    }
    if (amount === null) {
      issues.push({ line: i + 1, reason: 'montant illisible' });
      continue;
    }
    if (amount === 0) continue;
    const base = `${date}|${amount}|${normalize(label)}`;
    const rank = ranks.get(base) ?? 0;
    ranks.set(base, rank + 1);
    const key = importKey(accountId, date, amount, label, rank);
    if (known.has(key)) {
      duplicates++;
      continue;
    }
    known.add(key);
    if (!from || date < from) from = date;
    if (!to || date > to) to = date;
    fresh.push({
      id: newId('tx'),
      accountId,
      date,
      amount,
      label: prettyLabel(label) || label || 'Opération',
      rawLabel: label || undefined,
      categoryId: categorize(label, amount, rules),
      importKey: key,
    });
  }
  fresh.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { mapping, fresh, duplicates, issues, from, to };
}

export type ReadResult = { ok: true; rows: string[][]; mapping: Mapping } | { ok: false; error: string };

/** Lit un relevé brut et détecte son format ; message clair si le fichier n'est pas exploitable. */
export function readStatement(text: string): ReadResult {
  const rows = parseCsv(text);
  if (rows.length === 0) return { ok: false, error: 'Le fichier est vide.' };
  const mapping = detectMapping(rows);
  if (!mapping) return { ok: false, error: "Colonnes introuvables : il faut au moins une date, un libellé et un montant (ou débit/crédit)." };
  return { ok: true, rows, mapping };
}
