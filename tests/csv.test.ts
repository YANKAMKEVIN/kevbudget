import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, UNCATEGORIZED } from '../src/domain/categories';
import { detectDelimiter, decodeBytes, parseCsv, toCsvField } from '../src/csv/parse';
import { previewImport, readStatement } from '../src/csv/import';

const fixture = (name: string) => decodeBytes(new Uint8Array(readFileSync(join(__dirname, 'fixtures', name))));

function importFile(name: string, existing: Parameters<typeof previewImport>[3] = []) {
  const read = readStatement(fixture(name));
  if (!read.ok) throw new Error(read.error);
  return previewImport(read.rows, read.mapping, 'acc_1', existing, DEFAULT_RULES);
}

describe('analyse CSV', () => {
  it('gère guillemets, guillemets doublés et sauts de ligne dans un champ', () => {
    const rows = parseCsv('a;b;c\n"x;y";"il a dit ""oui""";"ligne1\nligne2"\n', ';');
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x;y', 'il a dit "oui"', 'ligne1\nligne2'],
    ]);
  });
  it('ignore BOM, lignes vides et fins de ligne Windows', () => {
    expect(parseCsv('\uFEFFa;b\r\n\r\n1;2\r\n', ';')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
  it('détecte le séparateur', () => {
    expect(detectDelimiter('a;b;c\n1;2,5;3')).toBe(';');
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(detectDelimiter('"x,y";b\n"1,2";3')).toBe(';');
  });
  it('décode le Windows-1252 des vieux exports', () => {
    const bytes = new Uint8Array([0x44, 0xe9, 0x62, 0x69, 0x74]); // « Débit » en cp1252
    expect(decodeBytes(bytes)).toBe('Débit');
  });
  it('échappe les champs à l’export', () => {
    expect(toCsvField('simple')).toBe('simple');
    expect(toCsvField('a;b')).toBe('"a;b"');
    expect(toCsvField('dit "oui"')).toBe('"dit ""oui"""');
  });
});

describe('relevés des banques françaises', () => {
  it('Boursorama : en-tête, montants à virgule, montant entre guillemets', () => {
    const p = importFile('boursorama.csv');
    expect(p.mapping.bank).toBe('Boursorama');
    expect(p.fresh).toHaveLength(3);
    const byAmount = Object.fromEntries(p.fresh.map((t) => [t.amount, t]));
    expect(byAmount[-5432]?.categoryId).toBe('cat_courses');
    expect(byAmount[-1349]?.categoryId).toBe('cat_abonnements');
    expect(byAmount[265000]?.categoryId).toBe('cat_salaire');
    expect(p.from).toBe('2026-11-20');
    expect(p.to).toBe('2026-11-24');
  });

  it('Crédit Agricole : préambule, débit/crédit séparés, encodage Windows', () => {
    const p = importFile('credit_agricole.csv');
    expect(p.mapping.bank).toBe('Crédit Agricole');
    expect(p.fresh.map((t) => t.amount).sort((a, b) => a - b)).toEqual([-9800, -4510, 14850]);
    expect(p.fresh.find((t) => t.amount === -4510)?.label).toBe('Leclerc Bordeaux');
    expect(p.fresh.find((t) => t.amount === 14850)?.categoryId).toBe('cat_aides');
    expect(p.issues).toEqual([]);
  });

  it('BNP Paribas : ligne de compte avant l’en-tête, deux colonnes de libellé', () => {
    const p = importFile('bnp.csv');
    expect(p.mapping.bank).toBe('BNP Paribas');
    expect(p.fresh).toHaveLength(2);
    expect(p.fresh.find((t) => t.amount === -2345)?.categoryId).toBe('cat_courses');
    expect(p.fresh.find((t) => t.amount === 218000)?.categoryId).toBe('cat_salaire');
  });

  it('Société Générale : apostrophes dans les en-têtes, colonne devise ignorée', () => {
    const p = importFile('societe_generale.csv');
    expect(p.mapping.bank).toBe('Société Générale');
    expect(p.fresh.find((t) => t.amount === -8900)?.categoryId).toBe('cat_transport');
    expect(p.fresh.find((t) => t.amount === -4299)?.categoryId).toBe('cat_telecom');
  });

  it('Revolut : virgules, point décimal, dates ISO avec heure', () => {
    const p = importFile('revolut.csv');
    expect(p.mapping.bank).toBe('Revolut');
    expect(p.fresh.map((t) => t.date).sort()).toEqual(['2026-11-18', '2026-11-19', '2026-11-20']);
    expect(p.fresh.find((t) => t.amount === -2380)?.categoryId).toBe('cat_restos');
    expect(p.fresh.find((t) => t.amount === -1799)?.categoryId).toBe('cat_abonnements');
    expect(p.fresh.find((t) => t.amount === 50000)).toBeDefined();
  });

  it('N26 : tout entre guillemets', () => {
    const p = importFile('n26.csv');
    expect(p.mapping.bank).toBe('N26');
    expect(p.fresh.find((t) => t.amount === -3120)?.categoryId).toBe('cat_courses');
    expect(p.fresh.find((t) => t.amount === -1240)?.categoryId).toBe('cat_sante');
  });

  it('fichier sans en-tête : colonnes déduites du contenu', () => {
    const p = importFile('sans_entete.csv');
    expect(p.mapping.headerRow).toBe(-1);
    expect(p.fresh).toHaveLength(3);
    expect(p.fresh.find((t) => t.amount === 150000)?.categoryId).toBe('cat_salaire');
  });
});

describe('dédoublonnage et robustesse', () => {
  it('réimporter le même relevé n’ajoute rien', () => {
    const first = importFile('boursorama.csv');
    const again = importFile('boursorama.csv', first.fresh);
    expect(again.fresh).toHaveLength(0);
    expect(again.duplicates).toBe(3);
  });

  it('deux opérations identiques le même jour sont toutes deux gardées', () => {
    const text = 'Date;Libellé;Montant\n24/11/2026;CB CAFE DU COIN;-2,10\n24/11/2026;CB CAFE DU COIN;-2,10\n';
    const r = readStatement(text);
    if (!r.ok) throw new Error(r.error);
    const p = previewImport(r.rows, r.mapping, 'a', [], DEFAULT_RULES);
    expect(p.fresh).toHaveLength(2);
    // Un relevé qui chevauche le précédent n'ajoute que la nouveauté.
    const r2 = readStatement(text + '25/11/2026;CB CAFE DU COIN;-2,10\n');
    if (!r2.ok) throw new Error(r2.error);
    expect(previewImport(r2.rows, r2.mapping, 'a', p.fresh, DEFAULT_RULES).fresh).toHaveLength(1);
  });

  it('signale les lignes illisibles sans bloquer le reste', () => {
    const r = readStatement('Date;Libellé;Montant\n24/11/2026;OK;-1,00\n32/11/2026;Mauvaise date;-1,00\n25/11/2026;Mauvais montant;abc\nSolde final;;\n');
    if (!r.ok) throw new Error(r.error);
    const p = previewImport(r.rows, r.mapping, 'a', [], DEFAULT_RULES);
    expect(p.fresh).toHaveLength(1);
    expect(p.issues.map((i) => i.line)).toEqual([3, 4, 5]);
    expect(p.fresh[0]?.categoryId).toBe(UNCATEGORIZED);
  });

  it('refuse un fichier sans colonnes exploitables', () => {
    expect(readStatement('').ok).toBe(false);
    expect(readStatement('nom;prenom\nKevin;Y\n').ok).toBe(false);
  });

  it('le même relevé sur deux comptes donne des opérations distinctes', () => {
    const r = readStatement(fixture('n26.csv'));
    if (!r.ok) throw new Error(r.error);
    const a = previewImport(r.rows, r.mapping, 'a', [], DEFAULT_RULES);
    const b = previewImport(r.rows, r.mapping, 'b', a.fresh, DEFAULT_RULES);
    expect(b.fresh).toHaveLength(2);
  });
});
