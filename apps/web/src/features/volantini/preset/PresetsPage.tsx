// La pagina Preset: un riquadro per preset, in ordine alfabetico, e la finestra
// per crearne uno nuovo o modificarlo. Le Offerte cercano in tutti.

import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import { PresetEditor } from '../components/PresetEditor.tsx';
import { DISPLAY } from '../components/Price.tsx';
import { sortedPresets } from '../lib/presetScope.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { PresetCard } from './PresetCard.tsx';

export function PresetsPage() {
  const { presets } = useVolantini();
  const [editor, setEditor] = useState<{ open: boolean; presetId: string | null }>({
    open: false,
    presetId: null,
  });
  const open = (presetId: string | null) => setEditor({ open: true, presetId });
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid justify-items-start gap-2">
        <Link
          to="/volantini"
          className="text-muted-foreground text-sm underline underline-offset-4"
        >
          Torna a Volantini
        </Link>
        <h2 className={cn(DISPLAY, 'text-4xl leading-none font-bold')}>Preset</h2>
        <p className="text-muted-foreground max-w-prose">
          Un preset è un elenco di negozi e di prodotti da cercare nei loro volantini: per esempio
          «Spesa della settimana» o «Detersivi». Le Offerte cercano in tutti i preset.
        </p>
      </div>
      {presets.length === 0 ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={() => open(null)}>
            <Plus /> Crea il primo preset
          </Button>
          <Link to="/volantini/importa" className="text-sm underline underline-offset-4">
            Importa i dati di dove-conviene
          </Link>
        </div>
      ) : (
        <>
          <Button className="justify-self-start" onClick={() => open(null)}>
            <Plus /> Nuovo preset
          </Button>
          {sortedPresets(presets).map((p) => (
            <PresetCard key={p.id} preset={p} onEdit={() => open(p.id)} />
          ))}
        </>
      )}
      <PresetEditor
        open={editor.open}
        presetId={editor.presetId}
        onClose={() => setEditor({ open: false, presetId: editor.presetId })}
      />
    </div>
  );
}
