// Le parti comuni alle pagine della Dispensa (la variante, la voce): la testata col ritorno,
// i riquadri, i campi numerici scritti come li scrive una persona, la barra con «Annulla» e
// «Salva» e la conferma prima di uscire con modifiche non salvate.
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
import { Card, CardContent, CardHeader } from '@rc/ui/components/card';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import { Link, useBlocker } from '@tanstack/react-router';
import { type ReactNode, type Ref, useId, useRef, useState } from 'react';

import { AppCrumbs } from '../../../components/AppCrumbs.tsx';
import { parseNumber } from '../../../lib/calc/parse.ts';

/** Com'è finita una pagina: l'id salvato (`null` con «Annulla») e il nome per l'avviso. */
export interface FormDone {
  saved: string | null;
  label: string | null;
}

/** Lo stesso tetto dell'API. */
const MAX_NUMBER = 1_000_000;

/** Vuoto = nessun valore; un numero illeggibile o fuori dai limiti = NaN (sbagliato). */
export function readNumber(text: string, inRange: (n: number) => boolean): number | null {
  if (!text.trim()) return null;
  const n = parseNumber(text);
  return Number.isFinite(n) && inRange(n) && n <= MAX_NUMBER ? n : Number.NaN;
}

export const numberText = (n: number | null) =>
  n === null ? '' : n.toLocaleString('it-IT', { maximumFractionDigits: 4, useGrouping: false });

/** Un campo numerico col suo errore sotto, che compare uscendo dal campo. */
export function NumberField({
  label,
  value,
  onChange,
  invalid,
  error,
  placeholder,
  hint,
  forceError = false,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  error: string;
  placeholder: string;
  /** Una riga sotto il campo, quando non c'è l'errore. */
  hint?: string | undefined;
  /** L'errore si vede anche senza essere usciti dal campo (dipende da un altro campo). */
  forceError?: boolean | undefined;
  /** Il campo, per portarci il fuoco. */
  inputRef?: Ref<HTMLInputElement> | undefined;
}) {
  const id = useId();
  const noteId = useId();
  // Mentre si scrive «0,» non è ancora un numero: l'errore aspetta che si esca dal campo.
  const [touched, setTouched] = useState(false);
  const show = (touched || forceError) && invalid;
  const note = show ? error : hint;
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={inputRef}
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        aria-invalid={show || undefined}
        aria-describedby={note ? noteId : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      {note && (
        <p
          id={noteId}
          className={show ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
        >
          {note}
        </p>
      )}
    </div>
  );
}

/**
 * Le breadcrumb (Dispensa › il prodotto › questa pagina), il titolo e una riga che la spiega.
 * Il prodotto c'è nelle pagine di una marca e porta alla sua pagina.
 */
export function FormHeader({
  titleId,
  title,
  crumb,
  group,
  children,
}: {
  titleId: string;
  title: string;
  /** il nome di questa pagina nelle breadcrumb */
  crumb: string;
  group?: { id: string; name: string } | undefined;
  children: ReactNode;
}) {
  const trail = group
    ? [
        {
          label: group.name,
          link: <Link to="/dispensa/prodotto/$id" params={{ id: group.id }} />,
        },
      ]
    : [];
  return (
    <div className="grid gap-4">
      <AppCrumbs app="dispensa" trail={trail} current={crumb} />
      <div className="grid gap-2">
        <h1 id={titleId} className="text-3xl leading-tight font-bold tracking-tight">
          {title}
        </h1>
        <p className="text-muted-foreground max-w-prose">{children}</p>
      </div>
    </div>
  );
}

/** Un riquadro della pagina: titolo (h2) e i suoi campi. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}

/** In fondo, ferma mentre si scorre: «Annulla», «Salva» e, se non si è salvato, perché. */
export function SaveBar({
  failed,
  busy,
  valid,
  onCancel,
  onSave,
}: {
  /** Il messaggio di un salvataggio non riuscito, o null. */
  failed: string | null;
  busy: boolean;
  valid: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="bg-background sticky bottom-0 z-10 grid gap-2 border-t py-4">
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          {failed}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Annulla
        </Button>
        <Button
          onClick={onSave}
          disabled={busy || !valid}
          focusableWhenDisabled
          className="aria-disabled:opacity-50"
        >
          Salva
        </Button>
      </div>
    </div>
  );
}

/** Qualcosa da salvare: un campo diverso da come la pagina l'ha aperto. */
export const changed = (fields: Record<string, unknown>, start: Record<string, unknown>) =>
  Object.keys(fields).some((key) => fields[key] !== start[key]);

/**
 * Con modifiche non salvate, uscire da un'altra parte chiede «Uscire senza salvare?»;
 * ricaricando o chiudendo avvisa il browser. `what`: «questo prodotto», «questa voce».
 */
export function LeaveGuard({ dirty, what }: { dirty: boolean; what: string }) {
  const latest = useRef(dirty);
  latest.current = dirty;
  const blocker = useBlocker({
    shouldBlockFn: () => latest.current,
    enableBeforeUnload: () => latest.current,
    withResolver: true,
  });
  return (
    <AlertDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Uscire senza salvare?</AlertDialogTitle>
          <AlertDialogDescription>Le modifiche a {what} si perdono.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Resta</AlertDialogCancel>
          <Button onClick={() => blocker.proceed?.()}>Esci senza salvare</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
