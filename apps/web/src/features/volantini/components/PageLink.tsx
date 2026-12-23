// Il link a un volantino su doveconviene.it, in una nuova scheda: il suo titolo o, se non ce
// l'ha, "Apri".

import { flyerPageUrl } from '@rc/dc/model';
import { cn } from '@rc/ui/lib/utils';
import { ExternalLink } from 'lucide-react';

const FOCUS = 'focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2';

/** `label` names the flyer for screen readers: the page has many "Apri". */
export const OpenLink = ({ href, label }: { href: string; label: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={label}
    className={cn(
      FOCUS,
      'text-primary -mx-1 -my-1 inline-flex items-center gap-0.5 px-1 py-1 font-medium underline-offset-2 hover:underline',
    )}
  >
    Apri
    <ExternalLink aria-hidden className="size-3" />
  </a>
);

/**
 * Il titolo del volantino, che lo apre. `where` lo completa per i lettori di schermo (lo stesso
 * titolo può stare in più negozi): "Buone Feste, volantino Conad a pagina 12". Con `truncate`
 * sta in una riga; senza va a capo. Senza indirizzo, solo il titolo.
 */
export function FlyerLink({
  href,
  title,
  where,
  truncate = false,
  className,
}: {
  href: string | undefined;
  title: string;
  where: string;
  truncate?: boolean;
  className?: string | undefined;
}) {
  if (!href) return <span className={cn(truncate && 'truncate', className)}>{title}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      // Comincia col testo che si vede, come chiede chi comanda a voce.
      aria-label={`${title}, ${where}`}
      className={cn(
        FOCUS,
        'hover:text-foreground underline decoration-dotted underline-offset-[3px] hover:decoration-solid',
        truncate ? 'inline-flex max-w-full min-w-0 items-center gap-1' : 'wrap-anywhere',
        className,
      )}
    >
      <span className={cn(truncate && 'truncate')}>{title}</span>
      <ExternalLink
        aria-hidden
        className={cn('size-3 shrink-0', !truncate && 'ml-1 inline align-[-0.1em]')}
      />
    </a>
  );
}

interface Props {
  flyerUrl: string | undefined;
  page: number | undefined;
  /** The shop, in the link's name: a product can have one link per shop. */
  shop: string;
  /** Il titolo del volantino: è il link. Senza, "Apri". */
  title?: string | undefined;
  className?: string | undefined;
}

/** At the page a product was read from; without a page or a flyer, only the title (or nothing). */
export function PageLink({ flyerUrl, page, shop, title, className }: Props) {
  const href = page && flyerUrl ? flyerPageUrl(flyerUrl, page) : undefined;
  if (title)
    return (
      <FlyerLink
        href={href}
        title={title}
        where={`volantino ${shop} a pagina ${page}`}
        truncate
        className={className}
      />
    );
  return href ? (
    <OpenLink href={href} label={`Apri il volantino ${shop} a pagina ${page}`} />
  ) : null;
}
