import { cn } from '@rc/ui/lib/utils';
import { createLink, type LinkComponent } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import type { AnchorHTMLAttributes, Ref } from 'react';

// Il ritorno a una pagina superiore («Torna a Volantini»): freccia a sinistra, testo
// piccolo e spento, uguale in tutto il sito. Con createLink il `to` resta tipizzato
// come quello di Link.

interface BackAnchorProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  ref?: Ref<HTMLAnchorElement>;
}

function BackAnchor({ children, className, ...props }: BackAnchorProps) {
  return (
    <a
      {...props}
      className={cn(
        'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex w-fit items-center gap-2 rounded-md text-sm transition-colors outline-none focus-visible:ring-3',
        className,
      )}
    >
      <ArrowLeft aria-hidden className="size-4 shrink-0" />
      {children}
    </a>
  );
}

const CreatedBackLink = createLink(BackAnchor);

export const BackLink: LinkComponent<typeof BackAnchor> = (props) => <CreatedBackLink {...props} />;
