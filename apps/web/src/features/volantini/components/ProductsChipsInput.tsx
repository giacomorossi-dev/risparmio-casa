import { formatPrice, type ProductQuery } from '@rc/dc/model';
import { Input } from '@rc/ui/components/input';
import { cn } from '@rc/ui/lib/utils';
import { X } from 'lucide-react';
import { type KeyboardEvent, useState } from 'react';
import { parseProduct } from '../lib/products.ts';

interface Props {
  value: ProductQuery[];
  onChange: (next: ProductQuery[]) => void;
  /** The text typed and not added yet: it counts as a change. */
  onPendingChange?: (text: string) => void;
  placeholder?: string;
  className?: string;
}

export const ProductsChipsInput = ({
  value,
  onChange,
  onPendingChange,
  placeholder,
  className,
}: Props) => {
  const [input, setInput] = useState('');

  const type = (text: string) => {
    setInput(text);
    onPendingChange?.(text);
  };

  /** Adds what's typed: on Enter, and when leaving the field (e.g. Salva). */
  const commit = () => {
    const parsed = parseProduct(input);
    if (!parsed) return;
    onChange([...value, parsed]);
    type('');
  };

  const remove = (i: number) => {
    onChange(value.filter((_, idx) => idx !== i));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commit();
    }
  };

  return (
    <div className={cn('space-y-2', className)}>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((p, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the same product can appear twice
              key={i}
              className="bg-secondary text-secondary-foreground inline-flex items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm"
            >
              <span className="font-medium">{p.name}</span>
              {p.maxPrice !== undefined && (
                <span className="text-muted-foreground text-xs">≤ {formatPrice(p.maxPrice)}</span>
              )}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`rimuovi ${p.name}`}
                className="hover:bg-background/60 ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Input
        value={input}
        onChange={(e) => type(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        placeholder={placeholder ?? 'es. latte (Invio) — burro,4 per max € 4 (Invio)'}
      />
    </div>
  );
};
