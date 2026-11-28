import type { Category, Rule } from './types';

export const UNCATEGORIZED = 'cat_a_classer';
export const INCOME_OTHER = 'cat_revenus_autres';
export const TRANSFER = 'cat_virement_interne';
export const SAVINGS = 'cat_epargne';

/** Palette éditoriale : tons de terre, d'encre et de laiton, lisibles en clair comme en sombre. */
export const PALETTE = ['#c8643b', '#d99a2b', '#6f8f4e', '#2f7d74', '#3c6e9e', '#6b5ca5', '#a8507a', '#8a6a4f', '#4f7f9f', '#b5843a', '#5a8a6a', '#9c5b4a'];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_courses', name: 'Courses', icon: '🧺', color: '#6f8f4e', kind: 'expense' },
  { id: 'cat_logement', name: 'Logement', icon: '🏠', color: '#8a6a4f', kind: 'expense' },
  { id: 'cat_energie', name: 'Énergie & eau', icon: '💡', color: '#d99a2b', kind: 'expense' },
  { id: 'cat_transport', name: 'Transport', icon: '🚗', color: '#3c6e9e', kind: 'expense' },
  { id: 'cat_sante', name: 'Santé', icon: '🩺', color: '#2f7d74', kind: 'expense' },
  { id: 'cat_enfants', name: 'Enfants', icon: '🧸', color: '#a8507a', kind: 'expense' },
  { id: 'cat_restos', name: 'Restos & sorties', icon: '🍽️', color: '#c8643b', kind: 'expense' },
  { id: 'cat_abonnements', name: 'Abonnements', icon: '📺', color: '#6b5ca5', kind: 'expense' },
  { id: 'cat_telecom', name: 'Téléphone & internet', icon: '📶', color: '#4f7f9f', kind: 'expense' },
  { id: 'cat_shopping', name: 'Shopping', icon: '🛍️', color: '#9c5b4a', kind: 'expense' },
  { id: 'cat_loisirs', name: 'Loisirs & vacances', icon: '🏖️', color: '#b5843a', kind: 'expense' },
  { id: 'cat_assurances', name: 'Assurances', icon: '🛡️', color: '#5a8a6a', kind: 'expense' },
  { id: 'cat_impots', name: 'Impôts & taxes', icon: '🏛️', color: '#7a6e64', kind: 'expense' },
  { id: 'cat_cadeaux', name: 'Cadeaux & dons', icon: '🎁', color: '#b0555f', kind: 'expense' },
  { id: UNCATEGORIZED, name: 'À classer', icon: '❔', color: '#9a948c', kind: 'expense', locked: true },
  { id: 'cat_salaire', name: 'Salaires', icon: '💼', color: '#2f7d74', kind: 'income' },
  { id: 'cat_aides', name: 'Aides & allocations', icon: '🤝', color: '#3c6e9e', kind: 'income' },
  { id: INCOME_OTHER, name: 'Autres revenus', icon: '✨', color: '#d99a2b', kind: 'income', locked: true },
  { id: SAVINGS, name: 'Épargne', icon: '🐷', color: '#6f8f4e', kind: 'transfer', locked: true },
  { id: TRANSFER, name: 'Virement interne', icon: '🔁', color: '#9a948c', kind: 'transfer', locked: true },
];

/** Règles de départ couvrant les enseignes et prélèvements les plus courants en France. */
const SEED: Record<string, string[]> = {
  cat_courses: ['carrefour', 'leclerc', 'auchan', 'intermarche', 'intermarché', 'lidl', 'aldi', 'monoprix', 'franprix', 'casino', 'super u', 'hyper u', 'picard', 'biocoop', 'grand frais', 'naturalia', 'boulangerie', 'netto'],
  cat_logement: ['loyer', 'foncia', 'nexity', 'syndic', 'credit immo', 'prêt immo', 'pret immo', 'castorama', 'leroy merlin', 'ikea'],
  cat_energie: ['edf', 'engie', 'totalenergies electricite', 'veolia', 'suez', 'eau de', 'ekwateur', 'gaz'],
  cat_transport: ['sncf', 'ratp', 'navigo', 'total', 'esso', 'shell', 'bp ', 'avia', 'uber', 'bolt', 'blablacar', 'autoroute', 'vinci', 'sanef', 'aprr', 'parking', 'indigo'],
  cat_sante: ['pharmacie', 'docteur', 'dr ', 'medecin', 'médecin', 'dentiste', 'doctolib', 'laboratoire', 'opticien', 'kiné'],
  cat_enfants: ['creche', 'crèche', 'cantine', 'nounou', 'pajemploi', 'ecole', 'école', 'okaidi', 'vertbaudet', 'jouet', 'king jouet', 'cultura'],
  cat_restos: ['restaurant', 'resto', 'mcdo', 'mcdonald', 'burger king', 'kfc', 'deliveroo', 'uber eats', 'just eat', 'starbucks', 'cafe', 'café', 'brasserie', 'pizza', 'cinema', 'cinéma', 'ugc', 'pathe', 'pathé'],
  cat_abonnements: ['netflix', 'spotify', 'disney', 'canal+', 'canal plus', 'prime video', 'amazon prime', 'deezer', 'apple.com/bill', 'youtube premium', 'molotov', 'audible', 'icloud', 'google one', 'adobe', 'microsoft 365', 'salle de sport', 'basic fit', 'basic-fit', 'fitness park'],
  cat_telecom: ['orange', 'sfr', 'bouygues', 'free mobile', 'free telecom', 'sosh', 'red by sfr', 'b&you'],
  cat_shopping: ['amazon', 'fnac', 'darty', 'zara', 'h&m', 'decathlon', 'kiabi', 'cdiscount', 'vinted', 'leboncoin', 'boulanger', 'sephora', 'action'],
  cat_loisirs: ['airbnb', 'booking', 'voyage', 'hotel', 'hôtel', 'center parcs', 'steam', 'playstation', 'nintendo', 'parc asterix', 'disneyland'],
  cat_assurances: ['assurance', 'maif', 'macif', 'matmut', 'axa', 'allianz', 'mutuelle', 'harmonie', 'groupama', 'gmf'],
  cat_impots: ['dgfip', 'impot', 'impôt', 'tresor public', 'trésor public', 'taxe'],
  cat_salaire: ['salaire', 'paie', 'vir sepa recu', 'traitement'],
  cat_aides: ['caf', 'allocation', 'cpam', 'ameli', 'pole emploi', 'france travail'],
  [SAVINGS]: ['livret a', 'ldds', 'pel', 'epargne', 'épargne', 'assurance vie'],
};

export const DEFAULT_RULES: Rule[] = Object.entries(SEED).flatMap(([categoryId, patterns]) =>
  patterns.map((pattern) => ({ id: `rule_${categoryId}_${pattern.replace(/\W+/g, '_')}`, pattern, categoryId, learned: false })),
);
