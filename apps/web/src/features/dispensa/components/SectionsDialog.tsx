// Le sezioni della dispensa, come i blocchi del foglio: aggiungere, rinominare (si salva
// con Invio o uscendo dal campo), eliminare (con conferma). I prodotti di una sezione
// eliminata restano, senza sezione.
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@rc/ui/components/alert-dialog';
import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import type { DispensaSection } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

/** Cosa succede ai prodotti di una sezione eliminata. */
function droppedText(count: number): string {
  if (count === 0) return 'Non ci sono prodotti in questa sezione.';
  if (count === 1) return 'Il suo prodotto resta, senza sezione.';
  return `I suoi ${count} prodotti restano, senza sezione.`;
}

function SectionRow({
  section,
  onDelete,
}: {
  section: DispensaSection;
  onDelete: (section: DispensaSection, from: HTMLButtonElement) => void;
}) {
  const { updateSection } = useDispensa();
  const [name, setName] = useState(section.name);

  // Vuoto o uguale: si rimette com'era, senza scrivere niente.
  const save = () => {
    const next = name.trim();
    if (!next || next === section.name) {
      setName(section.name);
      return;
    }
    void updateSection(section.id, { name: next });
  };

  return (
    <li className="flex items-center gap-2">
      <Input
        aria-label={`Nome di «${section.name}»`}
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape' && name !== section.name) {
            // Esc annulla la modifica del nome, non chiude la finestra.
            e.stopPropagation();
            setName(section.name);
          }
        }}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Elimina «${section.name}»`}
        onClick={(e) => onDelete(section, e.currentTarget)}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

export function SectionsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { sections, products, createSection, deleteSection } = useDispensa();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState<DispensaSection | null>(null);
  const [dropOpen, setDropOpen] = useState(false);
  // Con No il fuoco torna sul cestino; eliminata, la riga non c'è più e va su «Nuova sezione».
  const opener = useRef<HTMLButtonElement | null>(null);
  const dropped = useRef(false);
  const newInput = useRef<HTMLInputElement>(null);
  const droppingCount = dropping ? products.filter((p) => p.sectionId === dropping.id).length : 0;

  const add = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    if (await createSection({ name: name.trim() })) setName('');
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Sezioni</DialogTitle>
          <DialogDescription>
            Dividono la dispensa come i blocchi del foglio: Cucina, Lavatrice… Eliminando una
            sezione, i suoi prodotti restano senza sezione.
          </DialogDescription>
        </DialogHeader>

        <ul className="grid gap-2">
          {[...sections]
            .sort((a, b) => collator.compare(a.name, b.name))
            .map((section) => (
              <SectionRow
                key={section.id}
                section={section}
                onDelete={(s, from) => {
                  opener.current = from;
                  dropped.current = false;
                  setDropping(s);
                  setDropOpen(true);
                }}
              />
            ))}
          {sections.length === 0 && (
            <li className="text-muted-foreground text-sm">Nessuna sezione ancora.</li>
          )}
        </ul>

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Input
            ref={newInput}
            aria-label="Nuova sezione"
            placeholder="Nuova sezione"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            type="submit"
            disabled={busy || !name.trim()}
            focusableWhenDisabled
            className="aria-disabled:opacity-50"
          >
            <Plus /> Aggiungi
          </Button>
        </form>

        <AlertDialog open={dropOpen} onOpenChange={setDropOpen}>
          <AlertDialogContent
            finalFocus={() => (dropped.current ? newInput.current : opener.current) ?? true}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Eliminare «{dropping?.name ?? ''}»?</AlertDialogTitle>
              <AlertDialogDescription>{droppedText(droppingCount)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>No</AlertDialogCancel>
              <Button
                variant="destructive"
                onClick={() => {
                  dropped.current = true;
                  setDropOpen(false);
                  if (dropping) void deleteSection(dropping.id);
                }}
              >
                Sì, elimina
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
