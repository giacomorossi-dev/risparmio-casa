import { Link } from '@tanstack/react-router';
import { Pin } from 'lucide-react';

import { SECTIONS, type Tool } from '../catalog.tsx';

// Card della landing: nome, descrizione e gruppo, link alla pagina del tool. Il
// pulsante "pin" è un fratello del Link (non annidato) così non fa navigare.
export function ToolCard({
  tool,
  pinned,
  onTogglePin,
}: {
  tool: Tool;
  pinned: boolean;
  onTogglePin: () => void;
}) {
  const Icon = tool.icon;
  const pin = pinned
    ? `Togli «${tool.name}» dai preferiti`
    : `Aggiungi «${tool.name}» ai preferiti`;
  return (
    <div className="group/card relative h-full">
      <button
        type="button"
        onClick={onTogglePin}
        data-pin={tool.slug}
        aria-label={pin}
        title={pin}
        className={`absolute top-3 right-3 z-10 inline-flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
          pinned ? 'text-primary' : 'text-muted-foreground/50 hover:text-muted-foreground'
        }`}
      >
        <Pin className={`size-4 ${pinned ? 'fill-primary' : ''}`} />
      </button>

      <Link
        to="/utilita/$slug"
        params={{ slug: tool.slug }}
        className="bg-card hover:border-primary/40 flex h-full flex-col gap-2 rounded-xl border p-4 pr-10 transition-all hover:-translate-y-px hover:shadow-sm"
      >
        <div className="flex items-center gap-2">
          <span className="bg-accent text-accent-foreground inline-flex size-8 shrink-0 items-center justify-center rounded-lg">
            <Icon className="size-4" />
          </span>
          <h3 className="group-hover/card:text-primary font-semibold">{tool.name}</h3>
        </div>
        <p className="text-muted-foreground text-sm leading-snug">{tool.description}</p>
        <p className="text-muted-foreground/80 mt-auto pt-1 text-xs">
          {SECTIONS.find((s) => s.id === tool.section)?.label}
        </p>
      </Link>
    </div>
  );
}
