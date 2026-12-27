import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Le ombre di tema del progetto (globals.css): senza, tailwind-merge prenderebbe shadow-soft e
// shadow-glow per colori d'ombra e non li sostituirebbe con shadow-none o altre ombre.
const twMerge = extendTailwindMerge({ extend: { theme: { shadow: ['soft', 'glow'] } } });

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
