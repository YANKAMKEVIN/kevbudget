import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../domain/categories';
import type { Settings, State } from '../domain/types';

export const DEFAULT_SETTINGS: Settings = {
  householdName: 'Mon foyer',
  currency: 'EUR',
  monthStartDay: 1,
  theme: 'auto',
  onboarded: false,
};

export function emptyState(openedOn: string): State {
  return {
    accounts: [{ id: 'acc_principal', name: 'Compte courant', openingBalance: 0, openedOn, color: '#2f7d74' }],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budgets: [],
    subscriptions: [],
    goals: [],
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    settings: { ...DEFAULT_SETTINGS },
  };
}
