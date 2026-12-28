import { Button } from '@rc/ui/components/button';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { Pin } from 'lucide-react';
import { Suspense, useState } from 'react';

import { BackLink } from '../../components/BackLink.tsx';

import { getTool } from '../../features/utilita/catalog.tsx';
import {
  EstimateNote,
  ResetButton,
  ToolAbout,
} from '../../features/utilita/components/ToolActions.tsx';
import { ToolHistory } from '../../features/utilita/history/ToolHistory.tsx';
import { ToolSession } from '../../features/utilita/history/ToolSession.tsx';
import { TOOL_COMPONENTS } from '../../features/utilita/lazy.tsx';
import { usePinned } from '../../features/utilita/usePinned.ts';

export const Route = createFileRoute('/utilita/$slug')({
  loader: ({ params }) => {
    if (!getTool(params.slug)) throw notFound();
    return { slug: params.slug };
  },
  head: ({ loaderData }) => {
    const tool = loaderData ? getTool(loaderData.slug) : undefined;
    if (!tool) return {};
    return {
      meta: [{ title: `${tool.name} · Utilità · Risparmio Casa` }],
    };
  },
  component: ToolRoute,
});

/** Cambiando utilità (la pagina resta montata) si riparte da capo: numeri, storico, tutto. */
function ToolRoute() {
  const { slug } = Route.useParams();
  return <ToolPage key={slug} slug={slug} />;
}

function ToolPage({ slug }: { slug: string }) {
  const { isPinned, toggle } = usePinned();
  // Una sessione nuova a ogni «Ricomincia» e a ogni voce dello storico riaperta (coi suoi
  // numeri).
  const [session, setSession] = useState<{
    run: number;
    restore: Record<string, unknown> | null;
  }>({ run: 0, restore: null });
  const restart = (values: Record<string, unknown> | null) =>
    setSession((s) => ({ run: s.run + 1, restore: values }));
  const tool = getTool(slug);
  const Body = TOOL_COMPONENTS[slug];
  if (!tool || !Body) return null;

  const pinned = isPinned(tool.slug);

  return (
    <div className="space-y-6">
      <nav
        aria-label="breadcrumb"
        className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm"
      >
        <Link to="/" className="hover:text-foreground transition-colors hover:underline">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/utilita" className="hover:text-foreground transition-colors hover:underline">
          Utilità
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{tool.name}</span>
      </nav>

      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{tool.name}</h1>
          <ToolAbout slug={tool.slug} className="text-muted-foreground max-w-2xl leading-relaxed" />
        </div>
        <Button
          type="button"
          variant={pinned ? 'default' : 'outline'}
          size="sm"
          onClick={() => toggle(tool.slug)}
          aria-pressed={pinned}
          className="shrink-0"
        >
          <Pin className={`size-4 ${pinned ? 'fill-current' : ''}`} />
          {pinned ? 'Preferita' : 'Aggiungi'}
        </Button>
      </div>

      <div className="bg-card max-w-md rounded-xl border p-4">
        <Suspense fallback={<div className="bg-muted/40 h-40 animate-pulse rounded-lg" />}>
          <ToolSession key={session.run} slug={slug} restore={session.restore}>
            <Body />
          </ToolSession>
        </Suspense>
      </div>

      <div className="flex max-w-md flex-col items-start gap-4">
        <ResetButton onReset={() => restart(null)} />
        {tool.estimate && <EstimateNote />}
      </div>

      <div className="max-w-md">
        <ToolHistory slug={tool.slug} level={2} onRestore={(entry) => restart(entry.values)} />
      </div>

      <div className="border-t pt-6">
        <BackLink to="/utilita">Torna alle utilità</BackLink>
      </div>
    </div>
  );
}
