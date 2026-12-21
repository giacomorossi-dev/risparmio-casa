import type { Flyer, Retailer } from './types.ts';

/**
 * Un'insegna del catalogo nella forma che la ricerca su dc vuole: nome, slug,
 * immagine e categoria. La usano il sito e la ricerca automatica dell'API.
 */
export const toSelection = ({ name, slug, imageUrl, category }: Retailer): Flyer => ({
  name,
  slug,
  imageUrl,
  category,
});
