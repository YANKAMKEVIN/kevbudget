import { describe, expect, it } from 'vitest';
import { UNCATEGORIZED } from '../src/domain/categories';
import { checksumOk, load, MIGRATIONS, SAVE_VERSION, serialize } from '../src/store/save';
import { demoState } from '../src/demo/demo';
import { state, tx } from './helpers';

describe('sauvegarde versionnée', () => {
  it('aller-retour sans perte sur un foyer complet', () => {
    const s = demoState('2026-11-27');
    const file = serialize(s);
    expect(file.version).toBe(SAVE_VERSION);
    expect(checksumOk(file)).toBe(true);
    const res = load(JSON.stringify(file));
    expect(res.ok && res.state).toEqual(s);
    expect(res.ok && res.repaired).toBe(0);
  });

  it('migre une sauvegarde v1 (libellé brut dans la note)', () => {
    const v1 = {
      format: 'kevbudget',
      version: 1,
      savedAt: '2026-06-01T00:00:00Z',
      checksum: 'x',
      state: { ...state([{ ...tx('2026-05-02', -100, 'cat_courses', 'Lidl'), importKey: 'k', note: 'CB LIDL 02/05' }]), settings: { householdName: 'Nous', theme: 'dark', onboarded: true } },
    };
    const res = load(JSON.stringify(v1));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.migratedFrom).toBe(1);
    expect(res.state.transactions[0]?.rawLabel).toBe('CB LIDL 02/05');
    expect(res.state.transactions[0]?.note).toBeUndefined();
    expect(res.state.settings).toMatchObject({ householdName: 'Nous', theme: 'dark', monthStartDay: 1 });
  });

  it('chaîne plusieurs migrations dans l’ordre', () => {
    const order: number[] = [];
    const migrations = {
      1: (s: Record<string, unknown>) => (order.push(1), s),
      2: (s: Record<string, unknown>) => (order.push(2), s),
    };
    const res = load({ format: 'kevbudget', version: 1, state: state() }, migrations, 3);
    expect(res.ok).toBe(true);
    expect(order).toEqual([1, 2]);
  });

  it('refuse proprement ce qui n’est pas une sauvegarde', () => {
    expect(load('pas du json')).toMatchObject({ ok: false });
    expect(load('{"format":"autre","state":{}}')).toMatchObject({ ok: false });
    expect(load({ format: 'kevbudget', version: 0, state: {} })).toMatchObject({ ok: false });
    expect(load({ format: 'kevbudget', version: 99, state: {} })).toMatchObject({ ok: false, error: expect.stringContaining('plus récente') });
    expect(load({ format: 'kevbudget', version: 1, state: {} }, {}, 2)).toMatchObject({ ok: false, error: expect.stringContaining('Migration manquante') });
  });

  it('répare enregistrement par enregistrement au lieu de tout perdre', () => {
    const s = state([tx('2026-11-01', -100, 'cat_courses')]);
    const raw = JSON.parse(JSON.stringify(serialize(s)));
    raw.state.transactions.push({ id: 'bad', date: '2026-02-31', amount: 1 });
    raw.state.transactions.push({ id: 'nan', date: '2026-02-01', amount: 'douze' });
    raw.state.transactions.push({ id: 'orphan', date: '2026-02-01', amount: -5, categoryId: 'cat_disparue', accountId: 'acc_disparu' });
    raw.state.transactions.push('nimporte quoi');
    raw.state.categories = raw.state.categories.filter((c: { id: string }) => c.id !== UNCATEGORIZED);
    raw.state.budgets = 'cassé';
    raw.state.settings.monthStartDay = 99;
    const res = load(raw);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.transactions.map((t) => t.id)).toEqual([s.transactions[0]?.id, 'orphan']);
    const orphan = res.state.transactions[1];
    expect(orphan?.categoryId).toBe(UNCATEGORIZED);
    expect(orphan?.accountId).toBe('acc_principal');
    expect(res.state.categories.some((c) => c.id === UNCATEGORIZED)).toBe(true);
    expect(res.state.budgets).toEqual([]);
    expect(res.state.settings.monthStartDay).toBe(28);
    expect(res.repaired).toBeGreaterThanOrEqual(5);
  });

  it('détecte une sauvegarde modifiée à la main', () => {
    const file = serialize(state());
    file.state.settings.householdName = 'Trafiqué';
    expect(checksumOk(file)).toBe(false);
  });

  it('chaque version passée a sa migration', () => {
    for (let v = 1; v < SAVE_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function');
  });
});
