// Nelle Offerte, nella scheda Volantini e nelle Categorie: guardare un preset solo o
// tutti. C'è sempre, anche con un preset solo; il filtro non si ricorda.

import type { Preset } from '@rc/dc/model';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';

import { sortedPresets } from '../lib/presetScope.ts';

/** Il valore del menu per «tutti i preset» (gli id dei preset sono uuid). */
const ALL_PRESETS = '*';

/** Quello che appartiene a un preset solo, o a tutti. */
export function PresetMenu({
  presets,
  preset,
  onPreset,
}: {
  presets: readonly Preset[];
  preset: string | null;
  onPreset: (id: string | null) => void;
}) {
  const items = [
    { value: ALL_PRESETS, label: 'Tutti' },
    ...sortedPresets(presets).map((p) => ({ value: p.id, label: p.name })),
  ];
  return (
    <Select
      items={items}
      value={preset ?? ALL_PRESETS}
      onValueChange={(v) => onPreset(v && v !== ALL_PRESETS ? v : null)}
    >
      <SelectTrigger aria-label="Preset" size="sm">
        <span aria-hidden className="text-muted-foreground">
          Preset:
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((p) => (
          <SelectItem key={p.value} value={p.value}>
            {p.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
