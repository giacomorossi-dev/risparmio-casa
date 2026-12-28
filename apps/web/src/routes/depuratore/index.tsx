import { createFileRoute } from '@tanstack/react-router';
import { ClipboardList } from 'lucide-react';

import { appBySlug } from '../../apps.ts';
import { Hero } from '../../components/Hero.tsx';
import { EmptyState } from '../../features/volantini/components/EmptyState.tsx';

export const Route = createFileRoute('/depuratore/')({
  head: () => ({
    meta: [{ title: 'Depuratore · Risparmio Casa' }],
  }),
  component: DepuratoreIndex,
});

// Per ora solo la pagina: il questionario arriva più avanti.
function DepuratoreIndex() {
  return (
    <div className="space-y-8">
      <Hero
        icon={appBySlug('depuratore').mascot}
        title="Ti conviene il depuratore?"
        subtitle="Qualche domanda su casa tua, sull’acqua che bevi e su quanto spendi: poi facciamo i conti."
      />
      <EmptyState icon={ClipboardList} title="In arrivo">
        Qui arriverà il questionario: quante persone siete, quanta acqua in bottiglia comprate,
        quanto è dura l’acqua del rubinetto. Alla fine, se il depuratore conviene e quale tipo.
      </EmptyState>
    </div>
  );
}
