import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Feuille modale : glisse du bas sur mobile, centrée sur grand écran. Échap et clic extérieur ferment. */
export function Sheet({ title, onClose, children, label }: { title: string; onClose: () => void; children: ComponentChildren; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.grab)');
    first?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div class="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={label ?? title} ref={ref}>
        <div class="grab" />
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}
