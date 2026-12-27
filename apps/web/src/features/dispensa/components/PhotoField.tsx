import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ImagePlus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { type FileRejection, useDropzone } from 'react-dropzone';

import { type PhotoDraft, shrinkPhoto } from '../lib/photo.ts';

/**
 * Il campo «Foto» della finestra del prodotto: si trascina una foto nell'area o la si
 * sceglie col pulsante (sul telefono anche scattandola). La foto si rimpicciolisce subito;
 * `onReading` riceve la lettura in corso, così Salva può aspettarla.
 */
export function PhotoField({
  draft,
  onChange,
  onReading,
}: {
  draft: PhotoDraft;
  onChange: (draft: PhotoDraft) => void;
  onReading: (job: Promise<PhotoDraft | null>) => void;
}) {
  const labelId = useId();
  const [error, setError] = useState<string | null>(null);

  // Le anteprime nuove sono URL blob: si liberano quando cambiano e quando il campo si smonta.
  const blobSrc = draft.kind === 'new' ? draft.src : null;
  useEffect(
    () => () => {
      if (blobSrc) URL.revokeObjectURL(blobSrc);
    },
    [blobSrc],
  );

  const onDrop = (accepted: File[], rejected: FileRejection[]) => {
    const file = accepted[0];
    if (!file) {
      if (rejected.length > 0) setError("Questo file non è un'immagine.");
      return;
    }
    setError(null);
    const job = shrinkPhoto(file).then((blob): PhotoDraft | null => {
      if (!blob) {
        setError('Non riesco a leggere questa immagine.');
        return null;
      }
      const next: PhotoDraft = { kind: 'new', blob, src: URL.createObjectURL(blob) };
      onChange(next);
      return next;
    });
    onReading(job);
  };

  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    multiple: false,
    noClick: true,
    noKeyboard: true,
    onDrop,
  });

  return (
    <div className="grid gap-2">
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
            <Button type="button" variant="outline" onClick={open}>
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
              <Button type="button" variant="outline" size="sm" onClick={open}>
                Cambia foto
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError(null);
                  onChange({ kind: 'none' });
                }}
              >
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
