/** Montant en centimes (entier). Les dépenses sont négatives, les revenus positifs. */
export type Cents = number;
/** Date civile au format AAAA-MM-JJ (fuseau local, sans heure). */
export type IsoDate = string;
/** Mois au format AAAA-MM. */
export type IsoMonth = string;

export type CategoryKind = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  /** Catégorie système non supprimable (ex. « À classer »). */
  locked?: boolean;
}

export interface Account {
  id: string;
  name: string;
  /** Solde de départ en centimes, à la date `openedOn`. */
  openingBalance: Cents;
  openedOn: IsoDate;
  color: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  date: IsoDate;
  amount: Cents;
  label: string;
  /** Libellé brut du relevé bancaire, conservé pour les règles et la recherche. */
  rawLabel?: string;
  categoryId: string;
  note?: string;
  /** Empreinte stable pour dédoublonner les imports CSV. */
  importKey?: string;
  /** Identifiant d'abonnement si l'opération lui est rattachée. */
  subscriptionId?: string;
}

/** Plafond mensuel par catégorie (centimes, positif). */
export interface Budget {
  categoryId: string;
  monthly: Cents;
}

export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Subscription {
  id: string;
  name: string;
  /** Montant par échéance, positif. */
  amount: Cents;
  frequency: Frequency;
  nextDue: IsoDate;
  categoryId: string;
  /** Mot-clé repéré dans le libellé bancaire. */
  matcher: string;
  active: boolean;
}

export interface Goal {
  id: string;
  name: string;
  icon: string;
  target: Cents;
  saved: Cents;
  deadline?: IsoDate;
  color: string;
}

/** Règle de classement automatique : si le libellé contient `pattern`, alors `categoryId`. */
export interface Rule {
  id: string;
  pattern: string;
  categoryId: string;
  /** Règle apprise d'une correction manuelle (vs. règle par défaut). */
  learned: boolean;
}

export interface Settings {
  householdName: string;
  currency: 'EUR';
  /** Jour de début du mois budgétaire (1 = calendaire, 25 = paie du 25…). */
  monthStartDay: number;
  theme: 'auto' | 'light' | 'dark';
  onboarded: boolean;
}

export interface State {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  subscriptions: Subscription[];
  goals: Goal[];
  rules: Rule[];
  settings: Settings;
}
