import { redirect } from '@tanstack/react-router';

// Quale conviene era un'app a sé; ora è l'utilità «Quale conviene?». I vecchi indirizzi
// (anche quelli delle categorie) portano lì.
export function toQualeConviene(): never {
  throw redirect({ to: '/utilita/$slug', params: { slug: 'confronta-prezzi' }, replace: true });
}
