import { Button, buttonVariants } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  ChevronDown,
  GripVertical,
  Maximize2,
  Minus,
  Pin,
  Search,
  X,
} from 'lucide-react';
import {
  type MouseEvent,
  type RefObject,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { getTool, SECTIONS, searchTools, type Tool } from '../catalog.tsx';
import {
  EstimateNote,
  PinButton,
  ResetButton,
  ToolAboutToggle,
} from '../components/ToolActions.tsx';
import { ToolHistory } from '../history/ToolHistory.tsx';
import { ToolSession } from '../history/ToolSession.tsx';
import { TOOL_COMPONENTS } from '../lazy.tsx';
import { usePinned } from '../usePinned.ts';
import { PANEL_ID, useToolsPanel } from './ToolsPanel.tsx';
import { useFloating } from './useFloating.ts';

// La finestra Utilità: galleggia sopra la pagina (che resta usabile), si sposta per la
// barra del titolo, si riduce alla sola barra. Elenco con ricerca e preferite; le
// ultime utilità aperte restano montate (nascoste) e tengono i numeri scritti.

const MAX_OPEN = 6;

/** Un clic che apre il link in un'altra scheda (Ctrl, Cmd, Maiusc): la finestra resta. */
const sameTab = (e: MouseEvent) =>
  e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

function ToolItem({
  tool,
  pinned,
  onOpen,
  onTogglePin,
}: {
  tool: Tool;
  pinned: boolean;
  onOpen: (slug: string) => void;
  onTogglePin: (slug: string) => void;
}) {
  const description = useId();
  const Icon = tool.icon;
  const pin = pinned
    ? `Togli «${tool.name}» dai preferiti`
    : `Aggiungi «${tool.name}» ai preferiti`;
  return (
    <li className="hover:bg-muted flex items-start gap-1 rounded-md">
      {/* Il nome è il nome del pulsante; la riga sotto la sua descrizione. */}
      <button
        type="button"
        data-slug={tool.slug}
        aria-label={tool.name}
        aria-describedby={description}
        onClick={() => onOpen(tool.slug)}
        className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-2 text-left outline-none focus-visible:ring-3"
      >
        <span className="bg-accent text-accent-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-md">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-medium">{tool.name}</span>
          <span id={description} className="text-muted-foreground text-xs leading-snug">
            {tool.description}
          </span>
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        data-pin={tool.slug}
        aria-label={pin}
        title={pin}
        className="mt-1 mr-1 shrink-0"
        onClick={() => onTogglePin(tool.slug)}
      >
        <Pin
          className={pinned ? 'fill-primary text-primary' : 'text-muted-foreground/60'}
          aria-hidden="true"
        />
      </Button>
    </li>
  );
}

function ToolList({
  title,
  tools,
  empty,
  isPinned,
  onOpen,
  onTogglePin,
}: {
  title: string;
  tools: Tool[];
  empty?: string;
  isPinned: (slug: string) => boolean;
  onOpen: (slug: string) => void;
  onTogglePin: (slug: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <h3 id={id} className="text-muted-foreground text-xs font-medium">
        {title}
      </h3>
      {tools.length === 0 ? (
        <p className="text-muted-foreground text-sm">{empty}</p>
      ) : (
        <ul aria-labelledby={id} className="flex flex-col gap-1">
          {tools.map((tool) => (
            <ToolItem
              key={tool.slug}
              tool={tool}
              pinned={isPinned(tool.slug)}
              onOpen={onOpen}
              onTogglePin={onTogglePin}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function Home({
  query,
  onQuery,
  onOpen,
  onLeave,
}: {
  query: string;
  onQuery: (q: string) => void;
  onOpen: (slug: string) => void;
  onLeave: (e: MouseEvent) => void;
}) {
  const { isPinned, toggle } = usePinned();
  const results = useMemo(() => searchTools(query), [query]);
  const searching = query.trim() !== '';
  const home = useRef<HTMLDivElement>(null);
  /** La puntina appena toccata: la voce cambia lista, il fuoco la segue. */
  const moved = useRef<string | null>(null);
  useEffect(() => {
    const slug = moved.current;
    if (!slug) return;
    moved.current = null;
    home.current?.querySelector<HTMLElement>(`[data-pin="${slug}"]`)?.focus();
  });
  const togglePin = (slug: string) => {
    moved.current = slug;
    toggle(slug);
  };
  return (
    <div ref={home} className="flex flex-col gap-4 p-4">
      <div className="relative">
        <Search
          className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <Input
          data-search
          type="search"
          value={query}
          onChange={(e) => onQuery(e.currentTarget.value)}
          placeholder="Cerca: sconto, iva, forno…"
          aria-label="Cerca un'utilità"
          className="pl-9"
        />
      </div>
      <ToolList
        title="Preferite"
        tools={results.filter((t) => isPinned(t.slug))}
        empty={
          searching
            ? 'Nessuna preferita per questa ricerca.'
            : 'Nessuna ancora: tocca la puntina accanto a un’utilità per averla qui in cima.'
        }
        isPinned={isPinned}
        onOpen={onOpen}
        onTogglePin={togglePin}
      />
      {results.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nessuna utilità per <strong>«{query}»</strong>.
        </p>
      ) : (
        SECTIONS.map((s) => {
          const tools = results.filter((t) => t.section === s.id && !isPinned(t.slug));
          if (tools.length === 0) return null;
          return (
            <ToolList
              key={s.id}
              title={s.label}
              tools={tools}
              isPinned={isPinned}
              onOpen={onOpen}
              onTogglePin={togglePin}
            />
          );
        })
      )}
      <Link
        to="/utilita"
        onClick={onLeave}
        className="text-muted-foreground hover:text-foreground self-start text-sm underline underline-offset-4"
      >
        Tutte le utilità in una pagina
      </Link>
    </div>
  );
}

function ToolHeader({
  tool,
  onBack,
  onReset,
  onLeave,
}: {
  tool: Tool;
  onBack: () => void;
  onReset: () => void;
  onLeave: (e: MouseEvent) => void;
}) {
  const { isPinned, toggle } = usePinned();
  return (
    <div className="flex flex-col gap-4 p-4">
      <Button
        data-back
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-2.5 self-start"
        onClick={onBack}
      >
        <ArrowLeft />
        Tutte le utilità
      </Button>
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-sm">{tool.description}</p>
        <ToolAboutToggle slug={tool.slug} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PinButton pinned={isPinned(tool.slug)} onToggle={() => toggle(tool.slug)} />
        <ResetButton onReset={onReset} />
        <Link
          to="/utilita/$slug"
          params={{ slug: tool.slug }}
          onClick={onLeave}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          <Maximize2 />
          Apri come pagina
        </Link>
      </div>
      {tool.estimate && <EstimateNote />}
    </div>
  );
}

/** Il fuoco dopo il prossimo disegno: il primo dei selettori che si vede nella finestra. */
function useFocusRequests(
  section: RefObject<HTMLElement | null>,
  open: boolean,
  onOpen: () => string[],
) {
  const wanted = useRef<string[] | null>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) wanted.current = onOpen();
    wasOpen.current = open;
    const selectors = wanted.current;
    if (!selectors || !open) return;
    const el = selectors
      .map((selector) => section.current?.querySelector<HTMLElement>(selector))
      .find((found) => found && found.getClientRects().length > 0);
    el?.focus();
    // Alla prima apertura la finestra è ancora invisibile (senza posizione) e il fuoco
    // non entra: si riprova al disegno dopo.
    if (!el || document.activeElement === el) wanted.current = null;
  });
  return (selectors: string[]) => {
    wanted.current = selectors;
  };
}

function TitleBar({
  title,
  minimized,
  floating,
  onToggleSize,
  onClose,
}: {
  title: string;
  minimized: boolean;
  floating: ReturnType<typeof useFloating>;
  onToggleSize: () => void;
  onClose: () => void;
}) {
  const hint = useId();
  return (
    <div
      className={cn(
        'flex shrink-0 touch-none items-center gap-2 border-b py-2 pr-2 pl-1 select-none',
        floating.dragging ? 'cursor-grabbing' : 'cursor-grab',
      )}
      {...floating.handlers}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Sposta la finestra"
        aria-describedby={hint}
        title="Trascina per spostarla, o usa le frecce"
        className="cursor-[inherit]"
        onKeyDown={floating.onKeyDown}
      >
        <GripVertical />
      </Button>
      <span id={hint} className="sr-only">
        Trascinala, o usa le frecce: con Maiusc si sposta di più.
      </span>
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h2>
      <Button
        data-no-drag
        data-expand
        type="button"
        variant="ghost"
        size="icon-sm"
        // Il nome dice già lo stato (Riduci / Espandi): niente aria-expanded.
        aria-label={minimized ? 'Espandi' : 'Riduci'}
        title={minimized ? 'Espandi' : 'Riduci alla barra del titolo'}
        onClick={onToggleSize}
      >
        {minimized ? <ChevronDown /> : <Minus />}
      </Button>
      <Button
        data-no-drag
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Chiudi le utilità"
        title="Chiudi (Esc)"
        onClick={onClose}
      >
        <X />
      </Button>
    </div>
  );
}

export default function ToolsWindow() {
  const { open, close } = useToolsPanel();
  const section = useRef<HTMLElement>(null);
  const floating = useFloating(section, open);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  // Per utilità: una sessione nuova a ogni «Ricomincia» e a ogni voce riaperta.
  const [sessions, setSessions] = useState<
    Record<string, { run: number; restore: Record<string, unknown> | null }>
  >({});
  const restart = (slug: string, restore: Record<string, unknown> | null) =>
    setSessions((all) => ({ ...all, [slug]: { run: (all[slug]?.run ?? 0) + 1, restore } }));
  const [minimized, setMinimized] = useState(false);
  const focusNext = useFocusRequests(section, open, () => {
    if (minimized) return ['[data-expand]'];
    return view ? ['[data-back]'] : ['[data-search]'];
  });
  const tool = view ? getTool(view) : undefined;
  const { position } = floating;

  const show = (slug: string) => {
    // Un'utilità chiusa per far posto alle altre riparte dai numeri vuoti, non da una voce
    // riaperta prima.
    if (!opened.includes(slug)) {
      setSessions((all) => Object.fromEntries(Object.entries(all).filter(([s]) => s !== slug)));
    }
    setOpened((list) => [...list.filter((s) => s !== slug), slug].slice(-MAX_OPEN));
    setView(slug);
    focusNext(['[data-back]']);
  };
  const leave = (e: MouseEvent) => {
    if (sameTab(e)) close(false);
  };
  const back = () => {
    focusNext([`[data-slug="${view}"]`, '[data-search]']);
    setView(null);
  };

  return (
    <section
      ref={section}
      id={PANEL_ID}
      aria-label="Utilità"
      hidden={!open}
      onKeyDown={(e) => {
        // Esc dentro la finestra; non quello di un menu aperto (sta in un portale, fuori).
        if (e.key !== 'Escape' || !e.currentTarget.contains(e.target as Node)) return;
        e.preventDefault();
        close(true);
      }}
      className={cn(
        'theme-utilita bg-popover text-popover-foreground fixed z-40 max-h-[70dvh] w-[min(22rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border shadow-xl',
        open ? 'flex' : 'hidden',
      )}
      style={position ? { left: position.x, top: position.y } : { visibility: 'hidden' }}
    >
      <TitleBar
        title={tool?.name ?? 'Utilità'}
        minimized={minimized}
        floating={floating}
        onToggleSize={() => setMinimized((m) => !m)}
        onClose={() => close(true)}
      />
      <div hidden={minimized} className="min-h-0 flex-1 overflow-y-auto">
        <div hidden={view !== null}>
          <Home query={query} onQuery={setQuery} onOpen={show} onLeave={leave} />
        </div>
        {tool && (
          <ToolHeader
            tool={tool}
            onBack={back}
            onReset={() => restart(tool.slug, null)}
            onLeave={leave}
          />
        )}
        {opened.map((slug) => {
          const Body = TOOL_COMPONENTS[slug];
          if (!Body) return null;
          const session = sessions[slug];
          return (
            <div key={slug} hidden={slug !== view} className="px-4 pb-4">
              <div className="flex flex-col gap-6">
                <Suspense fallback={<div className="bg-muted/40 h-40 animate-pulse rounded-lg" />}>
                  <ToolSession
                    key={session?.run ?? 0}
                    slug={slug}
                    restore={session?.restore ?? null}
                  >
                    <Body />
                  </ToolSession>
                </Suspense>
                <ToolHistory slug={slug} onRestore={(entry) => restart(slug, entry.values)} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
