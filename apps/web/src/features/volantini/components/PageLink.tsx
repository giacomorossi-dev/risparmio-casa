// "pag. N": opens the flyer at the page a product was read from.

import { flyerPageUrl } from '@rc/dc/model';

interface Props {
  flyerUrl: string | undefined;
  page: number | undefined;
}

/** Nothing without a page or a flyer to open. */
export const PageLink = ({ flyerUrl, page }: Props) =>
  page && flyerUrl ? (
    <a
      href={flyerPageUrl(flyerUrl, page)}
      target="_blank"
      rel="noopener noreferrer"
      className="hover:underline"
    >
      pag. {page}
    </a>
  ) : null;
