import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** L'icona dell'app (`mascot` di apps.ts), nel cerchio che si accende a destra. */
  icon: LucideIcon;
  /** Le azioni sotto il sottotitolo (pulsanti, link). */
  children?: ReactNode;
  ariaLabel?: string;
};

// Il banner delle sotto-app, stile «Morbido» (docs/superpowers/specs/2026-12-27-stile-morbido-design.md):
// la tinta dell'app, il testo a sinistra, a destra il cerchio col colore vivo dell'app che si accende
// (shadow-glow) e un pezzetto di nastro adesivo in alto. Il colore viene dal tema della pagina
// (apps.ts / __root).
export function Hero({ title, subtitle, icon: Icon, children, ariaLabel }: Props) {
  return (
    <section
      aria-label={ariaLabel}
      className="bg-app-soft text-app-soft-foreground relative flex items-center gap-8 rounded-[2rem] px-6 py-12 sm:px-12 sm:py-16"
    >
      <span
        aria-hidden="true"
        className="absolute -top-4 left-[calc(50%-4.5rem)] h-8 w-36 -rotate-2 border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/15"
      />
      <div className="flex max-w-2xl flex-1 flex-col gap-4">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">{title}</h1>
        {subtitle && <p className="max-w-[30em] text-base sm:text-lg">{subtitle}</p>}
        {children && <div className="flex flex-wrap gap-2 pt-2">{children}</div>}
      </div>
      <span
        aria-hidden="true"
        className="bg-app text-app-foreground shadow-glow hidden size-40 shrink-0 items-center justify-center rounded-full md:flex"
      >
        <Icon className="size-16" />
      </span>
    </section>
  );
}
