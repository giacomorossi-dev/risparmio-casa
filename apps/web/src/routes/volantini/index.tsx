import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { PurchasesTab } from '../../features/volantini/acquisti/PurchasesTab.tsx';
import type { GroupNavigation } from '../../features/volantini/components/GroupPanes.tsx';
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
  // La scheda sta nell'indirizzo (una sconosciuta vale Offerte), e con lei il
  // gruppo scelto: un gruppo delle Offerte o un'insegna della scheda Volantini.
  // Cambiando scheda il gruppo si perde.
  validateSearch: (search: Record<string, unknown>): { scheda?: Tab; gruppo?: string } => ({
    ...(isTab(search.scheda) && search.scheda !== 'offerte' && { scheda: search.scheda }),
    ...(typeof search.gruppo === 'string' && search.gruppo !== '' && { gruppo: search.gruppo }),
  }),
  head: () => ({ meta: [{ title: 'Volantini · Risparmio Casa' }] }),
  component: VolantiniPage,
});

function VolantiniPage() {
  // Il valore grezzo può arrivare anche se validateSearch lo scarta: si ricontrolla.
  const { scheda: asked, gruppo } = Route.useSearch();
  const tab: Tab = isTab(asked) ? asked : 'offerte';
  const navigate = Route.useNavigate();
  const router = useRouter();
  // Il gruppo l'ha aperto questa pagina, aggiungendo un passo: tornare indietro
  // lo toglie. Aperto da un link o ricaricando no: lì indietro uscirebbe dal sito.
  const pushed = useRef(false);
  const showGroup = (key: string | null, how: GroupNavigation) => {
    pushed.current = key !== null && how === 'push';
    // Senza tornare in cima: il gruppo si apre dove si è toccato.
    void navigate({
      search: {
        ...(tab !== 'offerte' && { scheda: tab }),
        ...(key !== null && { gruppo: key }),
      },
      replace: how === 'replace',
      resetScroll: false,
    });
  };
  const backToGroups = () => {
    if (pushed.current) router.history.back();
    else showGroup(null, 'replace');
    pushed.current = false;
  };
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
            group={gruppo}
            onGroup={showGroup}
            onBack={backToGroups}
          />
        ) : tab === 'volantini' ? (
          <FlyersTab group={gruppo} onGroup={showGroup} onBack={backToGroups} />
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
