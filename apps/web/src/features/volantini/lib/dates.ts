/** "24/12" di "2026-12-24"; null senza data. */
export const dayMonth = (iso: string | null | undefined): string | null =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null;
