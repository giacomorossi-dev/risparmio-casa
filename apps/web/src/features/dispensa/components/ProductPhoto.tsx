import { Package } from 'lucide-react';
import { useState } from 'react';

/**
 * Il quadrato della foto sulla scheda. Senza foto, o se non si carica, il segnaposto: le
 * parti dell'interfaccia non spariscono secondo i dati. La foto sta accanto al nome, quindi
 * per i lettori di schermo è decorativa.
 */
export function ProductPhoto({
  src,
  small = false,
}: {
  src: string | null;
  /** Nelle righe della tabella: 48 px invece di 64. */
  small?: boolean;
}) {
  // La foto che non si è caricata: cambiando indirizzo si riprova.
  const [failed, setFailed] = useState<string | null>(null);
  const shown = src && failed !== src ? src : null;
  return (
    <div
      data-testid="product-photo"
      className={`bg-app-soft text-app-soft-foreground flex shrink-0 items-center justify-center overflow-hidden rounded-xl ${small ? 'size-12' : 'size-16'}`}
    >
      {shown ? (
        <img
          src={shown}
          alt=""
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailed(shown)}
        />
      ) : (
        <Package className={small ? 'size-6' : 'size-7'} aria-hidden />
      )}
    </div>
  );
}
