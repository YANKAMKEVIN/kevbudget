import { useState } from 'preact/hooks';
import { addMonths, dayLabel, isValidIso, monthLabel, monthOf } from '../../domain/dates';
import { goalProgress } from '../../domain/goals';
import { newId } from '../../domain/ids';
import { formatEuros, parseAmount, sum } from '../../domain/money';
import { PALETTE } from '../../domain/categories';
import type { Goal } from '../../domain/types';
import { Ring } from '../components/Charts';
import { Sheet } from '../components/Sheet';
import { useApp, useStore } from '../context';

const ICONS = ['🎯', '⛵', '🛟', '🚲', '🏡', '🚗', '🎓', '🎄', '💍', '👶', '✈️', '🛋️'];

function GoalEditor({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { toast, now } = useApp();
  const isNew = !state.goals.some((g) => g.id === goal.id);
  const [d, setD] = useState(goal);
  const [target, setTarget] = useState(goal.target ? String(goal.target / 100) : '');
  const [error, setError] = useState('');
  const submit = (e: Event) => {
    e.preventDefault();
    const cents = parseAmount(target);
    if (!d.name.trim()) return setError('Nommez votre objectif.');
    if (!cents || cents <= 0) return setError('Fixez un montant à atteindre.');
    if (d.deadline && (!isValidIso(d.deadline) || d.deadline < now)) return setError("L'échéance doit être dans le futur.");
    dispatch({ type: 'goal/upsert', goal: { ...d, name: d.name.trim(), target: cents } }, 'Objectif rétabli');
    toast(isNew ? 'Objectif créé' : 'Objectif mis à jour', true);
    onClose();
  };
  return (
    <Sheet title={isNew ? 'Nouvel objectif' : d.name} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div class="chips" style={{ marginBottom: 12 }} role="group" aria-label="Icône">
          {ICONS.map((i) => (
            <button key={i} type="button" aria-pressed={d.icon === i} onClick={() => setD({ ...d, icon: i })} style={{ fontSize: 18 }}>{i}</button>
          ))}
        </div>
        <label class="field">
          <span>Nom</span>
          <input class="input" value={d.name} onInput={(e) => setD({ ...d, name: e.currentTarget.value })} placeholder="Vacances d'été" name="nom" />
        </label>
        <div class="grid-2" style={{ gap: 12 }}>
          <label class="field">
            <span>Montant à atteindre</span>
            <input class="input num" inputMode="decimal" value={target} onInput={(e) => setTarget(e.currentTarget.value)} placeholder="2 400" name="cible" />
          </label>
          <label class="field">
            <span>Échéance (facultatif)</span>
            <input class="input" type="date" value={d.deadline ?? ''} min={now} onInput={(e) => setD({ ...d, deadline: e.currentTarget.value || undefined })} />
          </label>
        </div>
        {error && <p role="alert" class="status-over" style={{ fontWeight: 600 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10 }}>
          {!isNew && <button type="button" class="btn danger" onClick={() => (dispatch({ type: 'goal/delete', id: goal.id }, 'Objectif rétabli'), toast('Objectif supprimé', true), onClose())}>Supprimer</button>}
          <button type="submit" class="btn block">Enregistrer</button>
        </div>
      </form>
    </Sheet>
  );
}

function Contribute({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const [, dispatch] = useStore();
  const { toast } = useApp();
  const [value, setValue] = useState('');
  const [withdraw, setWithdraw] = useState(false);
  const submit = (e: Event) => {
    e.preventDefault();
    const cents = parseAmount(value);
    if (!cents) return;
    dispatch({ type: 'goal/contribute', id: goal.id, amount: withdraw ? -Math.abs(cents) : Math.abs(cents) }, 'Versement annulé');
    toast(withdraw ? `${formatEuros(Math.abs(cents))} retirés de ${goal.name}` : `${formatEuros(Math.abs(cents))} mis de côté pour ${goal.name} 🎉`, true);
    onClose();
  };
  return (
    <Sheet title={`${goal.icon} ${goal.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <div class="seg" style={{ marginBottom: 8 }}>
          <button type="button" aria-pressed={!withdraw} onClick={() => setWithdraw(false)}>Mettre de côté</button>
          <button type="button" aria-pressed={withdraw} onClick={() => setWithdraw(true)}>Retirer</button>
        </div>
        <input class="amount-input num" inputMode="decimal" placeholder="0 €" value={value} onInput={(e) => setValue(e.currentTarget.value)} aria-label="Montant" name="versement" />
        <div class="chips" style={{ justifyContent: 'center', margin: '8px 0 16px' }}>
          {[20, 50, 100, 200].map((v) => (
            <button key={v} type="button" onClick={() => setValue(String(v))}>{v} €</button>
          ))}
        </div>
        <button type="submit" class="btn block">Valider</button>
      </form>
    </Sheet>
  );
}

export function Goals() {
  const [state] = useStore();
  const { now } = useApp();
  const [editing, setEditing] = useState<Goal | null>(null);
  const [giving, setGiving] = useState<Goal | null>(null);
  const saved = sum(state.goals.map((g) => g.saved));
  const target = sum(state.goals.map((g) => g.target));
  const blank = (): Goal => ({ id: newId('goal'), name: '', icon: '🎯', target: 0, saved: 0, color: PALETTE[state.goals.length % PALETTE.length] ?? '#6f8f4e', deadline: addMonths(now, 12) });

  return (
    <>
      <header class="topbar">
        <div>
          <div class="eyebrow">Projets du foyer</div>
          <h1>Épargne</h1>
        </div>
        <button type="button" class="btn small" onClick={() => setEditing(blank())}>+ Objectif</button>
      </header>
      <section class="card hero" aria-label="Épargne totale">
        <div class="label">Mis de côté</div>
        <div class="big num">{formatEuros(saved, { round: true })}</div>
        <div class="sub">{target > 0 ? `${Math.round((saved / target) * 100)} % de vos ${state.goals.length} objectifs` : 'Créez un premier objectif pour donner un cap à votre épargne.'}</div>
      </section>
      {state.goals.length === 0 && (
        <div class="card empty" style={{ marginTop: 14 }}>
          <div class="art">🐷</div>
          <b>Un projet en tête ?</b>Vacances, fonds d'urgence, vélo… Kevbudget calcule combien mettre de côté chaque mois.
          <div style={{ marginTop: 14 }}><button type="button" class="btn" onClick={() => setEditing(blank())}>Créer un objectif</button></div>
        </div>
      )}
      <div class="grid-2" style={{ marginTop: 14 }}>
        {state.goals.map((g) => {
          const p = goalProgress(g, now);
          return (
            <section class="card" key={g.id} data-goal={g.id} aria-label={g.name} style={{ marginTop: 0 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <Ring ratio={p.ratio} color={g.color}>{g.icon}</Ring>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <button type="button" onClick={() => setEditing(g)} style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                    <div class="display" style={{ fontSize: 18, fontWeight: 600 }}>{g.name}</div>
                  </button>
                  <div class="num" style={{ fontSize: 14 }}>
                    <b>{formatEuros(g.saved, { round: true })}</b> <span class="muted">sur {formatEuros(g.target, { round: true })}</span>
                  </div>
                  <div style={{ marginTop: 6 }}>
                    {p.done ? (
                      <span class="pill good">Objectif atteint 🎉</span>
                    ) : p.late ? (
                      <span class="pill bad">Échéance passée</span>
                    ) : p.monthlyNeeded !== null ? (
                      <span class="pill">{formatEuros(p.monthlyNeeded, { round: true })} / mois jusqu'en {monthLabel(monthOf(g.deadline ?? now))}</span>
                    ) : (
                      <span class="pill">Sans échéance · reste {formatEuros(p.remaining, { round: true })}</span>
                    )}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button type="button" class="btn small" style={{ flex: 1 }} onClick={() => setGiving(g)} data-contribute={g.id}>+ Mettre de côté</button>
                <button type="button" class="btn small secondary" onClick={() => setEditing(g)}>Modifier</button>
              </div>
              {g.deadline && <div class="muted" style={{ fontSize: 12, marginTop: 8 }}>Échéance : {dayLabel(g.deadline, now)}</div>}
            </section>
          );
        })}
      </div>
      {editing && <GoalEditor goal={editing} onClose={() => setEditing(null)} />}
      {giving && <Contribute goal={giving} onClose={() => setGiving(null)} />}
    </>
  );
}
