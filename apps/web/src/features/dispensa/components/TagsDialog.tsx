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

export function TagsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { tags, createTag, deleteTag } = useDispensa();
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('#2dd4bf');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!label.trim()) return;
    setBusy(true);
    await createTag({ label: label.trim(), color });
    setLabel('');
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tag</DialogTitle>
          <DialogDescription>Etichette colorate per organizzare i prodotti.</DialogDescription>
        </DialogHeader>

        <ul className="grid gap-2">
          {tags.map((tag) => (
            <li
              key={tag.id}
              className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ backgroundColor: tag.color }}
                  aria-hidden="true"
                />
                {tag.label}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Elimina ${tag.label}`}
                onClick={() => deleteTag(tag.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
          {tags.length === 0 && (
            <li className="text-muted-foreground text-sm">Nessun tag ancora.</li>
          )}
        </ul>

        <div className="flex items-end gap-2">
          <Input
            type="color"
            className="h-9 w-12 p-1"
            aria-label="Colore"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
          <Input placeholder="Etichetta" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Button onClick={add} disabled={busy || !label.trim()}>
            Aggiungi
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
