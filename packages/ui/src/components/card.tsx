// Wrapper applicativo: isola l'app dal primitivo shadcn (./ui/card).
// Importa sempre da @rc/ui/components/card, mai da @rc/ui/components/ui/card.
import type * as React from 'react';

import { cn } from '../lib/utils.ts';
import { Card as CardPrimitive } from './ui/card.tsx';

/** Default di progetto (stile «Morbido»): l'ombra morbida sotto ogni scheda. */
function Card({ className, ...props }: React.ComponentProps<typeof CardPrimitive>) {
  return <CardPrimitive className={cn('shadow-soft', className)} {...props} />;
}

export {
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './ui/card.tsx';
export { Card };
