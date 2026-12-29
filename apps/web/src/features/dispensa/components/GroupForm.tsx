// La pagina della voce («Nuova voce» / «Modifica voce»): quello che serve in casa
// («Detergente piatti»), con la sezione, il modo e, a pezzi, le soglie che dicono quando
// ce n'è poco o tanto. Le varianti (marche e confezioni) stanno nella tabella.
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { useId, useState } from 'react';

import { CATEGORY_ICON } from '../../../components/category/categoryIcons.ts';
import { categoryStyle } from '../../../components/category/categoryStyle.ts';

import { COUNT_UNITS, type CountUnit, type DispensaGroup } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import {
  changed,
  type FormDone,
  FormHeader,
  FormSection,
  LeaveGuard,
  NumberField,
  numberText,
  readNumber,
  SaveBar,
} from './formParts.tsx';

const NONE = '__none__';

const TRACKING = [
  ['pieces', 'A pezzi'],
  ['level', 'A occhio'],
] as const;

const THRESHOLD_ERROR = 'Scrivi un numero più grande di zero, es. 2';
const ORDER_ERROR = 'Scrivi un numero non più piccolo di «Poco sotto»';

/** In modifica un campo vuoto si svuota (null); una voce nuova lo omette. */
const groupBody = (fields: Record<string, unknown>, editing: boolean) =>
  editing ? fields : Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));

/** Una soglia scritta male (si vede solo a pezzi) lascia quella salvata. */
const kept = (n: number | null, stored: number | null | undefined) =>
  Number.isNaN(n) ? (stored ?? null) : n;

/** Le due soglie come scritte: i numeri, e cosa c'è di sbagliato (anche «tanto» sotto «poco»). */
function readThresholds(lowText: string, fullText: string) {
  const lowBelow = readNumber(lowText, (n) => n > 0);
  const fullFrom = readNumber(fullText, (n) => n > 0);
  const outOfOrder = lowBelow !== null && fullFrom !== null && fullFrom < lowBelow;
  return {
    lowBelow,
    fullFrom,
    outOfOrder,
    lowWrong: Number.isNaN(lowBelow),
    fullWrong: Number.isNaN(fullFrom) || outOfOrder,
  };
}

export function GroupForm({
  group,
  onDone,
}: {
  /** Assente: una voce nuova. */
  group?: DispensaGroup | undefined;
  onDone: (outcome: FormDone) => void;
}) {
  const titleId = useId();
  const pageTitle = group?.name ?? 'Nuovo prodotto';
  const nameId = useId();
  const sectionLabelId = useId();
  const trackingId = useId();
  const unitLabelId = useId();
  const { sections, saveGroup } = useDispensa();

  const [name, setName] = useState(group?.name ?? '');
  const [sectionId, setSectionId] = useState(group?.sectionId ?? NONE);
  const [tracking, setTracking] = useState<'pieces' | 'level'>(group?.tracking ?? 'pieces');
  const [countUnit, setCountUnit] = useState<string>(group?.countUnit ?? NONE);
  const [lowText, setLowText] = useState(numberText(group?.lowBelow ?? null));
  const [fullText, setFullText] = useState(numberText(group?.fullFrom ?? null));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const fields = { name, sectionId, tracking, countUnit, lowText, fullText };
  const [start] = useState(fields);

  const { lowBelow, fullFrom, lowWrong, fullWrong, outOfOrder } = readThresholds(lowText, fullText);
  // A occhio le soglie non contano: restano quelle salvate, e non fermano Salva.
  const pieces = tracking === 'pieces';
  const valid = !!name.trim() && (!pieces || (!lowWrong && !fullWrong));

  const unit = countUnit === NONE ? null : (countUnit as CountUnit);
  const unitWord = unit ? COUNT_UNITS[unit] : 'pezzi';
  // Nell'ordine scelto, come la pagina.
  const sortedSections = [...sections].sort((a, b) => a.position - b.position);
  const sectionItems: Record<string, string> = {
    [NONE]: 'Nessuna',
    ...Object.fromEntries(sections.map((s) => [s.id, s.name])),
  };
  const unitItems: Record<string, string> = { [NONE]: 'Pezzi (confezioni)', ...COUNT_UNITS };

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setFailed(false);
    const body = groupBody(
      {
        sectionId: sectionId === NONE ? null : sectionId,
        countUnit: unit,
        lowBelow: kept(lowBelow, group?.lowBelow),
        fullFrom: kept(fullFrom, group?.fullFrom),
      },
      !!group,
    );
    const saved = await saveGroup(group?.id, { ...body, name: name.trim(), tracking });
    setBusy(false);
    if (!saved) {
      setFailed(true);
      return;
    }
    onDone({ saved, label: name.trim() });
  };

  return (
    <section aria-labelledby={titleId} className="grid gap-8">
      <FormHeader titleId={titleId} title={pageTitle} crumb={pageTitle}>
        Quello che ti serve in casa, come «Detergente piatti»: le marche e le confezioni che compri
        stanno sotto, e si sommano.
      </FormHeader>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <FormSection title="Il prodotto">
          <div className="grid gap-2">
            <Label htmlFor={nameId}>Nome</Label>
            <Input
              id={nameId}
              maxLength={120}
              placeholder="es. Detergente piatti"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label id={sectionLabelId}>Categoria</Label>
            <Select
              items={sectionItems}
              value={sectionId}
              onValueChange={(v) => setSectionId(v ?? NONE)}
            >
              <SelectTrigger className="w-full" aria-labelledby={sectionLabelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Nessuna</SelectItem>
                {sortedSections.map((s) => {
                  const { Icon } = CATEGORY_ICON[s.icon];
                  return (
                    <SelectItem key={s.id} value={s.id}>
                      <span
                        aria-hidden
                        className="inline-grid size-5 shrink-0 place-items-center rounded-full"
                        style={categoryStyle(s.color)}
                      >
                        <Icon className="size-3" />
                      </span>
                      {s.name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </FormSection>

        <FormSection title="Quanto ne hai">
          <div className="grid gap-2">
            <p id={trackingId} className="text-sm leading-none font-medium">
              Come la conti
            </p>
            <ButtonGroup aria-labelledby={trackingId}>
              {TRACKING.map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={tracking === value ? 'default' : 'outline'}
                  aria-pressed={tracking === value}
                  onClick={() => setTracking(value)}
                >
                  {label}
                </Button>
              ))}
            </ButtonGroup>
            <p className="text-muted-foreground text-xs">
              {tracking === 'pieces'
                ? 'Conti le confezioni di ogni marca: −1 e +1 nella riga, e il prodotto le somma.'
                : 'Basta dire se è terminato, poco, medio o tanto: lo scegli nella riga del prodotto.'}
            </p>
          </div>

          {/* Nascoste, non tolte: tornando a pezzi i campi ricordano cosa dicevano. */}
          <div hidden={!pieces} className="grid gap-4">
            <div className="grid gap-2">
              <Label id={unitLabelId}>Conta in</Label>
              <Select
                items={unitItems}
                value={countUnit}
                onValueChange={(v) => setCountUnit(v ?? NONE)}
              >
                <SelectTrigger className="w-full" aria-labelledby={unitLabelId}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(unitItems).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                Le marche si sommano in questa unità: 3 confezioni da 500 ml fanno 1,5 litri.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                label={`Poco sotto (${unitWord})`}
                placeholder="es. 2"
                value={lowText}
                onChange={setLowText}
                invalid={lowWrong}
                error={THRESHOLD_ERROR}
                hint="Sotto, è da comprare. Vuoto: con 1 pezzo o meno."
              />
              <NumberField
                label={`Tanto da (${unitWord})`}
                placeholder="es. 5"
                value={fullText}
                onChange={setFullText}
                invalid={fullWrong}
                forceError={outOfOrder}
                error={outOfOrder ? ORDER_ERROR : THRESHOLD_ERROR}
                hint="Da qui è tanto, sotto è medio. Vuoto: né medio né tanto."
              />
            </div>
          </div>
        </FormSection>
      </div>

      <SaveBar
        failed={failed ? 'Prodotto non salvato: controlla che l’app sia avviata e riprova.' : null}
        busy={busy}
        valid={valid}
        onCancel={() => onDone({ saved: null, label: null })}
        onSave={submit}
      />
      <LeaveGuard dirty={changed(fields, start)} what="questo prodotto" />
    </section>
  );
}
