import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = {
  /** Il ritorno alla pagina dell'app (`BackLink`). */
  back: ReactNode;
  title: ReactNode;
  titleId?: string | undefined;
  /** L'icona dell'app (`mascot` di apps.ts), nel cerchio a destra. */
  icon: LucideIcon;
  /** La spiegazione sotto il titolo. */
  children?: ReactNode;
};

// La testata delle pagine dentro un'app (creare o modificare un prodotto…): la tinta e il cerchio
// acceso dell'app, come il banner `Hero` della sua pagina ma bassa, così si vede in che app si è
// senza togliere posto al modulo. Il colore viene dal tema della pagina (apps.ts / __root).
export function PageBand({ back, title, titleId, icon: Icon, children }: Props) {
  return (
    <div className="bg-app-soft text-app-soft-foreground flex items-center gap-6 rounded-[2rem] px-6 py-6 sm:px-8">
      <div className="grid min-w-0 flex-1 justify-items-start gap-4">
        {back}
        <div className="grid gap-2">
          <h1 id={titleId} className="text-3xl leading-tight font-bold tracking-tight">
            {title}
          </h1>
          {children && <p className="text-muted-foreground max-w-prose">{children}</p>}
        </div>
      </div>
      <span
        aria-hidden="true"
        className="bg-app text-app-foreground shadow-glow hidden size-20 shrink-0 items-center justify-center rounded-full sm:flex"
      >
        <Icon className="size-8" />
      </span>
    </div>
  );
}
