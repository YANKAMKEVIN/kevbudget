import { formatEuros } from '../../domain/money';
import { monthLabel } from '../../domain/dates';
import type { MonthSummary } from '../../domain/budget';

export interface Slice {
  id: string;
  value: number;
  color: string;
  label: string;
}

/** Anneau de répartition en SVG pur : pas de bibliothèque, net à toutes les tailles. */
export function Donut({ slices, size = 168, thickness = 22, center }: { slices: Slice[]; size?: number; thickness?: number; center?: { value: string; label: string } }) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2.5 : 0;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Répartition : ${slices.map((s) => `${s.label} ${formatEuros(s.value, { round: true })}`).join(', ')}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-2)" stroke-width={thickness} />
      {total > 0 &&
        slices.map((s) => {
          const len = (Math.max(0, s.value) / total) * c;
          const el = (
            <circle
              key={s.id}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              stroke-width={thickness}
              stroke-dasharray={`${Math.max(0, len - gap)} ${c}`}
              stroke-dashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              stroke-linecap="butt"
            />
          );
          offset += len;
          return el;
        })}
      {center && (
        <g text-anchor="middle">
          <text x="50%" y="48%" class="display" font-size="22" font-weight="600" fill="var(--ink)">
            {center.value}
          </text>
          <text x="50%" y="62%" font-size="11" fill="var(--ink-3)" letter-spacing="0.08em">
            {center.label.toUpperCase()}
          </text>
        </g>
      )}
    </svg>
  );
}

/** Barres revenus / dépenses des derniers mois. */
export function MonthBars({ months, height = 150, onPick, active }: { months: MonthSummary[]; height?: number; onPick?: (m: string) => void; active?: string }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expenses]));
  const w = 100 / months.length;
  return (
    <div>
      <svg width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img" aria-label="Revenus et dépenses par mois">
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2="100" y1={height * (1 - f) - 18} y2={height * (1 - f) - 18} stroke="var(--line)" stroke-width="0.4" vector-effect="non-scaling-stroke" stroke-dasharray="2 3" />
        ))}
        {months.map((m, i) => {
          const h = height - 22;
          const ih = (m.income / max) * h;
          const eh = (m.expenses / max) * h;
          const x = i * w + w * 0.18;
          const bw = w * 0.3;
          const dim = active && active !== m.month ? 0.45 : 1;
          return (
            <g key={m.month} opacity={dim} onClick={() => onPick?.(m.month)} style={{ cursor: onPick ? 'pointer' : 'default' }}>
              <rect x={i * w} y="0" width={w} height={height} fill="transparent" />
              <rect x={x} y={h - ih} width={bw} height={ih} rx="1.2" fill="var(--forest-2)" />
              <rect x={x + bw + w * 0.04} y={h - eh} width={bw} height={eh} rx="1.2" fill="var(--brass)" />
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${months.length}, 1fr)`, marginTop: -16 }}>
        {months.map((m) => (
          <span key={m.month} class="muted" style={{ textAlign: 'center', fontSize: 11.5, fontWeight: active === m.month ? 700 : 500, color: active === m.month ? 'var(--ink)' : undefined }}>
            {monthLabel(m.month, true)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Anneau de progression pour les objectifs. */
export function Ring({ ratio, color, size = 64, children }: { ratio: number; color: string; size?: number; children?: preact.ComponentChildren }) {
  const t = 7;
  const r = (size - t) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-2)" stroke-width={t} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} stroke-width={t} stroke-linecap="round" stroke-dasharray={`${c * Math.min(1, ratio)} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .6s' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: size * 0.34 }}>{children}</div>
    </div>
  );
}
