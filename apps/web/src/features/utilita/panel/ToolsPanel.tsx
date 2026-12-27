import { Button } from '@rc/ui/components/button';
import { Wrench } from 'lucide-react';
import {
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
  const { open, toggle, button } = useToolsPanel();
  return (
    <Button
      ref={button}
      type="button"
      variant={open ? 'secondary' : 'ghost'}
      aria-label="Utilità"
      title="Utilità: conti al volo su ogni pagina"
      aria-expanded={open}
      aria-controls={PANEL_ID}
      onClick={toggle}
    >
      <Wrench />
      <span className="hidden sm:inline">Utilità</span>
    </Button>
  );
}

const ToolsWindow = lazy(() => import('./ToolsWindow.tsx'));

/** Dove si monta la finestra: dalla prima apertura in poi. */
export function ToolsPanelHost() {
  const { started } = useToolsPanel();
  if (!started) return null;
  return (
    <Suspense fallback={null}>
      <ToolsWindow />
    </Suspense>
  );
}
