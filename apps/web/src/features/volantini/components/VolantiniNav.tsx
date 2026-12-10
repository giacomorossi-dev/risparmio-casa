import { Badge } from '@rc/ui/components/badge';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';

const TABS = [
  { to: '/volantini', label: 'Risultati', exact: true },
  { to: '/volantini/preset', label: 'Preset', exact: false },
  { to: '/volantini/lista', label: 'Lista della spesa', exact: false },
] as const;

/** Schede di Volantini: link veri, la scheda attiva segue l'indirizzo. */
export function VolantiniNav({ toBuy }: { toBuy: number }) {
  return (
    <nav aria-label="Volantini" className="flex flex-wrap gap-1">
      {TABS.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          activeOptions={{ exact: tab.exact }}
          className="rounded-md px-3 py-1.5 text-muted-foreground text-sm transition-colors hover:bg-accent/50 hover:text-foreground"
          activeProps={{
            'aria-current': 'page',
            className: cn(
              'rounded-md px-3 py-1.5 text-sm transition-colors',
              'bg-accent font-medium text-accent-foreground',
            ),
          }}
        >
          {tab.label}
          {tab.to === '/volantini/lista' && toBuy > 0 && (
            <Badge variant="secondary" className="ml-1.5">
              {toBuy}
            </Badge>
          )}
        </Link>
      ))}
    </nav>
  );
}
