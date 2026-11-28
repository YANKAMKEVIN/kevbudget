import type { State, Transaction } from '../src/domain/types';
import { emptyState } from '../src/store/defaults';

let n = 0;
export function tx(date: string, amount: number, categoryId: string, label = 'Opération', extra: Partial<Transaction> = {}): Transaction {
  return { id: `t${++n}`, accountId: 'acc_principal', date, amount, label, categoryId, ...extra };
}

export function state(txs: Transaction[] = [], patch: Partial<State> = {}): State {
  return { ...emptyState('2026-01-01'), transactions: txs, ...patch };
}
