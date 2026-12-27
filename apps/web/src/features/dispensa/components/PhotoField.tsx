import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ImagePlus } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { type FileRejection, useDropzone } from 'react-dropzone';

import { type PhotoDraft, shrinkPhoto } from '../lib/photo.ts';

/** Il fuoco è nel campo o si è perso (il pulsante premuto è sparito): lo si può spostare. */
const focusIsFree = (field: HTMLElement | null) => {
  const active = document.activeElement;
  return (
    !active ||
    active === document.body ||
    active.getAttribute('role') === 'dialog' ||
    (field?.contains(active) ?? false)
  );
};

/**
 * Il campo «Foto» della finestra del prodotto: si trascina una foto nell'area o la si
 * sceglie col pulsante (sul telefono anche scattandola). La foto si rimpicciolisce subito;
 * `onReading` riceve la lettura in corso, così Salva può aspettarla. Vale solo l'ultima
 * scelta: una lettura lenta che finisce dopo un'altra scelta, o dopo «Togli foto», si scarta.
 */
export function PhotoField({
  draft,
  onChange,
  onReading,
}: {
  draft: PhotoDraft;
  onChange: (draft: PhotoDraft) => void;
  onReading: (job: Promise<void>) => void;
}) {
  const labelId = useId();
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  // Il numero dell'ultima scelta: le letture con un numero vecchio non contano.
  const latest = useRef(0);
  // Dove va il fuoco quando la foto cambia (il pulsante premuto sparisce).
  const focusNext = useRef<'choose' | 'change' | null>(null);

  // Le anteprime nuove sono URL blob: si liberano quando cambiano e quando il campo si smonta.
  const blobSrc = draft.kind === 'new' ? draft.src : null;
  useEffect(
    () => () => {
      if (blobSrc) URL.revokeObjectURL(blobSrc);
    },
    [blobSrc],
  );
  // Una lettura che finisce a finestra chiusa non cambia niente.
  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );
  // Subito, nello stesso passaggio che toglie il pulsante premuto: la finestra (Base UI),
  // trovando il fuoco perso, lo rimetterebbe su di sé, a volte dopo un useEffect.
  // biome-ignore lint/correctness/useExhaustiveDependencies: si sposta il fuoco a ogni foto nuova o tolta
  useLayoutEffect(() => {
    const target = focusNext.current === 'change' ? changeRef.current : chooseRef.current;
    if (focusNext.current) target?.focus();
    focusNext.current = null;
  }, [draft]);

  const onDrop = (accepted: File[], rejected: FileRejection[]) => {
    const file = accepted[0];
    if (!file) {
      if (rejected.length > 0) setError("Questo file non è un'immagine.");
      return;
    }
    const mine = ++latest.current;
    setError(null);
    const job = shrinkPhoto(file).then((blob) => {
      if (mine !== latest.current) return;
      if (!blob) {
        setError('Non riesco a leggere questa immagine.');
        return;
      }
      if (focusIsFree(fieldRef.current)) focusNext.current = 'change';
      onChange({ kind: 'new', blob, src: URL.createObjectURL(blob) });
    });
    onReading(job);
  };

  const remove = () => {
    latest.current += 1;
    setError(null);
    focusNext.current = 'choose';
    onChange({ kind: 'none' });
  };

  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    multiple: false,
    noClick: true,
    noKeyboard: true,
    onDrop,
  });

  return (
    <div ref={fieldRef} className="grid gap-2">
      <span id={labelId} className="text-sm leading-none font-medium">
        Foto
      </span>
      <div
        {...getRootProps({ role: 'group', 'aria-labelledby': labelId })}
        className={cn(
          'flex items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition-colors',
          isDragActive && 'border-primary bg-accent',
        )}
      >
        <input {...getInputProps()} />
        {draft.kind === 'none' ? (
          <div className="flex w-full flex-col items-center gap-2 text-center">
            <p className="text-muted-foreground text-sm">Trascina qui una foto</p>
            <Button ref={chooseRef} type="button" variant="outline" onClick={open}>
              <ImagePlus /> Scegli una foto
            </Button>
          </div>
        ) : (
          <>
            <img
              src={draft.src}
              alt="Anteprima della foto"
              className="size-24 shrink-0 rounded-xl object-cover"
            />
            <div className="flex flex-col items-start gap-2">
              <Button ref={changeRef} type="button" variant="outline" size="sm" onClick={open}>
                Cambia foto
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={remove}>
                Togli foto
              </Button>
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
