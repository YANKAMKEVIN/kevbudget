import { formatEuros } from '../../domain/money';
import type { Cents } from '../../domain/types';

export function Money({ cents, round, sign, colored, class: cls = '' }: { cents: Cents; round?: boolean; sign?: boolean; colored?: boolean; class?: string }) {
  const tone = colored && cents > 0 ? ' pos' : '';
  return <span class={`num ${cls}${tone}`}>{formatEuros(cents, { round, sign })}</span>;
}
