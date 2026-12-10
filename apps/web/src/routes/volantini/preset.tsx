import { createFileRoute } from '@tanstack/react-router';

import { PresetsView } from '../../features/volantini/components/PresetsView.tsx';
import { useVolantini } from '../../features/volantini/lib/useVolantini.tsx';

export const Route = createFileRoute('/volantini/preset')({
  head: () => ({
    meta: [
      { title: 'Preset · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: PresetPage,
});

function PresetPage() {
  const { presets, catalog, editor } = useVolantini();
  return (
    <PresetsView
      presets={presets}
      bySlug={catalog.bySlug}
      onRequestCreate={editor.openCreate}
      onRequestEdit={editor.openEdit}
      onRequestDuplicate={editor.openDuplicate}
      onRequestDelete={editor.requestDelete}
    />
  );
}
