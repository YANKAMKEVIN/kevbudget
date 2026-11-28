import { useEffect, useState } from 'preact/hooks';
import { monthOf } from '../domain/dates';
import { Icon, Logo, type IconName } from './components/Icon';
import { TransactionSheet } from './components/TransactionSheet';
import { useApp, useStore } from './context';
import { Budgets } from './screens/Budgets';
import { Dashboard } from './screens/Dashboard';
import { Goals } from './screens/Goals';
import { Settings } from './screens/Settings';
import { Subscriptions } from './screens/Subscriptions';
import { Transactions } from './screens/Transactions';
import { Welcome } from './screens/Welcome';

const ROUTES: { id: string; label: string; short?: string; icon: IconName }[] = [
  { id: 'accueil', label: 'Accueil', icon: 'home' },
  { id: 'operations', label: 'Opérations', short: 'Opés', icon: 'list' },
  { id: 'budgets', label: 'Budgets', icon: 'gauge' },
  { id: 'abonnements', label: 'Abonnements', short: 'Abos', icon: 'repeat' },
  { id: 'epargne', label: 'Épargne', icon: 'piggy' },
  { id: 'reglages', label: 'Réglages', icon: 'gear' },
];

function parseHash(): { route: string; params: URLSearchParams } {
  const [path = '', query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { route: ROUTES.some((r) => r.id === path) ? path : 'accueil', params: new URLSearchParams(query) };
}

function useTheme(theme: 'auto' | 'light' | 'dark') {
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1714' : '#f5efe4');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

export function App() {
  const [state] = useStore();
  const { now } = useApp();
  const [{ route, params }, setLoc] = useState(parseHash);
  const [month, setMonth] = useState(monthOf(now));
  const [adding, setAdding] = useState(false);
  useTheme(state.settings.theme);

  useEffect(() => {
    const on = () => {
      setLoc(parseHash());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  if (!state.settings.onboarded) return <Welcome />;
  const go = (r: string) => (location.hash = `/${r}`);

  return (
    <div class="app">
      <nav class="nav" aria-label="Navigation principale">
        <div class="brand"><Logo size={34} /> Kevbudget</div>
        {ROUTES.map((r) => (
          <a key={r.id} href={`#/${r.id}`} aria-current={route === r.id ? 'page' : undefined} data-route={r.id}>
            <Icon name={r.icon} />
            <span class="long">{r.label}</span>
            <span class="short" aria-hidden="true">{r.short ?? r.label}</span>
          </a>
        ))}
      </nav>
      <main class="main" id="contenu">
        {route === 'accueil' && <Dashboard month={month} setMonth={setMonth} go={go} />}
        {route === 'operations' && (
          <Transactions key={params.toString()} month={month} setMonth={setMonth} initialCat={params.get('cat') ?? (params.get('filtre') === 'a-classer' ? 'cat_a_classer' : undefined)} />
        )}
        {route === 'budgets' && <Budgets month={month} setMonth={setMonth} />}
        {route === 'abonnements' && <Subscriptions />}
        {route === 'epargne' && <Goals />}
        {route === 'reglages' && <Settings />}
      </main>
      {(route === 'accueil' || route === 'operations') && (
        <button type="button" class="fab" onClick={() => setAdding(true)} aria-label="Ajouter une opération" data-testid="fab">
          <Icon name="plus" />
        </button>
      )}
      {adding && <TransactionSheet onClose={() => setAdding(false)} />}
    </div>
  );
}
