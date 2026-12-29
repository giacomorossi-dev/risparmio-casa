import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// I contrasti dello stile «Morbido» (docs/superpowers/specs/2026-12-27-stile-morbido-design.md),
// letti dai CSS veri di @rc/ui: un colore cambiato che non regge più si vede qui.

const STYLES = join(import.meta.dirname, '../../../packages/ui/src/styles');
const globals = readFileSync(join(STYLES, 'globals.css'), 'utf8');
const themes = readFileSync(join(STYLES, 'themes.css'), 'utf8');

type Tokens = Record<string, string>;

/** Le dichiarazioni `--nome: valore;` del blocco con quel selettore esatto. */
function block(css: string, selector: string): Tokens {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match?.[1]) return {};
  const out: Tokens = {};
  for (const [, name, value] of match[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (name && value) out[name] = value.trim();
  }
  return out;
}

/** I token in uso in un tema: :root ← .dark ← .theme-x ← .dark .theme-x, con le var() risolte. */
function tokens(theme: string, dark: boolean): Tokens {
  const layers = [
    block(globals, ':root'),
    dark ? block(globals, '.dark') : {},
    block(themes, `.theme-${theme}`),
    dark ? block(themes, `.dark .theme-${theme}`) : {},
  ];
  const all: Tokens = Object.assign({}, ...layers);
  const resolve = (value: string, depth = 0): string => {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    if (!ref?.[1] || depth > 5) return value;
    return resolve(all[ref[1]] ?? value, depth + 1);
  };
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, resolve(v)]));
}

function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`Non è un colore esadecimale: ${hex}`);
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
}

function luminance(c: [number, number, number]): number {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const contrast = (fg: string | undefined, bg: string | undefined) =>
  ratio(rgb(fg ?? 'mancante'), rgb(bg ?? 'mancante'));

/** Il contorno del fuoco dei primitivi è disegnato al 50% (`ring-ring/50`): colore a metà sullo sfondo. */
const halfOver = (fg: string | undefined, bg: string | undefined) => {
  const [f, b] = [rgb(fg ?? 'mancante'), rgb(bg ?? 'mancante')];
  return ratio(f.map((v, i) => (v + (b[i] ?? 0)) / 2) as [number, number, number], b);
};

/** Il pulsante pieno al passaggio del mouse (`hover:bg-app/80`): il colore all'80% sullo sfondo. */
const at80Over = (fg: string | undefined, bg: string | undefined): string => {
  const [f, b] = [rgb(fg ?? 'mancante'), rgb(bg ?? 'mancante')];
  const mixed = f.map((v, i) => Math.round((v * 0.8 + (b[i] ?? 0) * 0.2) * 255));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

const THEMES = ['site', 'dispensa', 'utilita', 'volantini', 'depuratore'];

describe('contrasti dello stile Morbido', () => {
  for (const theme of THEMES) {
    for (const dark of [false, true]) {
      it(`${theme}, ${dark ? 'scuro' : 'chiaro'}`, () => {
        const t = tokens(theme, dark);
        expect(contrast(t['--foreground'], t['--background'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--muted-foreground'], t['--background'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--muted-foreground'], t['--muted'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--primary-foreground'], t['--primary'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--app-soft-foreground'], t['--app-soft'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--accent-foreground'], t['--accent'])).toBeGreaterThanOrEqual(4.5);
        // Il pulsante pieno: testo blu notte sul colore dell'app, anche al passaggio del mouse.
        expect(contrast(t['--app-foreground'], t['--app'])).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(t['--app-foreground'], at80Over(t['--app'], t['--background'])),
        ).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--need'], t['--card'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--need'], t['--app-soft'])).toBeGreaterThanOrEqual(4.5);
        expect(halfOver(t['--ring'], t['--background'])).toBeGreaterThanOrEqual(3);
        expect(halfOver(t['--ring'], t['--app-soft'])).toBeGreaterThanOrEqual(3);
        for (const level of ['--level-0', '--level-1', '--level-2', '--level-3']) {
          expect(contrast(t['--app-foreground'], t[level])).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  it('ogni app ha il suo tema, chiaro e scuro', () => {
    for (const theme of THEMES.filter((t) => t !== 'site')) {
      expect(themes).toMatch(new RegExp(`(^|\\n)\\.theme-${theme}\\s*\\{`));
      expect(themes).toMatch(new RegExp(`\\.dark \\.theme-${theme}\\s*\\{`));
    }
  });

  it('il pulsante pieno è del colore dell’app', () => {
    const button = readFileSync(join(STYLES, '../components/ui/button.tsx'), 'utf8');
    expect(button).toContain("default: 'bg-app text-app-foreground hover:bg-app/80'");
  });

  it('i temi delle app cambiano solo il colore dell’app, non primary, ring o radius', () => {
    const declared = [...themes.matchAll(/\.theme-[\w-]+\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    expect(declared.length).toBeGreaterThanOrEqual(8);
    for (const body of declared) {
      expect(body).not.toMatch(/--(primary|primary-foreground|ring|radius)\s*:/);
    }
  });
});
