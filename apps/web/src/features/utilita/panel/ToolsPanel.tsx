import { Button } from '@rc/ui/components/button';
import { RotateCw, Wrench } from 'lucide-react';
import {
  Component,
  createContext,
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

// La finestra Utilità, la parte sempre caricata: chi la apre (il pulsante
// nell'intestazione), lo stato aperta/chiusa e il punto in cui si monta. Il contenuto
// (elenco, utilità, trascinamento) si carica alla prima apertura e poi resta montato,
// anche cambiando pagina, così i numeri scritti restano.

export const PANEL_ID = 'utilita-finestra';

interface ToolsPanelState {
  open: boolean;
  started: boolean;
  toggle: () => void;
  /** Chiude; col fuoco sul pulsante dell'intestazione se `focusButton`. */
  close: (focusButton: boolean) => void;
  button: RefObject<HTMLButtonElement | null>;
}

const ToolsPanelContext = createContext<ToolsPanelState | null>(null);

export function ToolsPanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const value = useMemo<ToolsPanelState>(
    () => ({
      open,
      started,
      toggle: () => {
        setStarted(true);
        setOpen((o) => !o);
      },
      close: (focusButton) => {
        setOpen(false);
        if (focusButton) button.current?.focus();
      },
      button,
    }),
    [open, started],
  );
  return <ToolsPanelContext.Provider value={value}>{children}</ToolsPanelContext.Provider>;
}

export function useToolsPanel(): ToolsPanelState {
  const state = useContext(ToolsPanelContext);
  if (!state) throw new Error('useToolsPanel fuori da ToolsPanelProvider');
  return state;
}

/** Il pulsante «Utilità» dell'intestazione. */
export function ToolsButton() {
  const { open, started, toggle, button } = useToolsPanel();
  return (
    <Button
      ref={button}
      type="button"
      variant={open ? 'secondary' : 'ghost'}
      aria-label="Utilità"
      title="Utilità: conti al volo su ogni pagina"
      aria-expanded={open}
      // Punta alla finestra solo quando c'è (si monta alla prima apertura).
      aria-controls={started ? PANEL_ID : undefined}
      onClick={toggle}
    >
      <Wrench />
      <span className="hidden sm:inline">Utilità</span>
    </Button>
  );
}

const ToolsWindow = lazy(() => import('./ToolsWindow.tsx'));

/** Al posto della finestra, se il suo codice non arriva (per esempio dopo un aggiornamento). */
function LoadFailed() {
  const { open, close } = useToolsPanel();
  if (!open) return null;
  return (
    <section
      id={PANEL_ID}
      aria-label="Utilità"
      className="theme-utilita bg-popover text-popover-foreground fixed top-20 right-4 z-40 flex w-[min(22rem,calc(100vw-1rem))] flex-col gap-4 rounded-xl border p-4 shadow-xl"
    >
      <p role="alert" className="text-sm">
        Non riesco ad aprire le utilità: ricarica la pagina.
      </p>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={() => window.location.reload()}>
          <RotateCw />
          Ricarica
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => close(true)}>
          Chiudi
        </Button>
      </div>
    </section>
  );
}

class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? <LoadFailed /> : this.props.children;
  }
}

/**
 * Dove si monta la finestra: dalla prima apertura in poi. Se il suo codice non arriva,
 * lo dice lì, senza rompere la pagina.
 */
export function ToolsPanelHost() {
  const { started } = useToolsPanel();
  if (!started) return null;
  return (
    <LoadBoundary>
      <Suspense fallback={null}>
        <ToolsWindow />
      </Suspense>
    </LoadBoundary>
  );
}
