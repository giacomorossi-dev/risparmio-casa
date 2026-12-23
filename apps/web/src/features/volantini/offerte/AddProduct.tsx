// Sopra le Offerte: aggiungere un prodotto a un preset (con due o più, il menu dice a
// quale), e i link alla pagina dei preset e alle categorie. Rifinire una regola si fa
// nella pagina Preset.

import { sameRuleName } from '@rc/dc/model';
import { buttonVariants } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Layers, Tags } from 'lucide-react';
import { useId, useState } from 'react';

import { sortedPresets } from '../lib/presetScope.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { NAME_TAKEN } from './RuleEditor.tsx';

const LINK = cn(buttonVariants({ variant: 'ghost', size: 'sm' }));

export function AddProduct({ filterPreset }: { filterPreset: string | null }) {
  const v = useVolantini();
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [taken, setTaken] = useState(false);
  const hintId = useId();
  const sorted = sortedPresets(v.presets);
  // Di partenza il preset del filtro, se ce n'è uno, altrimenti il primo.
  const target =
    v.presets.find((p) => p.id === chosen) ??
    v.presets.find((p) => p.id === filterPreset) ??
    sorted[0];
  if (!target) return null;
  /** `typed` è il campo com'è ora: con un Invio veloce lo stato può non averlo ancora. */
  const add = (typed: string) => {
    const name = typed.trim();
    if (!name) return;
    if (target.products.some((r) => sameRuleName(r.name, name))) {
      setTaken(true);
      return;
    }
    v.updatePreset(target.id, {
      name: target.name,
      retailers: target.retailers,
      products: [...target.products, { name }],
    });
    setText('');
  };
  const items = sorted.map((p) => ({ value: p.id, label: p.name }));
  return (
    <div className="grid max-w-4xl gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Aggiungi un prodotto"
          aria-describedby={hintId}
          aria-invalid={taken || undefined}
          placeholder="Aggiungi un prodotto"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setTaken(false);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add(e.currentTarget.value);
          }}
          className="bg-background h-8 w-full max-w-xs rounded-full"
        />
        {items.length > 1 && (
          <Select
            items={items}
            value={target.id}
            onValueChange={(id) => {
              if (!id) return;
              setChosen(id);
              setTaken(false);
            }}
          >
            <SelectTrigger aria-label="Aggiungilo al preset" size="sm">
              <span aria-hidden className="text-muted-foreground">
                in
              </span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
          <Link to="/volantini/preset" className={LINK}>
            <Layers /> Gestisci i preset
          </Link>
          <Link to="/volantini/categorie" className={LINK}>
            <Tags /> Categorie
          </Link>
        </div>
      </div>
      <p
        id={hintId}
        role={taken ? 'alert' : undefined}
        className={cn('text-xs', taken ? 'text-destructive' : 'text-muted-foreground')}
      >
        {taken
          ? NAME_TAKEN
          : 'Scrivi e premi Invio; i prodotti si rifiniscono nella pagina dei preset.'}
      </p>
    </div>
  );
}
