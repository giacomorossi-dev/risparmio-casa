import { createFileRoute } from '@tanstack/react-router';

import { GroupForm } from '../../features/dispensa/components/GroupForm.tsx';
import { useLeaveGroupPage } from '../../features/dispensa/lib/useLeavePage.ts';

export const Route = createFileRoute('/dispensa/prodotto/nuovo')({
  head: () => ({
    meta: [{ title: 'Nuovo prodotto · Dispensa · Risparmio Casa' }],
  }),
  component: NewGroupPage,
});

function NewGroupPage() {
  const leave = useLeaveGroupPage();
  return <GroupForm onDone={leave} />;
}
