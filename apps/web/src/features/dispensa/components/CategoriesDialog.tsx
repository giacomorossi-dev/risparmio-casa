// La finestra «Categorie» della dispensa: le categorie nell'ordine della pagina, con le
// frecce per spostarle (si salva subito), Modifica (nome, icona, colore: la finestrella
// comune ai Volantini), Elimina (con conferma; i prodotti restano, senza categoria) e
// «Nuova categoria», che va in fondo. Nel codice le categorie sono le «sezioni».
import { CATEGORY_COLORS, sameCategoryName } from '@rc/dc/model';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { toast } from '@rc/ui/components/sonner';
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import {
  CategoryEditorDialog,
  type CategoryLook,
} from '../../../components/category/CategoryEditorDialog.tsx';
import { CATEGORY_ICON } from '../../../components/category/categoryIcons.ts';
import { categoryStyle } from '../../../components/category/categoryStyle.ts';
import type { DispensaSection } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

export const CATEGORY_TAKEN = 'C’è già una categoria con questo nome.';

const productsText = (n: number) => (n === 1 ? '1 prodotto' : `${n} prodotti`);

/** Cosa succede ai prodotti di una categoria eliminata. */
function droppedText(count: number): string {
  if (count === 0) return 'Non ci sono prodotti in questa categoria.';
  if (count === 1) return 'Il suo prodotto resta, senza categoria.';
  return `I suoi ${count} prodotti restano, senza categoria.`;
}

/** Solo i campi cambiati: il server non riscrive il resto. */
function changes(before: DispensaSection, after: CategoryLook): Partial<CategoryLook> {
  const out: Partial<CategoryLook> = {};
  if (after.name !== before.name) out.name = after.name;
  if (after.icon !== before.icon) out.icon = after.icon;
  if (after.color !== before.color) out.color = after.color;
  return out;
}

function CategoryRow({
  section,
  count,
  first,
  last,
  onMove,
  onEdit,
  onDelete,
}: {
  section: DispensaSection;
  count: number;
  first: boolean;
  last: boolean;
  onMove: (dir: 'up' | 'down') => void;
  onEdit: (from: HTMLButtonElement) => void;
  onDelete: (from: HTMLButtonElement) => void;
}) {
  const { Icon } = CATEGORY_ICON[section.icon];
  return (
    <li
      data-testid="category-row"
      data-category-name={section.name}
      className="flex items-center gap-2 rounded-2xl border py-2 pr-2 pl-3"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-xl"
        style={categoryStyle(section.color)}
      >
        <Icon className="size-4" />
      </span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="truncate font-medium">{section.name}</span>
        <span className="text-muted-foreground text-xs">{productsText(count)}</span>
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Sposta su ${section.name}`}
        data-move={`${section.id}:up`}
        disabled={first}
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
        onClick={() => onMove('up')}
      >
        <ChevronUp />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Sposta giù ${section.name}`}
        data-move={`${section.id}:down`}
        disabled={last}
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
        onClick={() => onMove('down')}
      >
        <ChevronDown />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Modifica ${section.name}`}
        data-edit={section.id}
        onClick={(e) => onEdit(e.currentTarget)}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Elimina ${section.name}`}
        onClick={(e) => onDelete(e.currentTarget)}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

export function CategoriesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { sections, groups, createSection, updateSection, deleteSection, reorderSections } =
    useDispensa();
  const ordered = [...sections].sort((a, b) => a.position - b.position);
  const countOf = (id: string) => groups.filter((g) => g.sectionId === id).length;

  const list = useRef<HTMLUListElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  // Dove torna il fuoco chiudendo la finestrella o la conferma.
  const opener = useRef<HTMLElement | null>(null);
  const dropped = useRef(false);
  const [editing, setEditing] = useState<DispensaSection | 'new' | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [dropping, setDropping] = useState<DispensaSection | null>(null);
  const [dropOpen, setDropOpen] = useState(false);

  const move = (index: number, dir: 'up' | 'down') => {
    const to = dir === 'up' ? index - 1 : index + 1;
    const moving = ordered[index];
    if (!moving || to < 0 || to >= ordered.length) return;
    const ids = ordered.map((s) => s.id);
    ids.splice(index, 1);
    ids.splice(to, 0, moving.id);
    void reorderSections(ids).then((ok) => {
      if (!ok) toast('L’ordine non si è salvato: ecco le categorie come sono adesso.');
    });
    // Spostando la riga il browser può perdere il fuoco: lo si rimette sulla stessa freccia.
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-move="${moving.id}:${dir}"]`)
        ?.focus({ preventScroll: true }),
    );
  };

  const initial: CategoryLook =
    editing && editing !== 'new'
      ? { name: editing.name, icon: editing.icon, color: editing.color }
      : {
          name: '',
          icon: 'package',
          color: CATEGORY_COLORS.find((c) => !sections.some((s) => s.color === c)) ?? 'grigio',
        };

  const save = (look: CategoryLook) => {
    const target = editing;
    if (!target) return;
    if (target === 'new') return notify(createSection(look), look);
    const patch = changes(target, look);
    // Niente di cambiato: niente da salvare (il server risponderebbe 400).
    if (Object.keys(patch).length > 0) notify(updateSection(target.id, patch), look);
  };
  const notify = (done: Promise<boolean>, look: CategoryLook) => {
    void done.then((ok) => {
      if (!ok) toast(`«${look.name}» non si è salvata: riprova.`);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Categorie</DialogTitle>
          <DialogDescription>
            La pagina le mostra in quest’ordine: spostale con le frecce. Eliminando una categoria, i
            suoi prodotti restano senza categoria.
          </DialogDescription>
        </DialogHeader>

        <ul ref={list} className="grid max-h-[60vh] gap-2 overflow-y-auto">
          {ordered.map((section, i) => (
            <CategoryRow
              key={section.id}
              section={section}
              count={countOf(section.id)}
              first={i === 0}
              last={i === ordered.length - 1}
              onMove={(dir) => move(i, dir)}
              onEdit={(from) => {
                opener.current = from;
                setEditing(section);
                setEditorOpen(true);
              }}
              onDelete={(from) => {
                opener.current = from;
                dropped.current = false;
                setDropping(section);
                setDropOpen(true);
              }}
            />
          ))}
          {ordered.length === 0 && (
            <li className="text-muted-foreground text-sm">Nessuna categoria ancora.</li>
          )}
        </ul>

        <DialogFooter className="sm:justify-between">
          <Button
            ref={newButton}
            variant="outline"
            onClick={(e) => {
              opener.current = e.currentTarget;
              setEditing('new');
              setEditorOpen(true);
            }}
          >
            <Plus /> Nuova categoria
          </Button>
          <Button onClick={() => onOpenChange(false)}>Fatto</Button>
        </DialogFooter>

        <CategoryEditorDialog
          title={editing === 'new' ? 'Nuova categoria' : 'Modifica categoria'}
          initial={initial}
          open={editorOpen}
          onOpenChange={setEditorOpen}
          finalFocus={() => opener.current}
          nameError={(name) => {
            if (name.trim() === '') return 'Scrivi un nome.';
            const self = editing === 'new' ? null : editing?.id;
            const taken = sections.some((s) => s.id !== self && sameCategoryName(s.name, name));
            return taken ? CATEGORY_TAKEN : null;
          }}
          onSave={save}
        />

        <AlertDialog open={dropOpen} onOpenChange={setDropOpen}>
          <AlertDialogContent
            finalFocus={() => (dropped.current ? newButton.current : opener.current) ?? true}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Eliminare «{dropping?.name ?? ''}»?</AlertDialogTitle>
              <AlertDialogDescription>
                {droppedText(dropping ? countOf(dropping.id) : 0)}
              </AlertDialogDescription>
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
