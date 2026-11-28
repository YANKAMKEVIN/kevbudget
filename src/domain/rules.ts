import { UNCATEGORIZED, INCOME_OTHER } from './categories';
import { newId } from './ids';
import type { Cents, Rule } from './types';

/** Minuscule, sans accents, ponctuation réduite : base commune de toutes les comparaisons. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9&+. ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NOISE = /^(cb|carte|paiement|par|prlv|prelevement|sepa|vir|virement|achat|retrait|dab|facture|fac|de|du|la|le|les|des|inst|instantane|recu|emis|europeen|en|votre|faveur|x+\d*|\d.*)$/;

const STOP = /^(\d.*|x+\d*|\d*x+\d+.*)$/;
const ARTICLES = /^(de|du|la|le|les|des|l|d|a|au|aux|et)$/;

/** Mots significatifs d'un libellé : préfixes bancaires retirés, coupé aux dates et numéros de carte. */
function significantWords(label: string, max: number): string[] {
  const words = normalize(label).split(' ');
  let i = 0;
  while (i < words.length && (NOISE.test(words[i] ?? '') || (words[i] ?? '').length < 2)) i++;
  const out: string[] = [];
  for (; i < words.length && out.length < max; i++) {
    const w = words[i] ?? '';
    if (STOP.test(w)) break;
    out.push(w);
  }
  while (out.length && ARTICLES.test(out[out.length - 1] ?? '')) out.pop();
  return out;
}

/**
 * Extrait le « marchand » d'un libellé bancaire, sous forme de sous-chaîne contiguë
 * du libellé normalisé : « CB CARREFOUR MARKET 12/03 X4521 » → « carrefour market ».
 */
export function merchantKey(label: string): string {
  const words = significantWords(label, 3);
  // Deux mots suffisent, sauf s'il faut un troisième pour franchir un article (« table de lucien »).
  const n = words.length >= 3 && ARTICLES.test(words[1] ?? '') ? 3 : 2;
  return words.slice(0, n).join(' ');
}

/** Libellé lisible pour l'affichage : « CB CARREFOUR MARKET 12/03 » → « Carrefour Market ». */
export function prettyLabel(label: string): string {
  const key = significantWords(label, 4).join(' ');
  if (!key) return label.trim();
  return key.replace(/(^|\s)([a-z])/g, (_, s: string, c: string) => s + c.toUpperCase());
}

function matches(normLabel: string, pattern: string): boolean {
  const p = normalize(pattern);
  if (!p) return false;
  // Correspondance sur frontière de mot pour éviter « bp » dans « bpce » ou « edf » dans « medfit ».
  const idx = normLabel.indexOf(p);
  if (idx < 0) return false;
  const alnum = (c: string | undefined) => c !== undefined && /[a-z0-9]/.test(c);
  return !alnum(normLabel[idx - 1]) && !alnum(normLabel[idx + p.length]);
}

/**
 * Choisit la catégorie d'un libellé. Priorité : règles apprises, puis motif le plus long
 * (« assurance vie » l'emporte sur « assurance »). Sans correspondance : « À classer »
 * pour une dépense, « Autres revenus » pour une rentrée.
 */
export function categorize(label: string, amount: Cents, rules: readonly Rule[]): string {
  const norm = normalize(label);
  let best: Rule | undefined;
  let bestScore = -1;
  for (const r of rules) {
    if (!matches(norm, r.pattern)) continue;
    const score = (r.learned ? 1000 : 0) + normalize(r.pattern).length;
    if (score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  if (best) return best.categoryId;
  return amount >= 0 ? INCOME_OTHER : UNCATEGORIZED;
}

/**
 * Apprend d'une correction manuelle : crée ou remplace la règle du marchand.
 * Retourne la nouvelle liste (immuable) ; inchangée si le libellé n'a pas de marchand exploitable.
 */
export function learn(rules: readonly Rule[], label: string, categoryId: string): Rule[] {
  const key = merchantKey(label);
  if (key.length < 3) return [...rules];
  const kept = rules.filter((r) => !(r.learned && normalize(r.pattern) === key));
  return [...kept, { id: newId('rule'), pattern: key, categoryId, learned: true }];
}
