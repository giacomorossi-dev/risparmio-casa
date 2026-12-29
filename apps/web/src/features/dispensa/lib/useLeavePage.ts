// Tornare dalla pagina di una variante o di una voce alla tabella della Dispensa. Se la
// pagina l'ha aperta la Dispensa (lo dice la voce della cronologia), si torna indietro: la
// pagina non resta dietro. Aperta da un link in un'altra scheda o ricaricando no: indietro
// uscirebbe dal sito, e allora si va alla Dispensa sostituendo l'indirizzo. La tabella mette
// il fuoco sulla riga (o su «Nuova voce») e, dopo «Salva», un avviso lo dice.
import { toast } from '@rc/ui/components/sonner';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';

import type { FormDone } from '../components/formParts.tsx';
import type { DispensaGroup, DispensaProduct } from './stock.ts';
import { type ReturnFocus, useDispensa } from './useDispensa.tsx';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La pagina l'ha aperta la tabella della Dispensa. */
    fromDispensa?: boolean;
  }
}

/** Lo stato da dare ai link verso le pagine di varianti e voci. */
export const FROM_DISPENSA = { fromDispensa: true } as const;

function useLeaveDispensaPage(
  focusOf: (saved: string | null) => ReturnFocus,
  toastOf: (label: string | null) => string,
): (outcome: FormDone) => void {
  const router = useRouter();
  const navigate = useNavigate();
  const { returnFocus } = useDispensa();
  const fromDispensa = useLocation({ select: (l) => l.state.fromDispensa === true });
  // La voce della cronologia di questa pagina: un salvataggio lento può finire quando si è
  // già andati altrove (indietro, un link), e allora non si sposta più niente.
  const entry = useLocation({ select: (l) => l.state.__TSR_key });
  return ({ saved, label }) => {
    if (saved) toast(toastOf(label));
    if (router.history.location.state.__TSR_key !== entry) return;
    returnFocus.current = focusOf(saved);
    // Le uscite di «Salva» e «Annulla»: niente conferma per le modifiche non salvate.
    if (fromDispensa) router.history.back({ ignoreBlocker: true });
    else void navigate({ to: '/dispensa', replace: true, ignoreBlocker: true });
  };
}

/**
 * La pagina della variante; `product` assente: una variante nuova, della voce `groupId` se
 * c'è (annullando il fuoco torna su quella voce).
 */
export function useLeaveProductPage(
  product?: DispensaProduct | undefined,
  groupId?: string | undefined,
): (outcome: FormDone) => void {
  return useLeaveDispensaPage(
    (saved) => {
      const id = saved ?? product?.id;
      if (id) return { productId: id };
      return groupId ? { groupId } : 'new';
    },
    (label) => (product ? `Salvata «${label}».` : `Aggiunta «${label}».`),
  );
}

/** La pagina del prodotto (nel codice «group»); `group` assente: un prodotto nuovo. */
export function useLeaveGroupPage(group?: DispensaGroup | undefined): (outcome: FormDone) => void {
  return useLeaveDispensaPage(
    (saved) => {
      const id = saved ?? group?.id;
      return id ? { groupId: id } : 'new';
    },
    (label) => (group ? `Salvato «${label}».` : `Aggiunto «${label}».`),
  );
}
