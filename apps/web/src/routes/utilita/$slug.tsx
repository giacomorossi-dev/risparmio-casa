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
  component: ToolPage,
});

function ToolPage() {
  const { slug } = Route.useParams();
  const { isPinned, toggle } = usePinned();
  const [run, setRun] = useState(0);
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
          <Body key={run} />
        </Suspense>
      </div>

      <div className="flex max-w-md flex-col items-start gap-4">
        <ResetButton onReset={() => setRun((n) => n + 1)} />
        {tool.estimate && <EstimateNote />}
      </div>

      <div className="border-t pt-6">
        <BackLink to="/utilita">Torna alle utilità</BackLink>
      </div>
    </div>
  );
}
