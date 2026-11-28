import type { Category, CategoryKind } from '../../domain/types';

export function CategoryPicker({ categories, value, onChange, kinds }: { categories: readonly Category[]; value: string; onChange: (id: string) => void; kinds: CategoryKind[] }) {
  return (
    <div class="cat-grid" role="group" aria-label="Catégorie">
      {categories
        .filter((c) => kinds.includes(c.kind))
        .map((c) => (
          <button type="button" key={c.id} aria-pressed={c.id === value} onClick={() => onChange(c.id)} data-cat={c.id}>
            <span class="e" aria-hidden="true">{c.icon}</span>
            {c.name}
          </button>
        ))}
    </div>
  );
}

export function CatIcon({ category, size = 40 }: { category: Category | undefined; size?: number }) {
  const color = category?.color ?? '#9a948c';
  return (
    <span class="chip-icon" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, width: size, height: size }} aria-hidden="true">
      {category?.icon ?? '•'}
    </span>
  );
}
