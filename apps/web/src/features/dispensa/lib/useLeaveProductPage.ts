// Tornare dalla pagina del prodotto alla tabella della Dispensa. Se la pagina l'ha aperta
// la Dispensa (lo dice la voce della cronologia), si torna indietro: la pagina del prodotto
// non resta dietro. Aperta da un link in un'altra scheda o ricaricando no: indietro
// uscirebbe dal sito, e allora si va alla Dispensa sostituendo l'indirizzo.
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La pagina del prodotto l'ha aperta la tabella della Dispensa. */
    fromDispensa?: boolean;
  }
}

/** Lo stato da dare ai link verso la pagina del prodotto. */
export const FROM_DISPENSA = { fromDispensa: true } as const;

export function useLeaveProductPage(): () => void {
  const router = useRouter();
  const navigate = useNavigate();
  const fromDispensa = useLocation({ select: (l) => l.state.fromDispensa === true });
  return () => {
    // Le uscite di «Salva» e «Annulla»: niente conferma per le modifiche non salvate.
    if (fromDispensa) router.history.back({ ignoreBlocker: true });
    else void navigate({ to: '/dispensa', replace: true, ignoreBlocker: true });
  };
}
