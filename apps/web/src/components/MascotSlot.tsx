import { cn } from '@rc/ui/lib/utils';
import type { LucideIcon } from 'lucide-react';

type Props = {
  icon: LucideIcon;
  label: string;
  className?: string;
};

// Slot mascotte: per ora l'icona lucide dell'app nel quadratino del suo colore vivo, che si
// accende (shadow-glow, stile «Morbido»). Sostituire con un'illustrazione dedicata più avanti.
export const MascotSlot = ({ icon: Icon, label, className }: Props) => (
  <div
    role="img"
    aria-label={label}
    className={cn(
      'bg-app text-app-foreground shadow-glow flex size-14 shrink-0 items-center justify-center rounded-[1rem]',
      className,
    )}
  >
    <Icon className="size-7" aria-hidden="true" />
  </div>
);
