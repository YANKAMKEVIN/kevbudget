import { useState } from 'preact/hooks';
import { parseAmount } from '../../domain/money';
import { demoState } from '../../demo/demo';
import { emptyState } from '../../store/defaults';
import { Logo } from '../components/Icon';
import { useApp, useStore } from '../context';

/** Premier lancement : découvrir avec un foyer d'exemple, ou commencer pour de vrai en deux champs. */
export function Welcome() {
  const [, dispatch] = useStore();
  const { now } = useApp();
  const [step, setStep] = useState<'intro' | 'setup'>('intro');
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');

  const start = (e: Event) => {
    e.preventDefault();
    const base = emptyState(now);
    dispatch({
      type: 'state/replace',
      state: {
        ...base,
        accounts: [{ ...base.accounts[0]!, openingBalance: parseAmount(balance || '0') ?? 0 }],
        settings: { ...base.settings, householdName: name.trim() || 'Mon foyer', onboarded: true },
      },
    });
  };

  return (
    <main class="welcome">
      <div class="box">
        <Logo />
        {step === 'intro' ? (
          <>
            <h1>Le budget du foyer, enfin serein.</h1>
            <p class="lead">Kevbudget suit vos dépenses, vos budgets, vos abonnements et vos projets d'épargne. Sans compte, sans publicité : tout reste sur votre appareil.</p>
            <ul>
              <li><span>🏦</span><span>Importez le relevé CSV de votre banque : tout se classe tout seul.</span></li>
              <li><span>🎯</span><span>Des budgets qui vous disent si vous êtes dans le rythme du mois.</span></li>
              <li><span>🔁</span><span>Les abonnements oubliés sont repérés pour vous.</span></li>
              <li><span>🐷</span><span>Combien mettre de côté chaque mois pour vos projets.</span></li>
            </ul>
            <div style={{ display: 'grid', gap: 10 }}>
              <button type="button" class="btn block" onClick={() => setStep('setup')} data-testid="start">Commencer mon budget</button>
              <button type="button" class="btn secondary block" onClick={() => dispatch({ type: 'state/replace', state: demoState(now) })} data-testid="demo">Explorer avec un foyer d'exemple</button>
            </div>
          </>
        ) : (
          <form onSubmit={start}>
            <h1>Faisons connaissance.</h1>
            <p class="lead">Deux informations suffisent. Tout se modifie ensuite dans les réglages.</p>
            <label class="field"><span>Nom du foyer</span><input class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="Famille Martin" name="foyer" maxLength={60} /></label>
            <label class="field"><span>Solde actuel du compte courant</span><input class="input num" inputMode="decimal" value={balance} onInput={(e) => setBalance(e.currentTarget.value)} placeholder="1 250,00" name="solde" /></label>
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button type="button" class="btn secondary" onClick={() => setStep('intro')}>Retour</button>
              <button type="submit" class="btn block" data-testid="create">C'est parti</button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
