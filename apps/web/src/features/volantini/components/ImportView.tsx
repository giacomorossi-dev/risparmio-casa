// Importa i dati di dove-conviene: il proprietario incolla ciò che copia il
// comando dalla console, vede il riepilogo e salva tutto in un Volantini vuoto.

import type { Schemas } from '@rc/api-client';
import { Button } from '@rc/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@rc/ui/components/card';
import { Label } from '@rc/ui/components/label';
import { Textarea } from '@rc/ui/components/textarea';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMemo, useRef, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

type ImportSummary = Schemas['VolantiniImportSummary'];

const COMMAND =
  "copy(JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('dove-conviene:')))))";
const UNREACHABLE = 'Il server non risponde: è acceso?';

const messageOf = (error: unknown): string | null =>
  typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : null;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function CopyCommand() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(COMMAND);
      setCopied(true);
    } catch {
      // Niente appunti: il comando resta visibile da selezionare a mano.
      setCopied(false);
    }
  };
  return (
    <div className="grid gap-2">
      <pre className="bg-muted overflow-x-auto rounded-md border p-3 text-xs break-all whitespace-pre-wrap select-all">
        <code>{COMMAND}</code>
      </pre>
      <div className="flex items-center gap-2">
        <Button variant="outline" onClick={copy}>
          Copia
        </Button>
        <span role="status" className="text-muted-foreground text-sm">
          {copied ? 'Copiato' : ''}
        </span>
      </div>
    </div>
  );
}

function Summary({ summary }: { summary: ImportSummary }) {
  return (
    <div className="grid gap-3 text-sm">
      <div>
        <p className="font-medium">{count(summary.presets.length, 'preset', 'preset')}</p>
        <ul className="mt-1 grid gap-0.5">
          {summary.presets.map((p, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: due preset possono avere lo stesso nome
            <li key={i}>
              <span className="font-medium">{p.name}</span>
              <span className="text-muted-foreground">
                {' '}
                · {count(p.retailers, 'insegna', 'insegne')} ·{' '}
                {count(p.products, 'prodotto', 'prodotti')}
                {p.name === summary.activePreset ? ' · attivo' : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p>{count(summary.shoppingItems, 'prodotto', 'prodotti')} nella lista della spesa</p>
      <p>
        Località: <span className="font-medium">{summary.place ?? 'nessuna'}</span>
      </p>
      {summary.unresolved.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
          <p>Queste insegne non vengono riconosciute e non saranno importate:</p>
          <ul className="mt-1 list-disc pl-5">
            {summary.unresolved.map((u) => (
              <li key={u.preset}>
                {u.preset}: {u.names.join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ImportView() {
  const client = useMemo(() => makeApiClient(), []);
  const { reload } = useVolantini();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = useRef(text);
  current.current = text;

  const edit = (value: string) => {
    setText(value);
    // Il riepilogo riguarda il testo controllato: se cambia, si ricontrolla.
    setSummary(null);
    setError(null);
  };

  const check = async () => {
    const checked = text;
    setBusy(true);
    setError(null);
    setSummary(null);
    const sent = await client
      .POST('/api/volantini/import/preview', { body: { text: checked } })
      .catch(() => null);
    setBusy(false);
    if (current.current !== checked) return; // il testo è cambiato: la risposta è vecchia
    if (!sent) return setError(UNREACHABLE);
    if (sent.data) setSummary(sent.data);
    else setError(messageOf(sent.error) ?? `Il server ha risposto ${sent.response.status}`);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    const sent = await client.POST('/api/volantini/import', { body: { text } }).catch(() => null);
    if (!sent) {
      setBusy(false);
      return setError(UNREACHABLE);
    }
    if (!sent.response.ok) {
      setBusy(false);
      return setError(messageOf(sent.error) ?? `Il server ha risposto ${sent.response.status}`);
    }
    await reload();
    await navigate({ to: '/volantini' });
  };

  return (
    <div className="space-y-4">
      <Link to="/volantini" className="text-muted-foreground text-sm underline underline-offset-4">
        Torna a Volantini
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Importa da dove-conviene</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Apri dove-conviene (http://localhost:5180) nel browser.</li>
            <li>Apri la console del browser e incolla questo comando, poi premi Invio.</li>
            <li>Torna qui e incolla il risultato nell'area sotto.</li>
          </ol>
          <CopyCommand />
          <div className="grid gap-2">
            <Label htmlFor="import-text">Incolla qui</Label>
            <Textarea
              id="import-text"
              rows={6}
              value={text}
              disabled={busy}
              onChange={(e) => edit(e.target.value)}
              className="font-mono text-xs"
            />
            <div>
              <Button onClick={check} disabled={busy || text.trim() === ''}>
                Controlla
              </Button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
      {summary && (
        <Card>
          <CardHeader>
            <CardTitle>Riepilogo</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Summary summary={summary} />
            {summary.canImport ? (
              <div>
                <Button onClick={run} disabled={busy}>
                  Importa
                </Button>
              </div>
            ) : (
              <p className="text-destructive text-sm">
                {summary.reason ?? 'Non si può importare in questo momento.'}
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
