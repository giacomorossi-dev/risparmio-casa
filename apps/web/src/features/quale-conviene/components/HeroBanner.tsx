import { Button } from '@rc/ui/components/button';
import { HelpCircle } from 'lucide-react';

import { appBySlug } from '../../../apps.ts';
import { Hero } from '../../../components/Hero.tsx';
import { APP_NAME } from '../lib/brand.ts';

// Evento ascoltato da OnboardingDialog per aprire il tour guidato.
const OPEN_EVENT = 'qc:open-onboarding';

const openTour = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT));
};

export default function HeroBanner() {
  return (
    <Hero
      ariaLabel={`${APP_NAME} — banner`}
      icon={appBySlug('quale-conviene').mascot}
      title={
        <>
          Scopri quale prodotto
          <br />
          conviene davvero
        </>
      }
      subtitle="Normalizza il prezzo all'unità — fra formati, marche e confezioni diverse — e leggi il verdetto in un colpo d'occhio."
    >
      <Button variant="outline" onClick={openTour}>
        <HelpCircle />
        Scopri come funziona
      </Button>
    </Hero>
  );
}
