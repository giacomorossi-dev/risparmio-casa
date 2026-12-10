import { Link } from '@tanstack/react-router';
import { ArrowRight, History, Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getCategoryBySlug } from '../data/categories.ts';
import { type RecentEntry, readRecent } from '../lib/recent.ts';

interface Props {
  /** Limit shown cards. Default 4. */
  limit?: number;
}

type ResolvedEntry =
  | { kind: 'category'; slug: string; name: string }
  | { kind: 'custom'; name: string };

export default function RecentComparisons({ limit = 4 }: Props) {
  const [recent, setRecent] = useState<ResolvedEntry[]>([]);

  useEffect(() => {
    const entries = readRecent();
    const resolved = entries
      .map((e): ResolvedEntry | null => resolveEntry(e))
      .filter((e): e is ResolvedEntry => e !== null)
      .slice(0, limit);
    setRecent(resolved);
  }, [limit]);

  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="recent-heading" className="space-y-3">
      <div className="flex items-center gap-2">
        <History className="text-muted-foreground h-4 w-4" aria-hidden="true" />
        <h2
          id="recent-heading"
          className="text-muted-foreground text-sm font-semibold tracking-widest uppercase"
        >
          Le tue ultime comparazioni
        </h2>
      </div>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4">
        {recent.map((entry) =>
          entry.kind === 'category' ? (
            <Link
              key={`cat-${entry.slug}`}
              to="/quale-conviene/$category"
              params={{ category: entry.slug }}
              className="group bg-card flex min-w-[200px] items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm transition-all hover:-translate-y-px hover:shadow-[0_12px_30px_-12px_rgba(13,148,136,0.4)]"
            >
              <span className="group-hover:text-primary truncate font-medium">{entry.name}</span>
              <ArrowRight className="text-muted-foreground group-hover:text-foreground h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <Link
              key={`custom-${entry.name}`}
              to="/quale-conviene/confronta"
              className="group bg-card flex min-w-[200px] items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm transition-all hover:-translate-y-px hover:shadow-[0_12px_30px_-12px_rgba(13,148,136,0.4)]"
            >
              <span className="group-hover:text-primary flex items-center gap-2 truncate font-medium">
                <Wand2
                  className="text-muted-foreground group-hover:text-foreground h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{entry.name}</span>
              </span>
              <ArrowRight className="text-muted-foreground group-hover:text-foreground h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ),
        )}
      </div>
    </section>
  );
}

function resolveEntry(entry: RecentEntry): ResolvedEntry | null {
  if (entry.kind === 'category') {
    const def = getCategoryBySlug(entry.slug);
    if (!def) return null;
    return { kind: 'category', slug: def.slug, name: def.name };
  }
  return { kind: 'custom', name: entry.name };
}
