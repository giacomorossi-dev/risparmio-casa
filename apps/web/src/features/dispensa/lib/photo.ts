// La foto di un prodotto nel browser: la bozza della finestra, cosa mandare al server e il
// rimpicciolimento prima del caricamento (lato lungo ≤ 800 px, WebP), senza librerie.
import { apiBaseUrl } from '../../../lib/api.ts';

export const MAX_SIDE = 800;

/** Le misure dentro `max` sul lato lungo, con le stesse proporzioni; mai ingrandite. */
export const fitWithin = (
  width: number,
  height: number,
  max = MAX_SIDE,
): { width: number; height: number } => {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** La foto nella finestra: quella salvata, una nuova scelta (non ancora mandata) o nessuna. */
export type PhotoDraft =
  | { kind: 'saved'; src: string }
  | { kind: 'new'; blob: Blob; src: string }
  | { kind: 'none' };

export const initialDraft = (src: string | null): PhotoDraft =>
  src ? { kind: 'saved', src } : { kind: 'none' };

/** Cosa fare col server: `Blob` da mandare, `null` da togliere, `undefined` niente. */
export const photoChange = (draft: PhotoDraft, hadPhoto: boolean): Blob | null | undefined => {
  if (draft.kind === 'new') return draft.blob;
  if (draft.kind === 'none' && hadPhoto) return null;
  return undefined;
};

/** L'indirizzo completo della foto: l'API sta su un'altra porta. */
export const productPhotoSrc = (imageUrl: string | null): string | null =>
  imageUrl ? `${apiBaseUrl}${imageUrl}` : null;

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));

/**
 * Rimpicciolisce la foto (girata nel verso giusto) per il caricamento. `null` se il file
 * non si legge o non si riesce a disegnare (un HEIC dove il browser non lo apre, una foto
 * enorme senza memoria): mai un errore, così la finestra non resta bloccata.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      const { width, height } = fitWithin(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, width, height);
      const webp = await toBlob(canvas, 'image/webp');
      if (webp?.type === 'image/webp') return webp;
      // Safari non sa scrivere WebP e restituisce PNG, che per una foto passa il mega: JPEG.
      return await toBlob(canvas, 'image/jpeg');
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}
