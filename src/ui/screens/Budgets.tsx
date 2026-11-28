import { useMemo, useState } from 'preact/hooks';
import { budgetLines, suggestBudget, summarize, type BudgetLine } from '../../domain/budget';
import { monthOf, periodOf } from '../../domain/dates';
import { formatEuros, parseAmount, sum } from '../../domain/money';
import type { Category, IsoMonth } from '../../domain/types';
import { CatIcon } from '../components/CategoryPicker';
import { MonthSwitch } from '../components/MonthSwitch';
import { Sheet } from '../components/Sheet';
import { useApp, useCategories, useStore } from '../context';

const STATUS_TEXT = { ok: 'Dans les clous', watch: 'À surveiller', over: 'Dépassé' } as const;
const STATUS_COLOR = { ok: 'var(--good)', watch: 'var(--warn)', over: 'var(--bad)' } as const;

export function BudgetBar({ line, category, compact, onClick }: { line: BudgetLine; category: Category | undefined; compact?: boolean; onClick?: () => void }) {
  const pct = Math.min(100, line.ratio * 100);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} class={onClick ? 'row' : undefined} onClick={onClick} style={{ display: 'block', padding: compact ? '8px 0' : '14px 2px', width: '100%' }} data-budget={line.categoryId}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        {!compact && <CatIcon category={category} size={34} />}
        <span style={{ flex: 1, fontWeight: 600, fontSize: compact ? 14 : 15 }}>
          {compact && <span aria-hidden="true">{category?.icon} </span>}
          {category?.name ?? 'Catégorie'}
        </span>
        <span class="num" style={{ fontSize: 13.5 }}>
          <b>{formatEuros(line.spent, { round: true })}</b>
          <span class="muted"> / {formatEuros(line.limit, { round: true })}</span>
        </span>
      </div>
      <div class="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(line.ratio * 100)} aria-label={`${category?.name} : ${Math.round(line.ratio * 100)} %`}>
        <i style={{ width: `${pct}%`, background: STATUS_COLOR[line.status] }} />
        {line.elapsed < 1 && <span class="pace" style={{ left: `${line.elapsed * 100}%` }} title="Rythme du mois" />}
      </div>
      {!compact && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12.5 }}>
          <span class={`status-${line.status}`} style={{ fontWeight: 650 }}>{STATUS_TEXT[line.status]}</span>
          <span class="muted num">{line.remaining >= 0 ? `Reste ${formatEuros(line.remaining, { round: true })}` : `${formatEuros(-line.remaining, { round: true })} de trop`}</span>
        </div>
      )}
    </Tag>
  );
}

function BudgetEditor({ category, month, onClose }: { category: Category; month: IsoMonth; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { toast } = useApp();
  const current = state.budgets.find((b) => b.categoryId === category.id)?.monthly ?? 0;
  const suggestion = suggestBudget(state, category.id, month);
  const [value, setValue] = useState(current ? String(current / 100) : '');
  const save = (cents: number) => {
    dispatch({ type: 'budget/set', budget: { categoryId: category.id, monthly: cents } }, 'Budget rétabli');
    toast(cents > 0 ? `Budget ${category.name} : ${formatEuros(cents, { round: true })} par mois` : `Budget ${category.name} retiré`, true);
    onClose();
  };
  return (
    <Sheet title={`${category.icon} ${category.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(Math.max(0, parseAmount(value || '0') ?? 0));
        }}
      >
        <label class="field">
          <span>Plafond mensuel</span>
          <input class="amount-input num" inputMode="decimal" value={value} onInput={(e) => setValue(e.currentTarget.value)} placeholder="0 €" name="plafond" />
        </label>
        {suggestion > 0 && (
          <button type="button" class="btn secondary block" style={{ marginBottom: 12 }} onClick={() => setValue(String(suggestion / 100))}>
            ✨ Proposer d'après mes 3 derniers mois : {formatEuros(suggestion, { round: true })}
          </button>
        )}
        <div style={{ display: 'flex', gap: 10 }}>
          {current > 0 && (
            <button type="button" class="btn danger" onClick={() => save(0)}>Retirer</button>
          )}
          <button type="submit" class="btn block">Enregistrer</button>
        </div>
      </form>
    </Sheet>
  );
}

export function Budgets({ month, setMonth }: { month: IsoMonth; setMonth: (m: IsoMonth) => void }) {
  const [state] = useStore();
  const { now } = useApp();
  const cats = useCategories();
  const [editing, setEditing] = useState<Category | null>(null);
  const isCurrent = month === monthOf(now);
  const on = isCurrent ? now : periodOf(month, state.settings.monthStartDay).to;
  const s = useMemo(() => summarize(state, month, cats), [state, month, cats]);
  const lines = useMemo(() => budgetLines(state, month, on, s), [state, month, on, s]);
  const totalLimit = sum(lines.map((l) => l.limit));
  const totalSpent = sum(lines.map((l) => l.spent));
  const spentBy = new Map(s.byCategory.map((c) => [c.categoryId, c.spent]));
  const free = state.categories.filter((c) => c.kind === 'expense' && !c.locked && !state.budgets.some((b) => b.categoryId === c.id));

  return (
    <>
      <header class="topbar">
        <div>
          <div class="eyebrow">Plafonds mensuels</div>
          <h1>Budgets</h1>
        </div>
        <MonthSwitch month={month} onChange={setMonth} />
      </header>

      {lines.length > 0 && (
        <section class="card" aria-label="Total des budgets">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <span class="muted" style={{ fontWeight: 600 }}>Total budgété</span>
            <span class="display num" style={{ fontSize: 24, fontWeight: 600 }}>
              {formatEuros(totalSpent, { round: true })} <span class="muted" style={{ fontSize: 16 }}>/ {formatEuros(totalLimit, { round: true })}</span>
            </span>
          </div>
          <div class="bar"><i style={{ width: `${Math.min(100, (totalSpent / Math.max(1, totalLimit)) * 100)}%`, background: totalSpent > totalLimit ? 'var(--bad)' : 'var(--forest-2)' }} /></div>
          <p class="muted" style={{ fontSize: 12.5, margin: '10px 0 0' }}>Le trait vertical marque où vous devriez en être au rythme du mois.</p>
        </section>
      )}

      <section class="card" aria-label="Budgets par catégorie">
        <h2>Par catégorie <small>touchez pour ajuster</small></h2>
        {lines.length === 0 && <div class="empty"><div class="art">🎯</div><b>Aucun budget pour l'instant</b>Choisissez une catégorie ci-dessous pour fixer un plafond.</div>}
        {lines.map((l) => (
          <BudgetBar key={l.categoryId} line={l} category={cats.get(l.categoryId)} onClick={() => setEditing(cats.get(l.categoryId) ?? null)} />
        ))}
      </section>

      {free.length > 0 && (
        <section class="card" aria-label="Catégories sans budget">
          <h2>Sans budget</h2>
          <ul class="list">
            {free.map((c) => (
              <li key={c.id}>
                <button type="button" class="row" onClick={() => setEditing(c)} data-free-cat={c.id}>
                  <CatIcon category={c} size={34} />
                  <div class="grow">
                    <div class="title">{c.name}</div>
                    <div class="meta num">{formatEuros(spentBy.get(c.id) ?? 0, { round: true })} ce mois-ci</div>
                  </div>
                  <span class="pill">+ Budget</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {editing && <BudgetEditor category={editing} month={month} onClose={() => setEditing(null)} />}
    </>
  );
}
