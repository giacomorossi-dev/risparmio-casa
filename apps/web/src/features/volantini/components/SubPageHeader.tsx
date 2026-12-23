import { cn } from '@rc/ui/lib/utils';
import type { ReactNode } from 'react';

import { BackLink } from '../../../components/BackLink.tsx';
import { DISPLAY } from './Price.tsx';

// La testata delle pagine sotto Volantini (Preset, Categorie, Importa): il ritorno,
// staccato dal titolo, poi titolo e spiegazione.
export function SubPageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-4">
      <BackLink to="/volantini">Torna a Volantini</BackLink>
      <div className="grid gap-2">
        <h2 className={cn(DISPLAY, 'text-4xl leading-none font-bold')}>{title}</h2>
        {children && <p className="text-muted-foreground max-w-prose">{children}</p>}
      </div>
    </div>
  );
}
