// La chiusura d'obbligo: all'apertura di Volantini, per ogni insegna con voci di
// volantini scaduti, una finestra che si chiude solo registrando la spesa.

import { forcedClosures } from '@rc/dc/model';
import { useVolantini } from '../lib/useVolantini.tsx';
import { CloseShopDialog } from './CloseShopDialog.tsx';

export function ForcedClosure() {
  const { ready, shopping } = useVolantini();
  // Finché lo stato non è caricato la lista è vuota: niente da chiudere, e niente da scrivere.
  if (!ready) return null;
  const [next] = forcedClosures(shopping.items, new Date());
  if (!next) return null;
  // La chiave cambia con l'insegna: ogni finestra parte con le sue righe.
  return (
    <CloseShopDialog
      key={next.shop}
      shop={next.shop}
      items={next.items}
      forced
      onDone={() => {}}
      onCancel={() => {}}
    />
  );
}
