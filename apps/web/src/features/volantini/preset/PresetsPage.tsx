// La pagina Preset: un riquadro per preset, in ordine alfabetico, la finestra per
// crearne uno nuovo o rinominarlo e la conferma per eliminarlo. Le Offerte cercano
// in tutti.

import type { Preset } from '@rc/dc/model';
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
import { toast } from '@rc/ui/components/sonner';
import { Link } from '@tanstack/react-router';
import { Layers, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { EmptyState } from '../components/EmptyState.tsx';
import { PresetEditor } from '../components/PresetEditor.tsx';
import { SubPageHeader } from '../components/SubPageHeader.tsx';
import { sortedPresets } from '../lib/presetScope.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { PresetCard } from './PresetCard.tsx';

export function PresetsPage() {
  const { presets, removePreset } = useVolantini();
  const [deleting, setDeleting] = useState<Preset | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  // Dopo No il fuoco torna su Elimina; dopo Sì quel riquadro non c'è più: va sul
  // pulsante per crearne uno («Nuovo preset» o, se non ne resta nessuno, «Crea il primo»).
  const finalFocus = () => (opener.current?.isConnected ? opener.current : createButton.current);
  const askDelete = (p: Preset, from: HTMLElement) => {
    opener.current = from;
    setDeleting(p);
    setDeleteOpen(true);
  };
  const [editor, setEditor] = useState<{ open: boolean; presetId: string | null }>({
    open: false,
    presetId: null,
  });
  const open = (presetId: string | null) => setEditor({ open: true, presetId });
  // Un preset appena creato non ha negozi: chiusa la finestra, il fuoco va sul suo
  // «Aggiungi negozi» (deciso a finestra smontata, quando il riquadro nuovo c'è).
  const created = useRef<string | null>(null);
  const addShops = useRef(new Map<string, HTMLButtonElement>());
  const editorFocus = () => {
    const id = created.current;
    created.current = null;
    return (id && addShops.current.get(id)) || true;
  };
  return (
    <div className="grid grid-cols-1 gap-6">
      <SubPageHeader title="Preset">
        Un preset è un elenco di negozi e di prodotti da cercare nei loro volantini: per esempio
        «Spesa della settimana» o «Detersivi». Le Offerte cercano in tutti i preset.
      </SubPageHeader>
      {presets.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Ancora nessun preset"
          actions={
            <>
              <Button ref={createButton} onClick={() => open(null)}>
                <Plus /> Crea il primo preset
              </Button>
              <Link to="/volantini/importa" className="text-sm underline underline-offset-4">
                Importa i dati di dove-conviene
              </Link>
            </>
          }
        >
          Gli dai un nome, poi scegli i negozi e i prodotti da cercare nei loro volantini.
        </EmptyState>
      ) : (
        <>
          <Button ref={createButton} className="justify-self-start" onClick={() => open(null)}>
            <Plus /> Nuovo preset
          </Button>
          {sortedPresets(presets).map((p) => (
            <PresetCard
              key={p.id}
              preset={p}
              onEdit={() => open(p.id)}
              addShopsRef={(el) => {
                if (el) addShops.current.set(p.id, el);
                else addShops.current.delete(p.id);
              }}
              onDelete={(from) => askDelete(p, from)}
            />
          ))}
        </>
      )}
      <PresetEditor
        open={editor.open}
        presetId={editor.presetId}
        onClose={() => setEditor({ open: false, presetId: editor.presetId })}
        onCreated={(p) => {
          created.current = p.id;
        }}
        finalFocus={editorFocus}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent finalFocus={finalFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare «{deleting?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Le Offerte non cercano più i suoi prodotti, e le sue insegne che nessun altro preset
              usa non si leggono più. Lista della spesa e acquisti restano come sono.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                // Un doppio clic: il secondo arriva a finestra già chiusa e non rifà niente.
                if (deleting && deleteOpen) {
                  removePreset(deleting.id);
                  toast(`Eliminato «${deleting.name}».`);
                }
                setDeleteOpen(false);
              }}
            >
              Sì, elimina
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
