import { useMemo, useState } from 'preact/hooks';
import { addDays, dayLabel, isValidIso, monthLabel, monthOf } from '../../domain/dates';
import { newId } from '../../domain/ids';
import { formatEuros, parseAmount, sum } from '../../domain/money';
import { detectRecurring, FREQUENCY_LABEL, monthlyCost, upcoming, type Candidate } from '../../domain/subscriptions';
import type { Frequency, Subscription } from '../../domain/types';
import { CategoryPicker, CatIcon } from '../components/CategoryPicker';
import { Money } from '../components/Money';
import { Sheet } from '../components/Sheet';
import { useApp, useCategories, useStore } from '../context';

const FREQS: Frequency[] = ['weekly', 'monthly', 'quarterly', 'yearly'];
const FREQ_SHORT: Record<Frequency, string> = { weekly: 'Semaine', monthly: 'Mois', quarterly: 'Trimestre', yearly: 'Année' };

function SubscriptionEditor({ sub, onClose }: { sub: Subscription; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { toast } = useApp();
  const isNew = !state.subscriptions.some((s) => s.id === sub.id);
  const [draft, setDraft] = useState(sub);
  const [amount, setAmount] = useState(sub.amount ? String(sub.amount / 100).replace('.', ',') : '');
  const [error, setError] = useState('');
  const set = (patch: Partial<Subscription>) => setDraft({ ...draft, ...patch });
  const submit = (e: Event) => {
    e.preventDefault();
    const cents = parseAmount(amount);
    if (!draft.name.trim()) return setError('Nommez cet abonnement.');
    if (!cents) return setError('Indiquez le montant prélevé.');
    if (!isValidIso(draft.nextDue)) return setError('Date de prochaine échéance invalide.');
    dispatch({ type: 'sub/upsert', sub: { ...draft, name: draft.name.trim(), amount: Math.abs(cents), matcher: draft.matcher.trim() || draft.name.trim().toLowerCase() } }, 'Abonnement rétabli');
    toast(isNew ? `${draft.name} ajouté aux abonnements` : 'Abonnement mis à jour', true);
    onClose();
  };
  return (
    <Sheet title={isNew ? 'Nouvel abonnement' : draft.name} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label class="field">
          <span>Nom</span>
          <input class="input" value={draft.name} onInput={(e) => set({ name: e.currentTarget.value })} placeholder="Netflix, salle de sport…" name="nom" />
        </label>
        <div class="grid-2" style={{ gap: 12 }}>
          <label class="field">
            <span>Montant</span>
            <input class="input num" inputMode="decimal" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} placeholder="13,49" name="montant" />
          </label>
          <label class="field">
            <span>Prochaine échéance</span>
            <input class="input" type="date" value={draft.nextDue} onInput={(e) => set({ nextDue: e.currentTarget.value })} />
          </label>
        </div>
        <div class="field">
          <span>Fréquence</span>
          <div class="seg">
            {FREQS.map((f) => (
              <button key={f} type="button" aria-pressed={draft.frequency === f} onClick={() => set({ frequency: f })}>{FREQ_SHORT[f]}</button>
            ))}
          </div>
        </div>
        <label class="field">
          <span>Mot repéré sur le relevé</span>
          <input class="input" value={draft.matcher} onInput={(e) => set({ matcher: e.currentTarget.value })} placeholder="netflix" />
        </label>
        <div class="field">
          <span>Catégorie</span>
          <CategoryPicker categories={state.categories} value={draft.categoryId} kinds={['expense']} onChange={(id) => set({ categoryId: id })} />
        </div>
        {error && <p role="alert" class="status-over" style={{ fontWeight: 600 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {!isNew && (
            <>
              <button type="button" class="btn danger" onClick={() => (dispatch({ type: 'sub/delete', id: sub.id }, 'Abonnement rétabli'), toast('Abonnement supprimé', true), onClose())}>Supprimer</button>
              <button type="button" class="btn secondary" onClick={() => set({ active: !draft.active })}>{draft.active ? 'Mettre en pause' : 'Réactiver'}</button>
            </>
          )}
          <button type="submit" class="btn" style={{ flex: 1 }}>Enregistrer</button>
        </div>
      </form>
    </Sheet>
  );
}

export function Subscriptions() {
  const [state, dispatch] = useStore();
  const { now, toast } = useApp();
  const cats = useCategories();
  const [editing, setEditing] = useState<Subscription | null>(null);
  const active = state.subscriptions.filter((s) => s.active);
  const paused = state.subscriptions.filter((s) => !s.active);
  const monthly = sum(active.map(monthlyCost));
  const dues = useMemo(() => upcoming(state.subscriptions, now, addDays(now, 30)), [state.subscriptions, now]);
  const candidates = useMemo(() => detectRecurring(state.transactions, state.subscriptions).filter((c) => cats.get(c.categoryId)?.kind === 'expense').slice(0, 6), [state.transactions, state.subscriptions, cats]);

  const adopt = (c: Candidate) => {
    dispatch({ type: 'sub/upsert', sub: { id: newId('sub'), name: c.name, amount: c.amount, frequency: c.frequency, nextDue: c.nextDue, categoryId: c.categoryId, matcher: c.matcher, active: true } }, 'Ajout annulé');
    toast(`${c.name} suivi comme abonnement`, true);
  };
  const blank = (): Subscription => ({ id: newId('sub'), name: '', amount: 0, frequency: 'monthly', nextDue: now, categoryId: 'cat_abonnements', matcher: '', active: true });
  const sorted = [...active].sort((a, b) => monthlyCost(b) - monthlyCost(a));

  return (
    <>
      <header class="topbar">
        <div>
          <div class="eyebrow">Prélèvements récurrents</div>
          <h1>Abonnements & charges</h1>
        </div>
        <button type="button" class="btn small" onClick={() => setEditing(blank())}>+ Ajouter</button>
      </header>

      <section class="card hero" aria-label="Coût des abonnements">
        <div class="label">Chaque mois</div>
        <div class="big num" data-testid="subs-monthly">{formatEuros(monthly, { round: true })}</div>
        <div class="sub">soit {formatEuros(monthly * 12, { round: true })} par an pour {active.length} abonnement{active.length > 1 ? 's' : ''}</div>
      </section>

      {candidates.length > 0 && (
        <section class="card" style={{ background: 'var(--brass-soft)', borderColor: 'transparent' }} aria-label="Abonnements détectés">
          <h2>🔍 Prélèvements réguliers repérés</h2>
          <p class="muted" style={{ marginTop: -6, fontSize: 13 }}>Suivez-les pour les voir dans l'échéancier et la prévision de fin de mois.</p>
          <ul class="list">
            {candidates.map((c) => (
              <li class="row" key={c.matcher} data-candidate={c.matcher}>
                <CatIcon category={cats.get(c.categoryId)} size={36} />
                <div class="grow">
                  <div class="title">{c.name}</div>
                  <div class="meta">{formatEuros(c.amount)} {FREQUENCY_LABEL[c.frequency]} · vu {c.occurrences} fois</div>
                </div>
                <button type="button" class="btn small" onClick={() => adopt(c)}>Suivre</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div class="grid-2" style={{ marginTop: 14 }}>
        <section class="card" aria-label="Mes abonnements">
          <h2>Suivis</h2>
          {sorted.length === 0 && <div class="empty"><div class="art">📺</div><b>Aucun abonnement suivi</b>Ajoutez-en un, ou importez un relevé pour qu'ils soient repérés.</div>}
          <ul class="list">
            {[...sorted, ...paused].map((s) => (
              <li key={s.id}>
                <button type="button" class="row" onClick={() => setEditing(s)} style={{ opacity: s.active ? 1 : 0.5 }} data-sub={s.id}>
                  <CatIcon category={cats.get(s.categoryId)} size={36} />
                  <div class="grow">
                    <div class="title">{s.name}</div>
                    <div class="meta">{s.active ? `${formatEuros(s.amount)} ${FREQUENCY_LABEL[s.frequency]}` : 'En pause'}</div>
                  </div>
                  <span class="num" style={{ textAlign: 'right' }}>
                    <b>{formatEuros(monthlyCost(s))}</b>
                    <div class="muted" style={{ fontSize: 11.5 }}>par mois</div>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section class="card" aria-label="Échéancier">
          <h2>Les 30 prochains jours <small>{formatEuros(sum(dues.map((d) => d.subscription.amount)), { round: true })}</small></h2>
          {dues.length === 0 && <p class="muted">Aucune échéance prévue.</p>}
          <ul class="list">
            {dues.map((d) => (
              <li class="row" key={d.subscription.id + d.date}>
                <div style={{ width: 44, textAlign: 'center', flex: 'none' }}>
                  <div class="display" style={{ fontSize: 20, fontWeight: 600, lineHeight: 1 }}>{Number(d.date.slice(8))}</div>
                  <div class="muted" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{monthLabel(monthOf(d.date), true)}</div>
                </div>
                <div class="grow">
                  <div class="title">{d.subscription.name}</div>
                  <div class="meta">{dayLabel(d.date, now)}</div>
                </div>
                <Money cents={-d.subscription.amount} class="amount" />
              </li>
            ))}
          </ul>
        </section>
      </div>
      {editing && <SubscriptionEditor sub={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
