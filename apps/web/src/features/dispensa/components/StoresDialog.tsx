import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

import { useDispensa } from '../lib/useDispensa.tsx';

export function StoresDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { stores, createStore, deleteStore } = useDispensa();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!name.trim()) return;
    setBusy(true);
    await createStore({ name: name.trim(), ...(address.trim() && { address: address.trim() }) });
    setName('');
    setAddress('');
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Negozi</DialogTitle>
          <DialogDescription>Dove fai la spesa. Servono per tracciare i prezzi.</DialogDescription>
        </DialogHeader>

        <ul className="grid gap-2">
          {stores.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{s.name}</span>
                {s.address ? <span className="text-muted-foreground"> · {s.address}</span> : null}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Elimina ${s.name}`}
                onClick={() => deleteStore(s.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
          {stores.length === 0 && (
            <li className="text-muted-foreground text-sm">Nessun negozio ancora.</li>
          )}
        </ul>

        <div className="flex items-end gap-2">
          <Input placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Indirizzo (opz.)"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <Button onClick={add} disabled={busy || !name.trim()}>
            Aggiungi
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
