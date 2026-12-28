// Tornare dalla pagina del prodotto alla tabella della Dispensa. Se la pagina l'ha aperta
// la Dispensa (lo dice la voce della cronologia), si torna indietro: la pagina del prodotto
// non resta dietro. Aperta da un link in un'altra scheda o ricaricando no: indietro
// uscirebbe dal sito, e allora si va alla Dispensa sostituendo l'indirizzo. La tabella mette
// il fuoco sul prodotto (o su «Nuovo prodotto») e, dopo «Salva», un avviso lo dice.
import { toast } from '@rc/ui/components/sonner';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';

import type { ProductFormDone } from '../components/ProductForm.tsx';
import type { DispensaProduct } from './stock.ts';
import { useDispensa } from './useDispensa.tsx';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La pagina del prodotto l'ha aperta la tabella della Dispensa. */
    fromDispensa?: boolean;
  }
}

/** Lo stato da dare ai link verso la pagina del prodotto. */
export const FROM_DISPENSA = { fromDispensa: true } as const;

/** `product` assente: la pagina «Nuovo prodotto». */
export function useLeaveProductPage(
  product?: DispensaProduct | undefined,
): (outcome: ProductFormDone) => void {
  const router = useRouter();
  const navigate = useNavigate();
  const { returnFocus } = useDispensa();
  const fromDispensa = useLocation({ select: (l) => l.state.fromDispensa === true });
  // La voce della cronologia di questa pagina: un salvataggio lento può finire quando si è
  // già andati altrove (indietro, un link), e allora non si sposta più niente.
  const entry = useLocation({ select: (l) => l.state.__TSR_key });
  return ({ saved, label }) => {
    if (saved) toast(product ? `Salvato «${label}».` : `Aggiunto «${label}».`);
    if (router.history.location.state.__TSR_key !== entry) return;
    const id = saved ?? product?.id;
    returnFocus.current = id ? { productId: id } : 'new';
    // Le uscite di «Salva» e «Annulla»: niente conferma per le modifiche non salvate.
    if (fromDispensa) router.history.back({ ignoreBlocker: true });
    else void navigate({ to: '/dispensa', replace: true, ignoreBlocker: true });
  };
}
