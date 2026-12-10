import { Button } from '@rc/ui/components/button';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useRef, useState } from 'react';

import { ConfirmDialog } from '../../features/volantini/components/ConfirmDialog.tsx';
import { LocationPicker } from '../../features/volantini/components/LocationPicker.tsx';
import { PresetEditorDialog } from '../../features/volantini/components/PresetEditorDialog.tsx';
import { VolantiniNav } from '../../features/volantini/components/VolantiniNav.tsx';
import {
  usePresetDialogs,
  useVolantini,
  VolantiniProvider,
} from '../../features/volantini/lib/useVolantini.tsx';

export const Route = createFileRoute('/volantini')({
  component: VolantiniLayout,
});

// Volantini è per-utente: l'API usa sempre l'utente locale unico. Lo stato vive
// qui, sopra le pagine: la ricerca in corso sopravvive al cambio di scheda.
function VolantiniLayout() {
  return (
    <VolantiniProvider>
      <VolantiniFrame />
    </VolantiniProvider>
  );
}

const ERROR_BOX = 'rounded-md bg-destructive/10 px-3 py-2 text-destructive text-sm';

function VolantiniFrame() {
  const { ready, loadError, reload, save, shopping, place, setPlace } = useVolantini();
  const [locationOpen, setLocationOpen] = useState(false);
  const locationTrigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="space-y-6">
      {/* Relative: il pannello della località si apre sotto l'intestazione. */}
      <header className="relative space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Volantini</h1>
          {/* Solo con lo stato caricato: prima la località non è ancora quella salvata. */}
          <div className="flex h-8 items-center">
            {ready && (
              <LocationPicker
                place={place}
                onChange={setPlace}
                open={locationOpen}
                onOpenChange={setLocationOpen}
                triggerRef={locationTrigger}
              />
            )}
          </div>
        </div>
        <VolantiniNav toBuy={shopping.toBuy} />
      </header>
      {/* Oscura la pagina ma non l'intestazione, come dc. */}
      {ready && locationOpen && (
        <div
          aria-hidden
          onClick={() => {
            setLocationOpen(false);
            locationTrigger.current?.focus();
          }}
          className="fixed inset-0 z-40 bg-black/40"
        />
      )}
      {loadError && (
        <div className={`${ERROR_BOX} flex flex-wrap items-center gap-3`}>
          <p>{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            Riprova
          </Button>
        </div>
      )}
      {save.error && <p className={ERROR_BOX}>{save.error}</p>}
      {/* Sul server e finché lo stato non arriva dall'API. */}
      {ready ? <Outlet /> : !loadError && <p className="text-muted-foreground">Caricamento…</p>}
      <PresetDialogs />
    </div>
  );
}

/** L'editor e la conferma di eliminazione, aperti da qualunque pagina. */
function PresetDialogs() {
  const { presets, catalog } = useVolantini();
  const { editor, setEditorOpen, saveEditor, deleting, closeDelete, confirmDelete } =
    usePresetDialogs();
  return (
    <>
      <PresetEditorDialog
        open={editor.open}
        onOpenChange={setEditorOpen}
        mode={editor.mode}
        editingId={editor.editingId}
        initial={editor.initial}
        presets={presets}
        catalog={catalog}
        onSave={saveEditor}
      />
      <ConfirmDialog
        open={deleting.open}
        onOpenChange={(o) => !o && closeDelete()}
        title={`Eliminare il preset «${deleting.name}»?`}
        description="L'azione non può essere annullata."
        confirmLabel="Elimina"
        destructive
        onConfirm={confirmDelete}
      />
    </>
  );
}
