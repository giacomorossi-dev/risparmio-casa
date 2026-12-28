import { createFileRoute } from '@tanstack/react-router';
import { useRef } from 'react';

import { BackLink } from '../../components/BackLink.tsx';
import { GroupForm } from '../../features/dispensa/components/GroupForm.tsx';
import type { DispensaGroup } from '../../features/dispensa/lib/stock.ts';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';
import { useLeaveGroupPage } from '../../features/dispensa/lib/useLeavePage.ts';

export const Route = createFileRoute('/dispensa/prodotto/$id')({
  head: () => ({
    meta: [{ title: 'Modifica prodotto · Dispensa · Risparmio Casa' }],
  }),
  component: GroupPage,
});

function GroupPage() {
  const { id } = Route.useParams();
  const { groups, loading, loaded } = useDispensa();
  const current = groups.find((g) => g.id === id);
  // Il prodotto visto la prima volta: se una rilettura lo perde (eliminato altrove), il
  // modulo resta coi dati scritti e «Salva» dirà che non si è salvato.
  const seen = useRef<DispensaGroup | undefined>(undefined);
  if (current || seen.current?.id !== id) seen.current = current;
  const group = current ?? seen.current;
  const leave = useLeaveGroupPage(group);

  if (group) return <GroupForm key={id} group={group} onDone={leave} />;
  if (loading) return <p className="text-muted-foreground">Caricamento…</p>;
  return (
    <div className="grid justify-items-start gap-4">
      <BackLink to="/dispensa">Torna alla Dispensa</BackLink>
      <p className="text-muted-foreground">
        {loaded
          ? 'Questo prodotto non c’è più.'
          : 'La dispensa non si è letta: ricarica la pagina per riprovare.'}
      </p>
    </div>
  );
}
