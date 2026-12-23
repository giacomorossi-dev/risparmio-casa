// Sopra le Offerte: «Aggiungi un prodotto» apre la finestra del prodotto, che con due o
// più preset chiede in quale (di partenza quello del filtro, se no il primo). Preset e
// categorie si gestiscono dall'intestazione.

import { Button } from '@rc/ui/components/button';
import { toast } from '@rc/ui/components/sonner';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import { ProductDialog } from '../components/ProductDialog.tsx';
import { useVolantini } from '../lib/useVolantini.tsx';

export function AddProduct({ filterPreset }: { filterPreset: string | null }) {
  const v = useVolantini();
  const [open, setOpen] = useState(false);
  if (v.presets.length === 0) return null;
  return (
    <>
      <Button variant="outline" className="justify-self-start" onClick={() => setOpen(true)}>
        <Plus /> Aggiungi un prodotto
      </Button>
      <ProductDialog
        open={open}
        onOpenChange={setOpen}
        presetId={filterPreset}
        rule={null}
        choosePreset
        onSaved={(rule, preset) => toast(`Aggiunto «${rule.name}» a ${preset.name}.`)}
      />
    </>
  );
}
