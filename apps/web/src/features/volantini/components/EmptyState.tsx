// Uno stato vuoto (lista vuota, nessun acquisto, nessun preset…): icona, titolo, due
// parole su cosa fare e, se c'è, il pulsante per farlo. `Empty` di shadcn.

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@rc/ui/components/empty';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  /** I pulsanti sotto la spiegazione. */
  actions?: ReactNode;
}) {
  return (
    <Empty className="rounded-xl border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      {actions && (
        <EmptyContent className="flex-row flex-wrap justify-center gap-4">{actions}</EmptyContent>
      )}
    </Empty>
  );
}
