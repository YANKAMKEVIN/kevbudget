import { SAVINGS } from '../domain/categories';
import { addDays, addMonths, daysInMonth, monthOf, shiftMonth } from '../domain/dates';
import { importKey } from '../csv/import';
import { categorize } from '../domain/rules';
import type { IsoDate, State, Transaction } from '../domain/types';
import { reconcileSubscriptions } from '../store/actions';
import { emptyState } from '../store/defaults';
import { rng } from './rng';

interface Line {
  day: number;
  label: string;
  amount: number;
}

/**
 * Foyer de démonstration : deux salaires, deux enfants, six mois d'historique réaliste.
 * Les libellés imitent de vrais relevés pour exercer le classement automatique.
 */
export function demoState(on: IsoDate, seed = 7): State {
  const r = rng(seed);
  const base = emptyState(addMonths(`${monthOf(on)}-01`, -6));
  const months = Array.from({ length: 7 }, (_, i) => shiftMonth(monthOf(on), i - 6));
  const txs: Transaction[] = [];
  const counts = new Map<string, number>();
  const push = (date: IsoDate, raw: string, amount: number) => {
    if (date > on) return;
    const k = `${date}|${amount}|${raw}`;
    const rank = counts.get(k) ?? 0;
    counts.set(k, rank + 1);
    const label = raw.replace(/^(CB|PRLV SEPA|VIR SEPA RECU|VIR)\s+/i, '').replace(/\s+\d{2}\/\d{2}$/, '');
    txs.push({
      id: `tx_demo_${txs.length}`,
      accountId: 'acc_principal',
      date,
      amount,
      label: label.replace(/\b([A-ZÀ-Ü])([A-ZÀ-Ü']+)/g, (_, a: string, b: string) => a + b.toLowerCase()),
      rawLabel: raw,
      categoryId: categorize(raw, amount, base.rules),
      importKey: importKey('acc_principal', date, amount, raw, rank),
    });
  };

  for (const m of months) {
    const [y = 2026, mo = 1] = m.split('-').map(Number);
    const dim = daysInMonth(y, mo);
    const d = (day: number) => `${m}-${String(Math.min(day, dim)).padStart(2, '0')}`;
    const fixed: Line[] = [
      { day: 25, label: 'VIR SEPA RECU SALAIRE ATELIERS DUVAL', amount: 265_000 },
      { day: 26, label: 'VIR SEPA RECU SALAIRE CLINIQUE DES LILAS', amount: 218_000 },
      { day: 5, label: 'VIR SEPA RECU CAF DE LA GIRONDE', amount: 14_850 },
      { day: 3, label: 'PRLV SEPA LOYER FONCIA BORDEAUX', amount: -112_000 },
      { day: 8, label: 'PRLV SEPA EDF CLIENTS PARTICULIERS', amount: -9_800 },
      { day: 12, label: 'PRLV SEPA VEOLIA EAU', amount: -3_150 },
      { day: 6, label: 'PRLV SEPA ORANGE SA FIBRE', amount: -4_299 },
      { day: 9, label: 'PRLV SEPA FREE MOBILE', amount: -1_998 },
      { day: 14, label: 'PRLV SEPA NETFLIX.COM', amount: -1_349 },
      { day: 2, label: 'PRLV SEPA SPOTIFY FAMILY', amount: -1_799 },
      { day: 10, label: 'PRLV SEPA MAIF ASSURANCE AUTO HABITATION', amount: -8_640 },
      { day: 15, label: 'PRLV SEPA HARMONIE MUTUELLE', amount: -6_420 },
      { day: 4, label: 'PRLV SEPA BASIC FIT', amount: -2_999 },
      { day: 7, label: 'PRLV SEPA CANTINE MAIRIE DE BORDEAUX', amount: -r.int(7_800, 9_600) },
      { day: 1, label: 'VIR LIVRET A EPARGNE', amount: -30_000 },
      { day: 20, label: 'PRLV SEPA DGFIP IMPOT PRELEVEMENT SOURCE', amount: -18_500 },
    ];
    for (const f of fixed) push(d(f.day), f.label, f.amount);
    if (mo % 3 === 0) push(d(18), 'PRLV SEPA DISNEY PLUS', -2_999);

    // Courses : 2 à 3 passages par semaine.
    for (let day = 1; day <= dim; day += r.int(2, 4)) {
      const shop = r.pick(['CB CARREFOUR MARKET', 'CB LIDL', 'CB LECLERC BORDEAUX LAC', 'CB BIOCOOP', 'CB BOULANGERIE LES BLES', 'CB PICARD']);
      const amount = shop.includes('BOULANGERIE') ? -r.int(450, 1_400) : -r.int(1_800, 11_500);
      push(d(day), `${shop} ${String(day).padStart(2, '0')}/${String(mo).padStart(2, '0')}`, amount);
    }
    // Carburant et transports.
    for (let k = 0; k < r.int(2, 3); k++) push(d(r.int(1, dim)), r.pick(['CB TOTAL ACCESS', 'CB ESSO EXPRESS', 'CB AVIA STATION']), -r.int(4_500, 7_800));
    push(d(r.int(1, 10)), 'CB TBM BORDEAUX METROPOLE', -r.int(1_200, 4_500));
    // Restos, sorties, livraisons.
    for (let k = 0; k < r.int(3, 6); k++) push(d(r.int(1, dim)), r.pick(['CB DELIVEROO', 'CB LA BRASSERIE DU PORT', 'CB MCDONALDS', 'CB UGC CINE CITE', 'CB PIZZA NAPOLI', 'CB STARBUCKS']), -r.int(900, 6_800));
    // Shopping, enfants, santé, imprévus.
    for (let k = 0; k < r.int(1, 3); k++) push(d(r.int(1, dim)), r.pick(['CB AMAZON EU', 'CB DECATHLON', 'CB FNAC', 'CB KIABI', 'CB ACTION']), -r.int(1_500, 9_000));
    if (r.chance(0.7)) push(d(r.int(1, dim)), r.pick(['CB OKAIDI', 'CB KING JOUET', 'CB VERTBAUDET']), -r.int(2_000, 6_500));
    for (let k = 0; k < r.int(1, 2); k++) push(d(r.int(1, dim)), r.pick(['CB PHARMACIE DU CENTRE', 'CB DR MARTIN PEDIATRE', 'CB OPTICIEN KRYS']), -r.int(800, 6_000));
    if (r.chance(0.5)) push(d(r.int(1, dim)), r.pick(['CB MARCHE DES CAPUCINS', 'CB SNCF CONNECT', 'CB AIRBNB']), -r.int(2_500, 24_000));
    if (r.chance(0.6)) push(d(r.int(1, dim)), 'CB LES PETITS PAINS DE MAMIE', -r.int(600, 1_600));
  }

  // Une dépense exceptionnelle le mois en cours pour que les conseils aient de quoi dire.
  push(addDays(on, -2), 'CB LA TABLE DE LUCIEN', -9_400);

  const today = on;
  const state: State = {
    ...base,
    accounts: [{ ...base.accounts[0]!, openingBalance: 182_000 }],
    transactions: txs.sort((a, b) => (a.date < b.date ? 1 : -1)),
    budgets: [
      { categoryId: 'cat_courses', monthly: 75_000 },
      { categoryId: 'cat_restos', monthly: 15_000 },
      { categoryId: 'cat_transport', monthly: 22_000 },
      { categoryId: 'cat_shopping', monthly: 12_000 },
      { categoryId: 'cat_enfants', monthly: 18_000 },
      { categoryId: 'cat_loisirs', monthly: 10_000 },
      { categoryId: 'cat_sante', monthly: 8_000 },
    ],
    subscriptions: [
      { id: 'sub_netflix', name: 'Netflix', amount: 1_349, frequency: 'monthly', nextDue: `${months[0]}-14`, categoryId: 'cat_abonnements', matcher: 'netflix', active: true },
      { id: 'sub_spotify', name: 'Spotify Family', amount: 1_799, frequency: 'monthly', nextDue: `${months[0]}-02`, categoryId: 'cat_abonnements', matcher: 'spotify', active: true },
      { id: 'sub_orange', name: 'Orange Fibre', amount: 4_299, frequency: 'monthly', nextDue: `${months[0]}-06`, categoryId: 'cat_telecom', matcher: 'orange', active: true },
      { id: 'sub_basicfit', name: 'Basic-Fit', amount: 2_999, frequency: 'monthly', nextDue: `${months[0]}-04`, categoryId: 'cat_abonnements', matcher: 'basic fit', active: true },
      { id: 'sub_amazon', name: 'Amazon Prime', amount: 6_990, frequency: 'yearly', nextDue: addMonths(today, 2), categoryId: 'cat_abonnements', matcher: 'amazon prime', active: true },
    ],
    goals: [
      { id: 'goal_vacances', name: 'Vacances en Bretagne', icon: '⛵', target: 240_000, saved: 135_000, deadline: addMonths(today, 7), color: '#3c6e9e' },
      { id: 'goal_urgence', name: "Fonds d'urgence", icon: '🛟', target: 600_000, saved: 410_000, color: '#2f7d74' },
      { id: 'goal_velo', name: 'Vélo cargo', icon: '🚲', target: 320_000, saved: 48_000, deadline: addMonths(today, 12), color: '#c8643b' },
    ],
    settings: { ...base.settings, householdName: 'Famille Martin', onboarded: true },
  };
  // Le virement vers le livret est classé comme épargne : il ne compte pas dans les dépenses.
  state.transactions = state.transactions.map((t) => (t.rawLabel?.includes('LIVRET A') ? { ...t, categoryId: SAVINGS } : t));
  return reconcileSubscriptions(state);
}
