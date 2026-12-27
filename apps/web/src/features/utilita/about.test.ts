import { describe, expect, it } from 'vitest';
import { ABOUT } from './about.ts';
import { TOOLS } from './catalog.tsx';

describe('spiegazioni delle utilità', () => {
  it('ogni utilità ha qualche riga di spiegazione, con un esempio', () => {
    for (const tool of TOOLS) {
      const about = ABOUT[tool.slug];
      expect(about, tool.slug).toBeDefined();
      expect(about?.length, tool.slug).toBeGreaterThanOrEqual(2);
      for (const paragraph of about ?? []) expect(paragraph, tool.slug).toMatch(/[.!?»)]$/);
      expect(about?.join(' '), tool.slug).toContain('Esempio');
    }
  });
  it('niente spiegazioni di utilità che non ci sono', () => {
    const slugs = new Set(TOOLS.map((t) => t.slug));
    expect(Object.keys(ABOUT).filter((slug) => !slugs.has(slug))).toEqual([]);
  });
});
