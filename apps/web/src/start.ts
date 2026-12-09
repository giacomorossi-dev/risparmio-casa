import { createStart } from '@tanstack/react-start';

// Istanza Start senza middleware globali. Serve comunque: il route tree generato
// registra da qui la config di Start, da cui dipendono i tipi delle route server
// (robots.txt, sitemap.xml).
export const startInstance = createStart(() => ({}));
