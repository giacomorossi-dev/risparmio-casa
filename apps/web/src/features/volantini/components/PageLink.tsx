// "Apri": opens a flyer on doveconviene.it, in a new tab.

import { flyerPageUrl } from '@rc/dc/model';
import { ExternalLink } from 'lucide-react';

/** `label` names the flyer for screen readers: the page has many "Apri". */
export const OpenLink = ({ href, label }: { href: string; label: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={label}
    className="text-primary focus-visible:ring-ring -mx-1 -my-1 inline-flex items-center gap-0.5 rounded-sm px-1 py-1 font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2"
  >
    Apri
    <ExternalLink aria-hidden className="size-3" />
  </a>
);

interface Props {
  flyerUrl: string | undefined;
  page: number | undefined;
  /** The shop, in the link's name: a product can have one "Apri" per shop. */
  shop: string;
}

/** At the page a product was read from; nothing without a page or a flyer to open. */
export const PageLink = ({ flyerUrl, page, shop }: Props) =>
  page && flyerUrl ? (
    <OpenLink
      href={flyerPageUrl(flyerUrl, page)}
      label={`Apri il volantino ${shop} a pagina ${page}`}
    />
  ) : null;
