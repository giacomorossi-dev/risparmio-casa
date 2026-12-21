// La chiusura d'obbligo: all'apertura di Volantini, e a ogni cambio di giorno con
// la pagina aperta, per ogni insegna con voci di volantini scaduti una finestra
// che si chiude solo registrando la spesa.

import { forcedClosures, localDay } from '@rc/dc/model';
import { useEffect, useState } from 'react';
import { useVolantini } from '../lib/useVolantini.tsx';
import { CloseShopDialog } from './CloseShopDialog.tsx';

/**
 * Adesso, fermo fino al giorno dopo: le voci scadono a giorni interi. Si guarda
 * ogni minuto (un timer fino a mezzanotte, a PC sospeso, scatterebbe tardi).
 */
function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      const current = new Date();
      if (localDay(current) !== localDay(now)) setNow(current);
    }, 60_000);
    return () => clearInterval(timer);
  }, [now]);
  return now;
}

export function ForcedClosure() {
  const { ready, shopping } = useVolantini();
  const today = useToday();
  // Finché lo stato non è caricato la lista è vuota: niente da chiudere, e niente da scrivere.
  if (!ready) return null;
  const [next] = forcedClosures(shopping.items, today);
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
