import { useMemo, useState } from 'preact/hooks';
import { transactionsIn } from '../../domain/budget';
import { UNCATEGORIZED } from '../../domain/categories';
import { dayLabel } from '../../domain/dates';
import { formatEuros, sum } from '../../domain/money';
import { normalize } from '../../domain/rules';
import type { IsoMonth, Transaction } from '../../domain/types';
import { CatIcon } from '../components/CategoryPicker';
import { Icon } from '../components/Icon';
import { Money } from '../components/Money';
import { MonthSwitch } from '../components/MonthSwitch';
import { TransactionSheet } from '../components/TransactionSheet';
import { useApp, useCategories, useStore } from '../context';

const PAGE = 120;

export function Transactions({ month, setMonth, initialCat }: { month: IsoMonth; setMonth: (m: IsoMonth) => void; initialCat?: string }) {
  const [state] = useStore();
  const { now } = useApp();
  const cats = useCategories();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string | null>(initialCat ?? null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const q = normalize(query);

  // Une recherche porte sur tout l'historique ; sinon on reste sur le mois choisi.
  const list = useMemo(() => {
    const base = q ? state.transactions : transactionsIn(state, month);
    return base.filter((t) => (!cat || t.categoryId === cat) && (!q || normalize(`${t.label} ${t.rawLabel ?? ''} ${t.note ?? ''} ${cats.get(t.categoryId)?.name ?? ''}`).includes(q)));
  }, [state, month, q, cat, cats]);

  const groups = useMemo(() => {
    const out: { date: string; items: Transaction[] }[] = [];
    for (const t of list.slice(0, limit)) {
      const g = out[out.length - 1];
      if (g && g.date === t.date) g.items.push(t);
      else out.push({ date: t.date, items: [t] });
    }
    return out;
  }, [list, limit]);

  const usedCats = useMemo(() => {
    const ids = new Set(transactionsIn(state, month).map((t) => t.categoryId));
    return state.categories.filter((c) => ids.has(c.id));
  }, [state, month]);
  const uncategorized = transactionsIn(state, month).filter((t) => t.categoryId === UNCATEGORIZED).length;

  return (
    <>
      <header class="topbar">
        <div>
          <div class="eyebrow">{list.length} opération{list.length > 1 ? 's' : ''} · {formatEuros(sum(list.map((t) => t.amount)), { round: true, sign: true })}</div>
          <h1>Opérations</h1>
        </div>
        {!q && <MonthSwitch month={month} onChange={setMonth} />}
      </header>

      <div class="search" style={{ marginBottom: 10 }}>
        <Icon name="search" />
        <input class="input" type="search" placeholder="Rechercher dans tout l'historique…" value={query} onInput={(e) => setQuery(e.currentTarget.value)} aria-label="Rechercher" />
      </div>
      <div class="chips" role="group" aria-label="Filtrer par catégorie">
        <button type="button" aria-pressed={cat === null} onClick={() => setCat(null)}>Toutes</button>
        {uncategorized > 0 && (
          <button type="button" aria-pressed={cat === UNCATEGORIZED} onClick={() => setCat(cat === UNCATEGORIZED ? null : UNCATEGORIZED)} data-filter="a-classer">
            ❔ À classer · {uncategorized}
          </button>
        )}
        {usedCats
          .filter((c) => c.id !== UNCATEGORIZED)
          .map((c) => (
            <button type="button" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
              {c.icon} {c.name}
            </button>
          ))}
      </div>

      {groups.length === 0 ? (
        <div class="card empty">
          <div class="art">🧾</div>
          <b>{q || cat ? 'Aucun résultat' : 'Aucune opération ce mois-ci'}</b>
          {q || cat ? 'Essayez un autre mot ou retirez le filtre.' : 'Touchez + pour en ajouter, ou importez un relevé depuis les réglages.'}
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.date}>
            <div class="day-head">
              <span>{dayLabel(g.date, now)}</span>
              <span class="num">{formatEuros(sum(g.items.map((t) => t.amount)), { sign: true })}</span>
            </div>
            <div class="card" style={{ padding: '4px 14px' }}>
              <ul class="list">
                {g.items.map((t) => {
                  const c = cats.get(t.categoryId);
                  return (
                    <li key={t.id}>
                      <button type="button" class="row" onClick={() => setEditing(t)} data-tx={t.id}>
                        <CatIcon category={c} />
                        <div class="grow">
                          <div class="title">{t.label}</div>
                          <div class="meta">
                            {t.categoryId === UNCATEGORIZED ? <span class="pill warn" style={{ padding: '1px 8px' }}>À classer</span> : c?.name}
                            {t.subscriptionId && ' · 🔁'}
                            {t.note && ` · ${t.note}`}
                          </div>
                        </div>
                        <Money cents={t.amount} colored class="amount" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        ))
      )}
      {list.length > limit && (
        <button type="button" class="btn secondary block" style={{ marginTop: 14 }} onClick={() => setLimit(limit + PAGE)}>
          Afficher plus ({list.length - limit} restantes)
        </button>
      )}
      {editing && <TransactionSheet tx={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
