import {
  Component,
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
} from 'react';

import { newEntryId } from './entries.ts';
import { onChange, onSettle, SETTLE_MS, type SessionState, START } from './rule.ts';
import { saveEntry } from './store.ts';
import { type EntrySummary, genericSummary, type ToolField } from './summary.ts';

// La sessione di un'utilità aperta: raccoglie i suoi numeri (`useToolState`), i campi e i
// risultati del kit (`useToolField`) e scrive da sola la voce dello storico (regola in
// rule.ts). Una sessione nuova a ogni «Ricomincia» e a ogni voce riaperta: chi la monta le dà
// una `key` nuova. Fuori da una sessione gli hook fanno come `useState` e niente altro.

interface ManualEntry {
  values: Record<string, unknown>;
  result: string;
  detail: string;
}

class Session {
  readonly values = new Map<string, unknown>();
  /** I numeri vuoti di ogni valore (l'`initial` di `useToolState`). */
  readonly empty = new Map<string, unknown>();
  readonly fields = new Map<string, ToolField>();
  /** undefined = la voce generica dai campi; null = nessuna voce per ora. */
  summary: EntrySummary | null | undefined = undefined;
  manual = false;
  private state: SessionState = START;
  private last: string | null = null;
  private pending: { json: string; summary: EntrySummary | null } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    readonly slug: string,
    readonly restore: Record<string, unknown> | null,
  ) {}

  /** I numeri forse sono cambiati (dopo un disegno): campi e risultati sono già aggiornati. */
  changed() {
    const json = JSON.stringify(Object.fromEntries(this.values));
    if (json === this.last) return;
    this.last = json;
    const empty = JSON.stringify(Object.fromEntries(this.empty));
    this.state = onChange(this.state, json, Date.now(), empty);
    const summary =
      this.summary === undefined ? genericSummary(this.fields.values()) : this.summary;
    this.pending = { json, summary };
    if (this.manual) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.settle(), SETTLE_MS);
  }

  private settle() {
    this.timer = null;
    const pending = this.pending;
    if (!pending) return;
    const { state, write } = onSettle(
      this.state,
      pending.json,
      pending.summary !== null,
      newEntryId,
    );
    this.state = state;
    if (write && pending.summary) {
      saveEntry(this.slug, {
        id: write,
        at: Date.now(),
        values: JSON.parse(pending.json) as Record<string, unknown>,
        ...pending.summary,
      });
    }
  }

  /** Chiudendo l'utilità prima del secondo, la voce si scrive subito. */
  flush() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.settle();
  }

  add(entry: ManualEntry) {
    saveEntry(this.slug, { id: newEntryId(), at: Date.now(), ...entry });
  }
}

const SessionContext = createContext<Session | null>(null);

/**
 * Se i numeri di una voce riaperta rompono l'utilità (una voce di una versione vecchia, con
 * un'unità o un ingrediente che non c'è più), si riparte dai numeri di partenza. Senza numeri
 * riaperti l'errore sale com'è.
 */
class RestoreBoundary extends Component<
  { onError: (() => void) | null; children: ReactNode },
  { error: unknown }
> {
  override state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override componentDidCatch() {
    this.props.onError?.();
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    if (!this.props.onError) throw this.state.error;
    return null;
  }
}

export function ToolSession({
  slug,
  restore,
  children,
}: {
  slug: string;
  restore: Record<string, unknown> | null;
  children: ReactNode;
}) {
  const [fallback, setFallback] = useState(false);
  const from = fallback ? null : restore;
  return (
    <RestoreBoundary key={String(fallback)} onError={from ? () => setFallback(true) : null}>
      <SessionProvider slug={slug} restore={from}>
        {children}
      </SessionProvider>
    </RestoreBoundary>
  );
}

function SessionProvider({
  slug,
  restore,
  children,
}: {
  slug: string;
  restore: Record<string, unknown> | null;
  children: ReactNode;
}) {
  const [session] = useState(() => new Session(slug, restore));
  useEffect(() => {
    // Ricaricando, chiudendo la scheda o lasciandola in fondo la voce si scrive subito.
    const flush = () => session.flush();
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [session]);
  return <SessionContext value={session}>{children}</SessionContext>;
}

/**
 * Come `useState`, ma il valore fa parte dei numeri dell'utilità: va nello storico e riparte
 * da quello di una voce riaperta, se `parse` lo accetta (di partenza: stesso tipo).
 */
export function useToolState<T>(
  key: string,
  initial: T,
  parse?: (value: unknown) => T | null,
): [T, Dispatch<SetStateAction<T>>] {
  const session = useContext(SessionContext);
  const [value, setValue] = useState<T>(() => {
    const restore = session?.restore;
    if (!restore || !(key in restore)) return initial;
    const raw = restore[key];
    if (parse) return parse(raw) ?? initial;
    return typeof raw === typeof initial ? (raw as T) : initial;
  });
  session?.values.set(key, value);
  session?.empty.set(key, initial);
  // Dopo ogni disegno: la sessione confronta i numeri e ignora quelli uguali.
  useEffect(() => {
    session?.changed();
  });
  return [value, setValue];
}

/** Un campo o un risultato del kit, per la voce generica dello storico. */
export function useToolField(field: ToolField): void {
  const session = useContext(SessionContext);
  const id = useId();
  session?.fields.set(id, field);
  useEffect(() => {
    if (!session) return;
    return () => {
      session.fields.delete(id);
    };
  }, [session, id]);
}

/** La voce dell'utilità scritta a modo suo (null = nessuna voce per ora). */
export function useToolSummary(summary: EntrySummary | null): void {
  const session = useContext(SessionContext);
  if (session) session.summary = summary;
}

/** Niente voci da sole: ogni chiamata ne scrive una (la calcolatrice, a ogni Invio). */
export function useManualHistory(): (entry: ManualEntry) => void {
  const session = useContext(SessionContext);
  if (session) session.manual = true;
  return useCallback((entry: ManualEntry) => session?.add(entry), [session]);
}

/** L'utilità riparte dai numeri di una voce riaperta. */
export function useRestored(): boolean {
  return useContext(SessionContext)?.restore != null;
}
