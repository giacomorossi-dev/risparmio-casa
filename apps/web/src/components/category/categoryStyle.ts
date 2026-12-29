// Il pastello di una categoria (Volantini e Dispensa): sfondo e segno, dalle variabili
// `--cat-<colore>-bg/-fg` di `styles.css`, chiare e scure.
import type { CategoryColor } from '@rc/dc/model';
import type { CSSProperties } from 'react';

export const categoryStyle = (color: CategoryColor): CSSProperties => ({
  backgroundColor: `var(--cat-${color}-bg)`,
  color: `var(--cat-${color}-fg)`,
});
