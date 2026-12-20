import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { PurchasesTab } from '../../features/volantini/acquisti/PurchasesTab.tsx';
import { PresetEditor } from '../../features/volantini/components/PresetEditor.tsx';
import {
  isTab,
  PANEL_ID,
  type Tab,
  tabId,
  VolantiniTabs,
} from '../../features/volantini/components/VolantiniTabs.tsx';
import { ShoppingTab } from '../../features/volantini/lista/ShoppingTab.tsx';
import { OfferteTab } from '../../features/volantini/offerte/OfferteTab.tsx';
import { FlyersTab } from '../../features/volantini/volantini/FlyersTab.tsx';

export const Route = createFileRoute('/volantini/')({
  // La scheda sta nell'indirizzo; una sconosciuta vale Offerte.
  validateSearch: (search: Record<string, unknown>): { scheda?: Tab } =>
    isTab(search.scheda) && search.scheda !== 'offerte' ? { scheda: search.scheda } : {},
  head: () => ({ meta: [{ title: 'Volantini · Risparmio Casa' }] }),
  component: VolantiniPage,
});

function VolantiniPage() {
  // Il valore grezzo può arrivare anche se validateSearch lo scarta: si ricontrolla.
  const asked = Route.useSearch().scheda;
  const tab: Tab = isTab(asked) ? asked : 'offerte';
  const navigate = Route.useNavigate();
  const show = (t: Tab) =>
    void navigate({ search: t === 'offerte' ? {} : { scheda: t }, replace: true });
  const [editor, setEditor] = useState<{ open: boolean; presetId: string | null }>({
    open: false,
    presetId: null,
  });
  return (
    <div className="grid gap-8">
      <VolantiniTabs tab={tab} onChange={show} />
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(tab)}>
        {tab === 'offerte' ? (
          <OfferteTab
            onEditPreset={(id) => setEditor({ open: true, presetId: id })}
            onNewPreset={() => setEditor({ open: true, presetId: null })}
            onGoToFlyers={() => show('volantini')}
          />
        ) : tab === 'volantini' ? (
          <FlyersTab />
        ) : tab === 'lista' ? (
          <ShoppingTab onGoToOffers={() => show('offerte')} />
        ) : (
          <PurchasesTab />
        )}
      </div>
      <PresetEditor
        open={editor.open}
        presetId={editor.presetId}
        onClose={() => setEditor({ open: false, presetId: editor.presetId })}
      />
    </div>
  );
}
