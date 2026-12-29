// Il negozio di un carico: si scrive e si sceglie tra le insegne dei Volantini (di partenza
// gli ultimi usati e le catene più diffuse), o si tiene il nome scritto («Usa «Amazon»»).
// Svuotare il campo vuol dire nessun negozio.
import { Avatar, AvatarFallback, AvatarImage } from '@rc/ui/components/avatar';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@rc/ui/components/combobox';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import { retailerInitials } from '../../volantini/lib/retailers.ts';
import {
  readRecentStores,
  type StoreOption,
  type StoreRef,
  sameStore,
  storeKey,
  storeOptions,
  storeRef,
} from '../lib/stores.ts';
import { useRetailers } from '../lib/useRetailers.ts';

function StoreLogo({ store }: { store: StoreOption }) {
  return (
    <Avatar aria-hidden className="size-5">
      {store.imageUrl && <AvatarImage src={store.imageUrl} alt="" />}
      <AvatarFallback className="text-[0.6rem]">{retailerInitials(store.name)}</AvatarFallback>
    </Avatar>
  );
}

export function StorePicker({
  id,
  value,
  onChange,
}: {
  /** l'id del campo, per la sua etichetta */
  id: string;
  value: StoreRef | null;
  onChange: (store: StoreRef | null) => void;
}) {
  const retailers = useRetailers();
  const [recent] = useState(readRecentStores);
  const [query, setQuery] = useState(value?.name ?? '');

  // Aprendo col negozio scritto nel campo, Base UI mostra `items`: l'elenco di partenza (col
  // negozio scelto, se non c'è); cercando, le voci trovate (`filteredItems`).
  const starting = storeOptions(retailers, recent, '');
  const items =
    value && !starting.some((s) => sameStore(s, value)) ? [value, ...starting] : starting;
  const found = storeOptions(retailers, recent, query);

  return (
    <Combobox<StoreOption>
      items={items}
      filteredItems={found}
      value={value}
      onValueChange={(v) => onChange(v ? storeRef(v) : null)}
      inputValue={query}
      onInputValueChange={(text, details) => {
        setQuery(text);
        if (text.trim() === '' && details.reason === 'input-change') onChange(null);
      }}
      itemToStringLabel={(s) => s.name}
      isItemEqualToValue={sameStore}
      autoHighlight
    >
      <ComboboxInput
        id={id}
        className="w-full"
        maxLength={120}
        placeholder="Nessuno: cerca o scrivi il negozio"
      />
      <ComboboxContent>
        <ComboboxEmpty>Scrivi il nome del negozio.</ComboboxEmpty>
        <ComboboxList>
          {(s: StoreOption) => (
            <ComboboxItem key={s.create ? 'nuovo' : storeKey(s)} value={s}>
              {s.create ? <Plus aria-hidden /> : <StoreLogo store={s} />}
              {s.create ? `Usa «${s.name}»` : s.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
