import { useState } from 'preact/hooks';
import { previewImport, readStatement, type ImportPreview } from '../../csv/import';
import { decodeBytes } from '../../csv/parse';
import { UNCATEGORIZED } from '../../domain/categories';
import { dayLabel } from '../../domain/dates';
import { formatEuros, sum } from '../../domain/money';
import type { Transaction } from '../../domain/types';
import { useApp, useStore } from '../context';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Import d'un relevé CSV en trois temps : fichier → aperçu vérifiable → ajout. Rien n'est envoyé nulle part. */
export function ImportSheet({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const [state, dispatch] = useStore();
  const { toast, now } = useApp();
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? '');
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [rows, setRows] = useState<Transaction[]>([]);

  const analyse = (content: string, account: string) => {
    const r = readStatement(content);
    if (!r.ok) {
      setError(r.error);
      setPreview(null);
      return;
    }
    const p = previewImport(r.rows, r.mapping, account, state.transactions, state.rules);
    setError('');
    setPreview(p);
    setRows(p.fresh);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return setError('Fichier trop volumineux (15 Mo maximum).');
    const content = decodeBytes(new Uint8Array(await file.arrayBuffer()));
    setFileName(file.name);
    setText(content);
    analyse(content, accountId);
  };

  const confirm = () => {
    if (!rows.length) return;
    dispatch({ type: 'tx/import', txs: rows }, 'Import annulé');
    toast(`${rows.length} opération${rows.length > 1 ? 's' : ''} importée${rows.length > 1 ? 's' : ''}`, true);
    onDone?.();
    onClose();
  };

  const toClassify = rows.filter((t) => t.categoryId === UNCATEGORIZED).length;

  return (
    <Sheet title="Importer un relevé" onClose={onClose}>
      {!preview && (
        <>
          <p class="muted" style={{ marginTop: -6 }}>
            Exportez vos opérations au format CSV depuis l'espace client de votre banque (Boursorama, Crédit Agricole, BNP, Société Générale, LCL, Revolut, N26…). Le fichier est lu sur cet appareil et ne le quitte jamais.
          </p>
          {state.accounts.length > 1 && (
            <label class="field">
              <span>Compte concerné</span>
              <select class="input" value={accountId} onChange={(e) => setAccountId(e.currentTarget.value)}>
                {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
          <label class="btn block" style={{ padding: '18px', marginTop: 6 }}>
            <Icon name="upload" /> Choisir un fichier CSV
            <input type="file" accept=".csv,.txt,text/csv" class="sr-only" onChange={(e) => void onFile(e.currentTarget.files?.[0])} data-testid="csv-input" />
          </label>
        </>
      )}
      {error && (
        <div class="insight bad" role="alert" style={{ marginTop: 12 }}>
          <span class="ic">⚠️</span>
          <div><b>Import impossible</b><p>{error}</p></div>
        </div>
      )}
      {preview && (
        <>
          <div class="insight" style={{ marginBottom: 12 }}>
            <span class="ic">🏦</span>
            <div>
              <b data-testid="import-summary">{preview.mapping.bank} · {rows.length} nouvelle{rows.length > 1 ? 's' : ''} opération{rows.length > 1 ? 's' : ''}</b>
              <p>
                {fileName}
                {preview.from && preview.to && ` · du ${dayLabel(preview.from, now)} au ${dayLabel(preview.to, now)}`}
                {preview.duplicates > 0 && ` · ${preview.duplicates} déjà présente${preview.duplicates > 1 ? 's' : ''}, ignorée${preview.duplicates > 1 ? 's' : ''}`}
                {preview.issues.length > 0 && ` · ${preview.issues.length} ligne${preview.issues.length > 1 ? 's' : ''} illisible${preview.issues.length > 1 ? 's' : ''}`}
              </p>
            </div>
          </div>
          {rows.length > 0 && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span class="muted">{toClassify > 0 ? `${toClassify} à classer, vous pourrez le faire ensuite` : 'Tout est déjà classé ✨'}</span>
                <span class="num" style={{ fontWeight: 650 }}>{formatEuros(sum(rows.map((t) => t.amount)), { sign: true })}</span>
              </div>
              <ul class="list" style={{ maxHeight: '42vh', overflow: 'auto', border: '1px solid var(--line)', borderRadius: 14, padding: '0 10px' }}>
                {rows.slice(0, 200).map((t, i) => (
                  <li class="row" key={t.id} style={{ padding: '8px 0' }}>
                    <div class="grow">
                      <div class="title" style={{ fontSize: 14 }}>{t.label}</div>
                      <select
                        class="input"
                        style={{ padding: '4px 8px', fontSize: 12.5, marginTop: 4, width: 'auto', maxWidth: '100%' }}
                        value={t.categoryId}
                        aria-label={`Catégorie de ${t.label}`}
                        onChange={(e) => {
                          const next = [...rows];
                          next[i] = { ...t, categoryId: e.currentTarget.value };
                          setRows(next);
                        }}
                      >
                        {state.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                      </select>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div class={`num amount${t.amount > 0 ? ' pos' : ''}`} style={{ fontSize: 14 }}>{formatEuros(t.amount)}</div>
                      <div class="muted" style={{ fontSize: 11.5 }}>{dayLabel(t.date, now)}</div>
                    </div>
                  </li>
                ))}
              </ul>
              {rows.length > 200 && <p class="muted" style={{ fontSize: 12 }}>… et {rows.length - 200} autres.</p>}
            </>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button type="button" class="btn secondary" onClick={() => (setPreview(null), setText(null))}>Autre fichier</button>
            <button type="button" class="btn block" disabled={!rows.length} onClick={confirm} data-testid="import-confirm">
              {rows.length ? `Ajouter ${rows.length} opération${rows.length > 1 ? 's' : ''}` : 'Rien de nouveau'}
            </button>
          </div>
          {text && state.accounts.length > 1 && (
            <label class="field" style={{ marginTop: 12 }}>
              <span>Compte</span>
              <select class="input" value={accountId} onChange={(e) => (setAccountId(e.currentTarget.value), analyse(text, e.currentTarget.value))}>
                {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}
    </Sheet>
  );
}
