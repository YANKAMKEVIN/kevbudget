import { useMemo, useState } from 'preact/hooks';
import { budgetLines, history, summarize, totalBalance } from '../../domain/budget';
import { addDays, dayLabel, monthOf } from '../../domain/dates';
import { forecast, insights } from '../../domain/insights';
import { formatEuros } from '../../domain/money';
import { upcoming } from '../../domain/subscriptions';
import type { IsoMonth } from '../../domain/types';
import { CatIcon } from '../components/CategoryPicker';
import { Donut, MonthBars } from '../components/Charts';
import { Money } from '../components/Money';
import { MonthSwitch } from '../components/MonthSwitch';
import { useApp, useCategories, useStore } from '../context';
import { BudgetBar } from './Budgets';

export function Dashboard({ month, setMonth, go }: { month: IsoMonth; setMonth: (m: IsoMonth) => void; go: (route: string) => void }) {
  const [state] = useStore();
  const { now } = useApp();
  const cats = useCategories();
  const isCurrent = month === monthOf(now);
  const s = useMemo(() => summarize(state, month, cats), [state, month, cats]);
  const hist = useMemo(() => history(state, month, 6), [state, month]);
  const fc = useMemo(() => forecast(state, month, now, s), [state, month, now, s]);
  const tips = useMemo(() => (isCurrent ? insights(state, month, now) : []), [state, month, now, isCurrent]);
  const lines = useMemo(() => budgetLines(state, month, isCurrent ? now : `${month}-31`, s).slice(0, 4), [state, month, now, s, isCurrent]);
  const dues = useMemo(() => upcoming(state.subscriptions, now, addDays(now, 10)).slice(0, 4), [state.subscriptions, now]);
  const [focus, setFocus] = useState<string | null>(null);

  const top = s.byCategory.slice(0, 6);
  const rest = s.byCategory.slice(6).reduce((a, c) => a + c.spent, 0);
  const slices = [
    ...top.map((c) => ({ id: c.categoryId, value: c.spent, color: cats.get(c.categoryId)?.color ?? '#999', label: cats.get(c.categoryId)?.name ?? '' })),
    ...(rest > 0 ? [{ id: 'rest', value: rest, color: 'var(--ink-3)', label: 'Autres' }] : []),
  ];
  const focused = slices.find((x) => x.id === focus);

  return (
    <>
      <header class="topbar">
        <div>
          <div class="eyebrow">{state.settings.householdName}</div>
          <h1>Le mois en un coup d'œil</h1>
        </div>
      </header>
      <div style={{ marginBottom: 14 }}>
        <MonthSwitch month={month} onChange={setMonth} />
      </div>

      <section class="card hero" aria-label="Résumé du mois">
        <div class="label">{isCurrent ? 'Reste du mois, estimé' : 'Solde du mois'}</div>
        <div class="big num" data-testid="hero-amount">{formatEuros(isCurrent ? fc.projectedNet : s.net, { round: true, sign: true })}</div>
        <div class="sub">
          {isCurrent
            ? [
                `${fc.daysLeft} jour${fc.daysLeft > 1 ? 's' : ''} restant${fc.daysLeft > 1 ? 's' : ''}`,
                fc.expectedIncome > 0 ? `${formatEuros(fc.expectedIncome, { round: true })} de rentrées attendues` : '',
                fc.scheduled > 0 ? `${formatEuros(fc.scheduled, { round: true })} de prélèvements à venir` : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : `${s.count} opérations`}
        </div>
        <div class="stats">
          <div class="stat"><span>Rentrées</span><b class="num">{formatEuros(s.income, { round: true })}</b></div>
          <div class="stat"><span>Dépenses</span><b class="num">{formatEuros(s.expenses, { round: true })}</b></div>
          <div class="stat"><span>Comptes</span><b class="num">{formatEuros(totalBalance(state, isCurrent ? undefined : `${month}-31`), { round: true })}</b></div>
        </div>
      </section>

      {tips.length > 0 && (
        <section class="insights" style={{ marginTop: 14 }} aria-label="Conseils">
          {tips.slice(0, 3).map((t) => (
            <div key={t.id} class={`insight ${t.tone}`} onClick={() => t.id === 'uncat' && go('operations?filtre=a-classer')} role={t.id === 'uncat' ? 'button' : undefined}>
              <span class="ic" aria-hidden="true">{t.icon}</span>
              <div>
                <b>{t.title}</b>
                <p>{t.body}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      <div class="grid-2" style={{ marginTop: 14 }}>
        <section class="card" aria-label="Où part l'argent">
          <h2>Où part l'argent <small>{monthOf(now) === month ? 'ce mois-ci' : ''}</small></h2>
          {s.expenses === 0 ? (
            <div class="empty"><div class="art">🌾</div><b>Rien de dépensé</b>Ajoutez une opération ou importez un relevé.</div>
          ) : (
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Donut slices={slices} center={{ value: formatEuros(focused?.value ?? s.expenses, { round: true }), label: focused?.label ?? 'dépensés' }} />
              <ul class="list" style={{ flex: 1, minWidth: 180 }}>
                {slices.map((x) => (
                  <li key={x.id}>
                    <button type="button" class="row" style={{ padding: '6px 2px' }} onMouseEnter={() => setFocus(x.id)} onMouseLeave={() => setFocus(null)} onClick={() => (x.id === 'rest' ? go('operations') : go(`operations?cat=${x.id}`))}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: x.color, flex: 'none' }} />
                      <span class="grow" style={{ fontSize: 13.5 }}>{x.label}</span>
                      <span class="num" style={{ fontSize: 13.5, fontWeight: 600 }}>{formatEuros(x.value, { round: true })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section class="card" aria-label="Six derniers mois">
          <h2>
            Six derniers mois
            <small>
              <span style={{ color: 'var(--forest-2)' }}>■</span> rentrées <span style={{ color: 'var(--brass)', marginLeft: 6 }}>■</span> dépenses
            </small>
          </h2>
          <MonthBars months={hist} active={month} onPick={setMonth} />
        </section>
      </div>

      <div class="grid-2" style={{ marginTop: 14 }}>
        <section class="card" aria-label="Budgets">
          <h2>Budgets <button type="button" class="btn ghost small" onClick={() => go('budgets')}>Tout voir</button></h2>
          {lines.length === 0 ? (
            <p class="muted">Fixez quelques plafonds mensuels pour garder le cap.</p>
          ) : (
            lines.map((l) => <BudgetBar key={l.categoryId} line={l} category={cats.get(l.categoryId)} compact />)
          )}
        </section>
        <section class="card" aria-label="Prochains prélèvements">
          <h2>Prochains prélèvements <button type="button" class="btn ghost small" onClick={() => go('abonnements')}>Gérer</button></h2>
          {dues.length === 0 ? (
            <p class="muted">Rien de prévu dans les 10 prochains jours.</p>
          ) : (
            <ul class="list">
              {dues.map((d) => (
                <li class="row" key={d.subscription.id + d.date}>
                  <CatIcon category={cats.get(d.subscription.categoryId)} size={36} />
                  <div class="grow">
                    <div class="title">{d.subscription.name}</div>
                    <div class="meta">{dayLabel(d.date, now)}</div>
                  </div>
                  <Money cents={-d.subscription.amount} class="amount" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
