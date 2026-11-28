import { useState } from 'preact/hooks';
import { INCOME_OTHER, UNCATEGORIZED } from '../../domain/categories';
import { isValidIso } from '../../domain/dates';
import { newId } from '../../domain/ids';
import { formatEuros, parseAmount } from '../../domain/money';
import { categorize, merchantKey } from '../../domain/rules';
import type { Transaction } from '../../domain/types';
import { useApp, useStore } from '../context';
import { CategoryPicker } from './CategoryPicker';
import { Sheet } from './Sheet';

/** Saisie ou modification d'une opération. Le classement se propose tout seul d'après le libellé. */
export function TransactionSheet({ tx, onClose }: { tx?: Transaction; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { now, toast } = useApp();
  const [kind, setKind] = useState<'expense' | 'income'>(tx && tx.amount > 0 ? 'income' : 'expense');
  const [amount, setAmount] = useState(tx ? formatEuros(Math.abs(tx.amount)).replace(/\s?€/, '').replace(/[\u00a0\u202f]/g, ' ') : '');
  const [label, setLabel] = useState(tx?.label ?? '');
  const [date, setDate] = useState(tx?.date ?? now);
  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? UNCATEGORIZED);
  const [touchedCat, setTouchedCat] = useState(!!tx);
  const [accountId, setAccountId] = useState(tx?.accountId ?? state.accounts[0]?.id ?? '');
  const [note, setNote] = useState(tx?.note ?? '');
  const [error, setError] = useState('');

  const onLabel = (v: string) => {
    setLabel(v);
    if (!touchedCat) setCategoryId(categorize(v, kind === 'income' ? 1 : -1, state.rules));
  };
  const onKind = (k: 'expense' | 'income') => {
    setKind(k);
    if (!touchedCat) setCategoryId(k === 'income' ? categorize(label, 1, state.rules) : categorize(label, -1, state.rules));
    else if (k === 'income' && state.categories.find((c) => c.id === categoryId)?.kind === 'expense') setCategoryId(INCOME_OTHER);
  };

  const submit = (e: Event) => {
    e.preventDefault();
    const cents = parseAmount(amount);
    if (cents === null || cents === 0) return setError('Indiquez un montant, par exemple 12,50.');
    if (!label.trim()) return setError('Donnez un libellé à cette opération.');
    if (!isValidIso(date)) return setError('Date invalide.');
    const signed = kind === 'income' ? Math.abs(cents) : -Math.abs(cents);
    const next: Transaction = {
      ...(tx ?? { id: newId('tx') }),
      accountId,
      date,
      amount: signed,
      label: label.trim(),
      categoryId,
      ...(note.trim() ? { note: note.trim() } : { note: undefined }),
    };
    if (tx) {
      const learnIt = tx.categoryId !== categoryId && merchantKey(tx.rawLabel ?? tx.label).length >= 3;
      dispatch({ type: 'tx/update', tx: next, learn: learnIt }, 'Modification annulée');
      if (learnIt) {
        const cat = state.categories.find((c) => c.id === categoryId);
        toast(`Retenu : « ${merchantKey(tx.rawLabel ?? tx.label)} » ira dans ${cat?.name ?? 'cette catégorie'}`, true);
      } else toast('Opération mise à jour', true);
    } else {
      dispatch({ type: 'tx/add', tx: next }, 'Ajout annulé');
      toast('Opération ajoutée', true);
    }
    onClose();
  };

  const remove = () => {
    if (!tx) return;
    dispatch({ type: 'tx/delete', id: tx.id }, 'Suppression annulée');
    toast('Opération supprimée', true);
    onClose();
  };

  return (
    <Sheet title={tx ? "Modifier l'opération" : 'Nouvelle opération'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div class="seg" style={{ marginBottom: 10 }}>
          <button type="button" aria-pressed={kind === 'expense'} onClick={() => onKind('expense')}>Dépense</button>
          <button type="button" aria-pressed={kind === 'income'} onClick={() => onKind('income')}>Rentrée</button>
        </div>
        <label class="field" style={{ marginBottom: 6 }}>
          <span class="sr-only">Montant en euros</span>
          <input class="amount-input num" inputMode="decimal" placeholder="0,00 €" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} name="montant" autoComplete="off" style={{ color: kind === 'income' ? 'var(--good)' : 'var(--ink)' }} />
        </label>
        <label class="field">
          <span>Libellé</span>
          <input class="input" value={label} onInput={(e) => onLabel(e.currentTarget.value)} placeholder="Boulangerie, loyer, cantine…" name="libelle" maxLength={80} />
        </label>
        <div class="grid-2" style={{ gap: 12 }}>
          <label class="field">
            <span>Date</span>
            <input class="input" type="date" value={date} max={now} onInput={(e) => setDate(e.currentTarget.value)} name="date" />
          </label>
          {state.accounts.length > 1 && (
            <label class="field">
              <span>Compte</span>
              <select class="input" value={accountId} onChange={(e) => setAccountId(e.currentTarget.value)}>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div class="field">
          <span>Catégorie</span>
          <CategoryPicker categories={state.categories} value={categoryId} kinds={kind === 'income' ? ['income', 'transfer'] : ['expense', 'transfer']} onChange={(id) => (setCategoryId(id), setTouchedCat(true))} />
        </div>
        <label class="field">
          <span>Note (facultatif)</span>
          <input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={140} />
        </label>
        {tx?.rawLabel && <p class="muted" style={{ fontSize: 12, marginTop: -6 }}>Relevé : {tx.rawLabel}</p>}
        {error && <p role="alert" class="status-over" style={{ fontWeight: 600 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          {tx && (
            <button type="button" class="btn danger" onClick={remove}>Supprimer</button>
          )}
          <button type="submit" class="btn block">{tx ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
      </form>
    </Sheet>
  );
}
