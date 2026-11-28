import { monthLabel, monthOf, shiftMonth } from '../../domain/dates';
import type { IsoMonth } from '../../domain/types';
import { useApp } from '../context';
import { Icon } from './Icon';

export function MonthSwitch({ month, onChange }: { month: IsoMonth; onChange: (m: IsoMonth) => void }) {
  const { now } = useApp();
  const current = monthOf(now);
  return (
    <div class="month-switch" role="group" aria-label="Choisir le mois">
      <button type="button" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Mois précédent">
        <Icon name="left" size={18} />
      </button>
      <span aria-live="polite">{monthLabel(month)}</span>
      <button type="button" onClick={() => onChange(shiftMonth(month, 1))} disabled={month >= current} aria-label="Mois suivant">
        <Icon name="right" size={18} />
      </button>
    </div>
  );
}
