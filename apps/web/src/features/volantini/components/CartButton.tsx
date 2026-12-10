// Adds a result to the shopping list, or takes it out.

import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ShoppingCart } from 'lucide-react';

interface Props {
  inList: boolean;
  onToggle: () => void;
}

export const CartButton = ({ inList, onToggle }: Props) => (
  <Button
    type="button"
    variant="ghost"
    size="icon-sm"
    // One name and a pressed state: "Nella lista della spesa, premuto".
    aria-pressed={inList}
    aria-label="Nella lista della spesa"
    title={inList ? 'Togli dalla lista della spesa' : 'Aggiungi alla lista della spesa'}
    onClick={onToggle}
    className={cn(inList ? 'text-primary' : 'text-muted-foreground')}
  >
    <ShoppingCart fill={inList ? 'currentColor' : 'none'} />
  </Button>
);
