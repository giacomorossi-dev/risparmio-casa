import type { Retailer } from '@rc/dc/model';
import { Avatar, AvatarFallback, AvatarImage } from '@rc/ui/components/avatar';
import { cn } from '@rc/ui/lib/utils';

import { retailerInitials } from '../lib/retailers.ts';

/** Il logo di un'insegna, con le iniziali se l'immagine non arriva. Il nome gli sta sempre accanto: per i lettori di schermo non c'è. */
export function RetailerLogo({ r, className }: { r: Retailer; className?: string }) {
  return (
    <Avatar aria-hidden className={cn('size-5', className)}>
      <AvatarImage src={r.imageUrl} alt="" />
      <AvatarFallback className="text-[0.6rem]">{retailerInitials(r.name)}</AvatarFallback>
    </Avatar>
  );
}
