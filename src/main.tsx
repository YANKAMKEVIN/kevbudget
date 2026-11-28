import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './style.css';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { summarize, totalBalance } from './domain/budget';
import { monthOf } from './domain/dates';
import { emptyState } from './store/defaults';
import { browserBackend, Persistence } from './store/storage';
import { Store } from './store/store';
import { App } from './ui/App';
import { AppProvider, todayFromUrl, type AppCtx } from './ui/context';

interface ToastState {
  id: number;
  message: string;
  undo: boolean;
}

function Root({ ctx, setToastFn }: { ctx: Omit<AppCtx, 'toast'>; setToastFn: (fn: AppCtx['toast']) => void }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show: AppCtx['toast'] = (message, undo = false) => {
    const id = Date.now();
    setToast({ id, message, undo });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), undo ? 5000 : 3200);
  };
  setToastFn(show);
  return (
    <AppProvider value={{ ...ctx, toast: show }}>
      <App />
      {toast && (
        <div class="toast" role="status" data-testid="toast">
          <span>{toast.message}</span>
          {toast.undo && ctx.store.undoLabel && (
            <button type="button" onClick={() => (ctx.store.undo(), setToast(null))}>Annuler</button>
          )}
        </div>
      )}
    </AppProvider>
  );
}

async function boot() {
  const now = todayFromUrl();
  const persistence = new Persistence(browserBackend());
  const restored = await persistence.restore().catch(() => ({ ok: false as const, error: 'stockage indisponible', source: 'none' as const }));
  const store = new Store(restored.ok ? restored.state : emptyState(now), persistence);
  let toast: AppCtx['toast'] = () => {};

  // Écrit immédiatement quand l'onglet passe en arrière-plan ou se ferme (mobile surtout).
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void store.flush());
  addEventListener('pagehide', () => void store.flush());

  render(<Root ctx={{ store, persistence, now }} setToastFn={(fn) => (toast = fn)} />, document.getElementById('app')!);

  if (restored.ok && restored.source === 'backup') {
    setTimeout(() => toast(`Sauvegarde abîmée : copie du ${restored.backupDate?.split('-').reverse().join('/')} restaurée`), 300);
  } else if (!restored.ok && restored.error !== 'aucune sauvegarde') {
    setTimeout(() => toast(restored.error), 300);
  }

  // Poignée de test pour le parcours automatisé (lecture seule + vidage de la sauvegarde).
  (window as unknown as { __kevbudget: unknown }).__kevbudget = {
    summary: () => {
      const s = store.state;
      const m = summarize(s, monthOf(now));
      return { transactions: s.transactions.length, budgets: s.budgets.length, subscriptions: s.subscriptions.length, goals: s.goals.length, balance: totalBalance(s), month: m, household: s.settings.householdName, onboarded: s.settings.onboarded, learned: s.rules.filter((r) => r.learned).length };
    },
    flush: () => store.flush(),
    backups: () => persistence.backups(),
  };

  if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

void boot();
