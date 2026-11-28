import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { CURRENT_KEY, indexedDbBackend, MAX_BACKUPS, memoryBackend, Persistence } from '../src/store/storage';
import { Store } from '../src/store/store';
import { state, tx } from './helpers';

const clock = (iso: string) => {
  let d = new Date(iso);
  return { now: () => d, set: (x: string) => (d = new Date(x)) };
};

describe('persistance', () => {
  it('sauve puis restaure', async () => {
    const p = new Persistence(memoryBackend());
    const s = state([tx('2026-11-01', -100, 'cat_courses')]);
    await p.save(s);
    const r = await p.restore();
    expect(r.ok && r.source).toBe('current');
    expect(r.ok && r.state).toEqual(s);
  });

  it('premier lancement : aucune sauvegarde', async () => {
    expect(await new Persistence(memoryBackend()).restore()).toMatchObject({ ok: false, source: 'none', error: 'aucune sauvegarde' });
  });

  it('garde une copie par jour, 5 au maximum', async () => {
    const c = clock('2026-11-01T10:00:00Z');
    const p = new Persistence(memoryBackend(), c.now);
    for (let d = 1; d <= 8; d++) {
      c.set(`2026-11-0${d}T10:00:00Z`);
      await p.save(state());
      await p.save(state());
    }
    const days = await p.backups();
    expect(days).toHaveLength(MAX_BACKUPS);
    expect(days[0]).toBe('2026-11-08');
  });

  it('sauvegarde courante corrompue → repli sur la copie de secours la plus récente', async () => {
    const b = memoryBackend();
    const c = clock('2026-11-01T10:00:00Z');
    const p = new Persistence(b, c.now);
    await p.save(state([tx('2026-11-01', -100, 'cat_courses', 'Hier')]));
    c.set('2026-11-02T10:00:00Z');
    await p.save(state([tx('2026-11-02', -200, 'cat_courses', 'Aujourd’hui')]));
    // Écriture interrompue : le fichier courant et la copie du jour sont tronqués.
    const text = b.data.get(CURRENT_KEY)!;
    b.data.set(CURRENT_KEY, text.slice(0, 40));
    b.data.set('save:backup:2026-11-02', text.slice(0, 40));
    const r = await p.restore();
    expect(r.ok).toBe(true);
    expect(r.source).toBe('backup');
    expect(r.backupDate).toBe('2026-11-01');
    expect(r.ok && r.state.transactions[0]?.label).toBe('Hier');
  });

  it('tout est illisible → erreur explicite', async () => {
    const b = memoryBackend({ [CURRENT_KEY]: '{oups' });
    expect(await new Persistence(b).restore()).toMatchObject({ ok: false, source: 'none' });
  });

  it('restaure une copie précise puis efface tout', async () => {
    const b = memoryBackend();
    const p = new Persistence(b, () => new Date('2026-11-05T00:00:00Z'));
    await p.save(state());
    expect((await p.restoreBackup('2026-11-05')).ok).toBe(true);
    expect((await p.restoreBackup('1999-01-01')).ok).toBe(false);
    await p.wipe();
    expect(b.data.size).toBe(0);
  });

  it('fonctionne sur IndexedDB', async () => {
    const p = new Persistence(indexedDbBackend());
    const s = state([tx('2026-11-01', -4_242, 'cat_restos')]);
    await p.save(s);
    const again = new Persistence(indexedDbBackend());
    const r = await again.restore();
    expect(r.ok && r.state.transactions[0]?.amount).toBe(-4_242);
  });
});

describe('magasin', () => {
  it('regroupe les écritures et annule', async () => {
    vi.useFakeTimers();
    const save = vi.fn(async () => {});
    const store = new Store(state(), { save }, 300);
    const seen: number[] = [];
    store.subscribe((s) => seen.push(s.transactions.length));
    store.dispatch({ type: 'tx/add', tx: tx('2026-11-01', -1, 'cat_courses') }, 'Ajout');
    store.dispatch({ type: 'tx/add', tx: tx('2026-11-02', -2, 'cat_courses') }, 'Ajout');
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(350);
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.undoLabel).toBe('Ajout');
    expect(store.undo()).toBe(true);
    expect(store.state.transactions).toHaveLength(1);
    expect(seen).toEqual([1, 2, 1]);
    vi.useRealTimers();
  });

  it('une action sans effet ne notifie pas et n’empile pas', () => {
    const s = state();
    const store = new Store(s);
    let calls = 0;
    store.subscribe(() => calls++);
    store.dispatch({ type: 'cat/delete', id: 'cat_a_classer' }, 'x');
    expect(calls).toBe(0);
    expect(store.undo()).toBe(false);
  });

  it('une erreur d’écriture est retenue sans casser l’application', async () => {
    const store = new Store(state(), { save: async () => Promise.reject(new Error('quota')) });
    store.dispatch({ type: 'settings/set', patch: { householdName: 'X' } });
    await store.flush();
    expect(String(store.lastError)).toContain('quota');
  });
});
