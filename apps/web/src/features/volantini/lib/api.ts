// Le route della ricerca stanno fuori dal client tipizzato: la ricerca è uno
// stream NDJSON, l'annullo arriva come testo semplice.
import { apiBaseUrl } from '../../../lib/api.ts';

export const searchUrl = (): string => `${apiBaseUrl}/api/volantini/search`;

/**
 * Dice al server di fermare una ricerca, così smette di leggere volantini da dc.
 * Un beacon parte anche mentre la pagina si chiude; in `text/plain` è una
 * richiesta semplice, senza preflight CORS.
 */
export function cancelSearch(searchId: string): void {
  const url = `${apiBaseUrl}/api/volantini/search/cancel`;
  const body = JSON.stringify({ searchId });
  const sent = navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }));
  if (!sent) {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}
