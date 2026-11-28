import { useEffect, useState } from 'preact/hooks';
import { toCsvField } from '../../csv/parse';
import { PALETTE } from '../../domain/categories';
import { totalBalance, accountBalance } from '../../domain/budget';
import { newId } from '../../domain/ids';
import { formatEuros, parseAmount } from '../../domain/money';
import type { Account, Category, Settings as S } from '../../domain/types';
import { demoState } from '../../demo/demo';
import { emptyState } from '../../store/defaults';
import { load, serialize } from '../../store/save';
import { CatIcon } from '../components/CategoryPicker';
import { Icon } from '../components/Icon';
import { ImportSheet } from '../components/ImportSheet';
import { Sheet } from '../components/Sheet';
import { useApp, useStore } from '../context';

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function AccountEditor({ account, onClose }: { account: Account; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { toast } = useApp();
  const isNew = !state.accounts.some((a) => a.id === account.id);
  const [name, setName] = useState(account.name);
  const [opening, setOpening] = useState(String(account.openingBalance / 100).replace('.', ','));
  const [openedOn, setOpenedOn] = useState(account.openedOn);
  return (
    <Sheet title={isNew ? 'Nouveau compte' : account.name} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          dispatch({ type: 'account/upsert', account: { ...account, name: name.trim(), openingBalance: parseAmount(opening || '0') ?? 0, openedOn } }, 'Compte rétabli');
          toast(isNew ? 'Compte ajouté' : 'Compte mis à jour', true);
          onClose();
        }}
      >
        <label class="field"><span>Nom</span><input class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} name="compte" /></label>
        <div class="grid-2" style={{ gap: 12 }}>
          <label class="field"><span>Solde de départ</span><input class="input num" inputMode="decimal" value={opening} onInput={(e) => setOpening(e.currentTarget.value)} name="solde" /></label>
          <label class="field"><span>À la date du</span><input class="input" type="date" value={openedOn} onInput={(e) => setOpenedOn(e.currentTarget.value)} /></label>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {!isNew && state.accounts.length > 1 && (
            <button type="button" class="btn danger" onClick={() => (dispatch({ type: 'account/delete', id: account.id }, 'Compte rétabli'), toast('Compte et opérations supprimés', true), onClose())}>Supprimer</button>
          )}
          <button type="submit" class="btn block">Enregistrer</button>
        </div>
      </form>
    </Sheet>
  );
}

function CategoryEditor({ category, onClose }: { category: Category; onClose: () => void }) {
  const [state, dispatch] = useStore();
  const { toast } = useApp();
  const isNew = !state.categories.some((c) => c.id === category.id);
  const [d, setD] = useState(category);
  return (
    <Sheet title={isNew ? 'Nouvelle catégorie' : category.name} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!d.name.trim()) return;
          dispatch({ type: 'cat/upsert', category: { ...d, name: d.name.trim(), icon: d.icon.trim() || '•' } }, 'Catégorie rétablie');
          toast(isNew ? 'Catégorie créée' : 'Catégorie mise à jour', true);
          onClose();
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: 12 }}>
          <label class="field"><span>Icône</span><input class="input" style={{ textAlign: 'center', fontSize: 22, padding: 8 }} value={d.icon} maxLength={4} onInput={(e) => setD({ ...d, icon: e.currentTarget.value })} /></label>
          <label class="field"><span>Nom</span><input class="input" value={d.name} onInput={(e) => setD({ ...d, name: e.currentTarget.value })} name="categorie" /></label>
        </div>
        <div class="field">
          <span>Couleur</span>
          <div class="chips">
            {PALETTE.map((c) => (
              <button key={c} type="button" aria-pressed={d.color === c} aria-label={c} onClick={() => setD({ ...d, color: c })} style={{ width: 34, height: 34, padding: 0, background: c, borderColor: d.color === c ? 'var(--ink)' : 'transparent', borderWidth: 2 }} />
            ))}
          </div>
        </div>
        {isNew && (
          <div class="field">
            <span>Type</span>
            <div class="seg">
              <button type="button" aria-pressed={d.kind === 'expense'} onClick={() => setD({ ...d, kind: 'expense' })}>Dépense</button>
              <button type="button" aria-pressed={d.kind === 'income'} onClick={() => setD({ ...d, kind: 'income' })}>Rentrée</button>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', gap: 10 }}>
          {!isNew && !category.locked && (
            <button type="button" class="btn danger" onClick={() => (dispatch({ type: 'cat/delete', id: category.id }, 'Catégorie rétablie'), toast('Catégorie supprimée, ses opérations sont à classer', true), onClose())}>Supprimer</button>
          )}
          <button type="submit" class="btn block">Enregistrer</button>
        </div>
      </form>
    </Sheet>
  );
}

export function Settings() {
  const [state, dispatch] = useStore();
  const { now, toast, persistence, store } = useApp();
  const [sheet, setSheet] = useState<null | 'import' | 'reset'>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [backups, setBackups] = useState<string[]>([]);
  const set = (patch: Partial<S>) => dispatch({ type: 'settings/set', patch });

  useEffect(() => {
    void store.flush().then(() => persistence.backups().then(setBackups));
  }, [persistence, store]);

  const exportJson = () => download(`kevbudget-${now}.json`, JSON.stringify(serialize(state), null, 1), 'application/json');
  const exportCsv = () => {
    const cat = new Map(state.categories.map((c) => [c.id, c.name]));
    const acc = new Map(state.accounts.map((a) => [a.id, a.name]));
    const lines = ['Date;Libellé;Montant;Catégorie;Compte;Note', ...state.transactions.map((t) => [t.date, t.label, (t.amount / 100).toFixed(2).replace('.', ','), cat.get(t.categoryId) ?? '', acc.get(t.accountId) ?? '', t.note ?? ''].map(toCsvField).join(';'))];
    download(`kevbudget-operations-${now}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  };
  const importJson = async (file: File | undefined) => {
    if (!file) return;
    const res = load(await file.text());
    if (!res.ok) return toast(res.error);
    dispatch({ type: 'state/replace', state: res.state }, 'Restauration annulée');
    toast(`Sauvegarde restaurée${res.repaired ? ` (${res.repaired} élément(s) réparé(s))` : ''}`, true);
  };
  const restore = async (day: string) => {
    const res = await persistence.restoreBackup(day);
    if (!res.ok) return toast(res.error);
    dispatch({ type: 'state/replace', state: res.state }, 'Restauration annulée');
    toast(`Copie du ${day.split('-').reverse().join('/')} restaurée`, true);
  };

  return (
    <>
      <header class="topbar">
        <div><div class="eyebrow">Tout reste sur cet appareil</div><h1>Réglages</h1></div>
      </header>

      <section class="card" aria-label="Relevés bancaires">
        <h2>Relevés bancaires</h2>
        <p class="muted" style={{ marginTop: -4 }}>Importez un export CSV : les doublons sont ignorés et chaque opération est classée automatiquement.</p>
        <button type="button" class="btn block" onClick={() => setSheet('import')} data-testid="open-import"><Icon name="upload" /> Importer un relevé CSV</button>
      </section>

      <section class="card" aria-label="Foyer">
        <h2>Foyer</h2>
        <label class="field"><span>Nom du foyer</span><input class="input" value={state.settings.householdName} maxLength={60} onChange={(e) => set({ householdName: e.currentTarget.value || 'Mon foyer' })} name="foyer" /></label>
        <label class="field">
          <span>Le mois budgétaire commence le</span>
          <select class="input" value={state.settings.monthStartDay} onChange={(e) => set({ monthStartDay: Number(e.currentTarget.value) })}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d === 1 ? '1er (mois calendaire)' : `${d} (jour de paie)`}</option>)}
          </select>
        </label>
        <div class="field">
          <span>Apparence</span>
          <div class="seg">
            {(['auto', 'light', 'dark'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={state.settings.theme === t} onClick={() => set({ theme: t })}>{{ auto: 'Auto', light: 'Clair', dark: 'Sombre' }[t]}</button>
            ))}
          </div>
        </div>
      </section>

      <section class="card" aria-label="Comptes">
        <h2>Comptes <small>Total {formatEuros(totalBalance(state), { round: true })}</small></h2>
        <ul class="list">
          {state.accounts.map((a) => (
            <li key={a.id}>
              <button type="button" class="row" onClick={() => setAccount(a)}>
                <span class="chip-icon" style={{ background: `color-mix(in srgb, ${a.color} 20%, transparent)` }}>🏦</span>
                <span class="grow title">{a.name}</span>
                <span class="num amount">{formatEuros(accountBalance(state, a.id))}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" class="btn ghost small" onClick={() => setAccount({ id: newId('acc'), name: '', openingBalance: 0, openedOn: now, color: PALETTE[state.accounts.length % PALETTE.length] ?? '#2f7d74' })}>+ Ajouter un compte</button>
      </section>

      <section class="card" aria-label="Catégories">
        <h2>Catégories <small>{state.rules.filter((r) => r.learned).length} marchand(s) appris</small></h2>
        <ul class="list">
          {state.categories.filter((c) => c.kind !== 'transfer').map((c) => (
            <li key={c.id}>
              <button type="button" class="row" onClick={() => setCategory(c)} style={{ padding: '8px 2px' }}>
                <CatIcon category={c} size={32} />
                <span class="grow">{c.name}</span>
                <span class="muted" style={{ fontSize: 12 }}>{c.kind === 'income' ? 'Rentrée' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" class="btn ghost small" onClick={() => setCategory({ id: newId('cat'), name: '', icon: '🏷️', color: PALETTE[0] ?? '#c8643b', kind: 'expense' })}>+ Nouvelle catégorie</button>
      </section>

      <section class="card" aria-label="Sauvegardes">
        <h2>Sauvegardes</h2>
        <p class="muted" style={{ marginTop: -4 }}>Kevbudget enregistre tout automatiquement et garde une copie par jour (les 5 dernières). Exportez de temps en temps pour garder une copie ailleurs.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" class="btn secondary small" onClick={exportJson} data-testid="export-json"><Icon name="download" size={18} /> Sauvegarde complète</button>
          <button type="button" class="btn secondary small" onClick={exportCsv}><Icon name="download" size={18} /> Opérations (CSV)</button>
          <label class="btn secondary small"><Icon name="upload" size={18} /> Restaurer un fichier<input type="file" accept=".json,application/json" class="sr-only" onChange={(e) => void importJson(e.currentTarget.files?.[0])} /></label>
        </div>
        {backups.length > 0 && (
          <ul class="list" style={{ marginTop: 10 }}>
            {backups.map((d) => (
              <li class="row" key={d} style={{ padding: '7px 2px' }}>
                <span class="grow" style={{ fontSize: 14 }}>Copie du {d.split('-').reverse().join('/')}</span>
                <button type="button" class="btn ghost small" onClick={() => void restore(d)}>Restaurer</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section class="card" aria-label="Zone sensible">
        <h2>Recommencer</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" class="btn secondary small" onClick={() => (dispatch({ type: 'state/replace', state: demoState(now) }, 'Retour à vos données'), toast('Foyer de démonstration chargé', true))}>Charger la démo</button>
          <button type="button" class="btn danger small" onClick={() => setSheet('reset')}>Tout effacer</button>
        </div>
      </section>
      <p class="muted" style={{ textAlign: 'center', fontSize: 12, margin: '22px 0 0' }}>Kevbudget · aucune donnée ne quitte votre appareil · aucun compte, aucun pistage</p>

      {sheet === 'import' && <ImportSheet onClose={() => setSheet(null)} />}
      {sheet === 'reset' && (
        <Sheet title="Tout effacer ?" onClose={() => setSheet(null)}>
          <p>Toutes les opérations, budgets, abonnements et objectifs de cet appareil seront supprimés. Pensez à exporter une sauvegarde avant.</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" class="btn secondary" onClick={() => setSheet(null)}>Annuler</button>
            <button type="button" class="btn danger block" onClick={() => (dispatch({ type: 'state/replace', state: { ...emptyState(now), settings: { ...emptyState(now).settings, onboarded: true } } }, 'Données rétablies'), toast('Tout a été effacé', true), setSheet(null))}>Tout effacer</button>
          </div>
        </Sheet>
      )}
      {account && <AccountEditor account={account} onClose={() => setAccount(null)} />}
      {category && <CategoryEditor category={category} onClose={() => setCategory(null)} />}
    </>
  );
}
