# Stile «Morbido» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tutto il sito prende lo stile «Morbido» della tela, in chiaro e in scuro, senza cambiare funzioni né disposizione delle pagine.

**Architecture:** Quasi tutto passa dai token: `globals.css` (`:root`/`.dark`, caratteri, misure, utility `shadow-glow`/`shadow-soft`/`font-hand`) e `themes.css` (per app solo `--app`, `--app-soft`, `--app-soft-foreground`, `--accent(+fg)`; `--primary` e `--ring` uguali ovunque). Poi pochi componenti comuni (Button, Card, Hero, Header, home, MascotSlot, «ti serve!») e un giro di ritocchi pagina per pagina guardando le schermate.

**Tech Stack:** Tailwind v4 (`@theme inline`, `@utility`), shadcn/ui Base UI (`@rc/ui`), React 19, TanStack Router, Fontsource, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-stile-morbido-design.md`

## Global Constraints

- Colori esatti dalle tabelle dello spec (chiaro `:root`, scuro `.dark`, per app); testo e icone sul colore vivo sempre blu notte (`#1B1E3D` chiaro, `#121428` scuro), mai bianchi.
- `--primary` `#1B1E3D`/`#FFFFFF` in chiaro e `#F2F0FF`/`#121428` in scuro, uguale in tutte le app; `--ring` `#1B1E3D` chiaro, `#F2F0FF` scuro, uguale in tutte le app.
- Alone: `0 10px 24px -8px var(--app)` in chiaro, `0 0 32px -4px var(--app)` in scuro; solo su cerchi e quadratini delle icone delle app.
- Ombra schede: `0 1px 0 rgb(27 30 61 / 4%), 0 18px 36px -26px rgb(27 30 61 / 30%)` chiaro; `0 20px 40px -24px rgb(0 0 0 / 70%)` scuro.
- Misure: pulsanti default 36 px, `sm` 32, `lg` 40, icona 36; testo dei pulsanti semibold, a pillola; `text-sm` 15 px (interlinea 20 px), `text-base` 16, `text-xs` 12; niente `font-size` sull'`html`.
- Caratteri: Rubik (variabile) per tutto, Caveat 700 come `font-hand` solo su «Le app», «Da controllare», «ti serve!». Volantini tiene Barlow Condensed in `.vl-display`.
- «ti serve!» rosso `#B8283F` chiaro, `#FF8FA3` scuro, senza riquadro.
- Livelli Dispensa scelti: Finito `#FB7185`, Poco `#FDBA74`, Medio `#FDE68A`, Tanto `#6EE7B7`, testo blu notte.
- Niente blob, sfumature decorative, pillole sopra i titoli, file di numeri nei banner; nastro adesivo solo sui banner.
- Spaziature a multipli di 4 px fuori da `components/ui/**`; le parti dell'interfaccia non compaiono/spariscono coi dati; `aria-disabled:opacity-50` resta sui pulsanti spenti che tengono il fuoco.
- Le app importano sempre dai wrapper `@rc/ui/components/*`.

## Review Focus

1. Testo bianco rimasto su `bg-primary` (che in scuro diventa lavanda): illeggibile in scuro. Atteso: nessun `text-white` su `bg-primary` nell'app; si cerca con grep nel Task 5 e si guarda in scuro nel Task 6.
2. Pulsanti dentro i primitivi che compongono Button (`alert-dialog`, `dialog`, `input-group`) e campi accanto ai pulsanti: altezze diverse (32 contro 36). Atteso: stessa altezza; le altezze si cambiano nei primitivi stessi (Task 2), così valgono anche lì.
3. Pagine fitte che si allungano (tabelle Volantini, barra in fondo alle Categorie, finestra Utilità sul telefono): niente sovrapposizioni né scorrimento orizzontale a 390 px. Atteso: schermate del Task 6 e gli e2e verdi.
4. Fuoco da tastiera su tinte e su pulsanti blu notte: deve vedersi (≥ 3:1). Atteso: test dei contrasti del Task 1 sull'alone al 50%, e una schermata col fuoco nel Task 6.
5. Il tema scuro che resta del colore di prima (regole `.dark .theme-*` vecchie con `--primary` dell'app). Atteso: `themes.css` non ridichiara più `--primary`, `--ring`, `--radius`; il test del Task 1 legge i blocchi e lo verifica.

---

### Task 1: Token, caratteri e test dei contrasti

**Files:**
- Modify: `packages/ui/src/styles/globals.css`, `packages/ui/src/styles/themes.css`
- Modify: `apps/web/package.json` (dipendenze caratteri), `apps/web/src/routes/__root.tsx` (import caratteri, `theme-color`)
- Test: `apps/web/src/theme-contrast.test.ts`

**Interfaces:**
- Produces (utility Tailwind usate dai task dopo): `bg-app`, `text-app`, `bg-app-soft`, `text-app-soft-foreground`, `text-app-foreground` (blu notte sul colore vivo), `shadow-glow`, `shadow-soft`, `font-hand`, `text-need` (rosso di «ti serve!»), `bg-level-0`…`bg-level-3`.
- Produces (token CSS): `--app`, `--app-soft`, `--app-soft-foreground`, `--app-foreground`, `--need`, `--level-0..3`, `--glow-y`, `--glow-blur`, `--glow-spread`, `--card-shadow`.

- [ ] **Step 1: Scrivere il test dei contrasti**

`theme-contrast.test.ts` legge i due CSS con `node:fs` (percorso da `import.meta.dirname` a `../../../packages/ui/src/styles/`), estrae per blocco (`:root`, `.dark`, `.theme-<app>`, `.dark .theme-<app>`) le dichiarazioni `--nome: #rrggbb;`, e calcola il contrasto WCAG (l'alone al 50% = media sRGB fra colore e sfondo). Il tema di un'app in scuro = `:root` ← `.dark` ← `.theme-x` ← `.dark .theme-x`. Casi (per ognuno dei temi `site`, `quale-conviene`, `dispensa`, `utilita`, `volantini`, in chiaro e in scuro):

```ts
expect(contrast(t['--foreground'], t['--background'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--muted-foreground'], t['--background'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--muted-foreground'], t['--muted'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--primary-foreground'], t['--primary'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--app-soft-foreground'], t['--app-soft'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--app-foreground'], t['--app'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--need'], t['--card'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(t['--need'], t['--app-soft'])).toBeGreaterThanOrEqual(4.5);
expect(contrast(halfOver(t['--ring'], t['--background']), t['--background'])).toBeGreaterThanOrEqual(3);
expect(contrast(halfOver(t['--ring'], t['--app-soft']), t['--app-soft'])).toBeGreaterThanOrEqual(3);
```

e un test a parte: nessun blocco `.theme-*` di `themes.css` dichiara `--primary`, `--primary-foreground`, `--ring` o `--radius`.

- [ ] **Step 2: Lanciarlo e vederlo fallire**

Run: `cd apps/web && bunx vitest run src/theme-contrast.test.ts`
Expected: FAIL (oggi i token sono `oklch(...)`, non esadecimali, e `--app*` non esistono).

- [ ] **Step 3: Token in `globals.css` e `themes.css`**

- `:root`/`.dark` coi valori esadecimali dello spec (background, foreground, card, popover, muted, secondary e loro foreground, border, input, primary, ring), più `--app-foreground` (`#1B1E3D` / `#121428`), `--need` (`#B8283F` / `#FF8FA3`), `--level-0..3` (uguali in chiaro e scuro), `--glow-y/-blur/-spread` (`10px 24px -8px` / `0px 32px -4px`), `--card-shadow` (valori del Global Constraints). `--destructive`, chart e sidebar restano.
- Il sito (`:root` e `.dark`) porta anche i token d'app del tema `site` dello spec (lilla), così vale `.theme-site` senza regole.
- `--radius: 1.0625rem` (schede `rounded-xl` ≈ 24 px, `rounded-2xl` ≈ 31 px).
- `@theme inline`: `--font-sans: "Rubik Variable", "Rubik", system-ui, sans-serif`; `--font-hand: "Caveat", cursive`; colori `--color-app`, `--color-app-soft`, `--color-app-soft-foreground`, `--color-app-foreground`, `--color-need`, `--color-level-0..3`; `--text-sm: 0.9375rem`, `--text-sm--line-height: calc(1.25 / 0.9375)`.
- `@utility shadow-glow { box-shadow: 0 var(--glow-y) var(--glow-blur) var(--glow-spread) var(--app); }` e `@utility shadow-soft { box-shadow: var(--card-shadow); }` (l'alone usa `var(--app)` nell'utility, non in una variabile di `:root`, così prende il colore del tema più vicino).
- `themes.css`: ogni `.theme-<app>` e `.dark .theme-<app>` dichiara solo `--app`, `--app-soft`, `--app-soft-foreground`, `--accent: var(--app-soft)`, `--accent-foreground: var(--app-soft-foreground)` coi valori della tabella dello spec; commento di testa aggiornato (il colore dell'app sta in tinta e icone, `primary` è uguale ovunque).

- [ ] **Step 4: Caratteri**

`cd apps/web && bun add @fontsource-variable/rubik @fontsource/caveat && bun remove @fontsource-variable/inter`; in `__root.tsx` `import '@fontsource-variable/rubik'` e `import '@fontsource/caveat/700.css'` al posto di Inter; meta `theme-color` → `#FAF9FD`.

- [ ] **Step 5: Test verde e typecheck**

Run: `cd apps/web && bunx vitest run src/theme-contrast.test.ts && bunx tsc --noEmit`
Expected: PASS; typecheck senza errori.

- [ ] **Step 6: Commit**

```bash
git add packages/ui/src/styles apps/web/package.json bun.lock apps/web/src/routes/__root.tsx apps/web/src/theme-contrast.test.ts docs/superpowers
git commit -m "feat(stile): token, caratteri e contrasti dello stile Morbido"
```

### Task 2: Misure dei controlli, pulsanti a pillola, ombra delle schede

**Files:**
- Modify: `packages/ui/src/components/ui/button.tsx` (size, peso, forma), `packages/ui/src/components/ui/input.tsx`, `ui/input-group.tsx`, `ui/select.tsx` (altezze), `packages/ui/src/components/card.tsx` (wrapper)
- Modify: `CLAUDE.md` (sezione UI: la deroga sulle altezze dei primitivi)

**Interfaces:**
- Consumes: `shadow-soft` (Task 1).
- Produces: `Card` del wrapper con `shadow-soft` di partenza (stessa API).

- [ ] **Step 1: Altezze nei primitivi (deroga, motivata)**

Il wrapper non basta: `alert-dialog`, `dialog` e `input-group` usano il Button del primitivo. In `ui/button.tsx`: base `rounded-full font-semibold` (al posto di `rounded-lg font-medium`); `default` e `lg` e `icon*` un passo su (`h-8`→`h-9`, `h-9`→`h-10`, `h-7`→`h-8`, `h-6`→`h-7`, `size-8`→`size-9`, `size-9`→`size-10`, `size-7`→`size-8`, `size-6`→`size-7`). Stessa regola sulle altezze di `input`, `input-group` e del trigger di `select` (default e `sm`). Lasciare gli `in-data-[slot=button-group]:rounded-lg` come sono e guardare `button-group` (Task 6).

- [ ] **Step 2: Card con l'ombra morbida nel wrapper**

`card.tsx` del wrapper: `Card` diventa una funzione che passa `className={cn('shadow-soft', className)}` al primitivo; il resto resta re-export. Tipo delle props esportato come oggi (`React.ComponentProps<typeof CardPrimitive>`).

- [ ] **Step 3: CLAUDE.md**

Nella sezione UI una riga: i primitivi `button`, `input`, `input-group`, `select` hanno le altezze del progetto (un passo più alte del registro) e il pulsante è a pillola semibold, da rimettere se si rigenerano; il wrapper `card` aggiunge `shadow-soft`.

- [ ] **Step 4: Verifica**

Run: `cd /home/giacomo/Workspace/risparmio-casa && bunx biome check --write packages/ui/src/components/card.tsx && cd apps/web && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test --reporter=line > /tmp/claude-1000/s/368742847743/scratchpad/e2e.log 2>&1; tail -5 /tmp/claude-1000/s/368742847743/scratchpad/e2e.log`
Expected: tutti gli e2e passano (le altezze nuove non devono rompere i percorsi; un test che dipende dalla disposizione si guarda e si corregge la pagina, non il test).

- [ ] **Step 5: Commit**

```bash
git add packages/ui CLAUDE.md
git commit -m "feat(stile): controlli un passo più grandi, pulsanti a pillola, schede con l'ombra morbida"
```

### Task 3: Banner delle app (Hero) e Quale conviene

**Files:**
- Modify: `apps/web/src/components/Hero.tsx`, `apps/web/src/features/quale-conviene/components/HeroBanner.tsx`, `apps/web/src/routes/dispensa/index.tsx`, `apps/web/src/routes/utilita/index.tsx`
- Test: `apps/web/e2e/quale-conviene.spec.ts`

**Interfaces:**
- Consumes: `bg-app-soft`, `text-app-soft-foreground`, `bg-app`, `text-app-foreground`, `shadow-glow` (Task 1).
- Produces: `Hero({ title, subtitle?, icon, children?, ariaLabel? }: { title: ReactNode; subtitle?: ReactNode; icon: LucideIcon; children?: ReactNode; ariaLabel?: string })` — niente più `eyebrow`.

- [ ] **Step 1: Test che il banner di Quale conviene non abbia più numeri né pillola**

In `quale-conviene.spec.ts`, nel test della home di Quale conviene (o uno nuovo):

```ts
await expect(page.getByText('Confronta. Calcola. Risparmia.')).toHaveCount(0);
await expect(page.getByText('contesti di calcolo')).toHaveCount(0);
await expect(page.getByRole('button', { name: 'Scopri come funziona' })).toBeVisible();
```

- [ ] **Step 2: Vederlo fallire**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/quale-conviene.spec.ts --reporter=line`
Expected: FAIL su `toHaveCount(0)`.

- [ ] **Step 3: Hero nuovo**

`<section>` `bg-app-soft text-app-soft-foreground rounded-[2rem]` con testo a sinistra (h1 Rubik 700 `text-4xl sm:text-5xl`, sottotitolo `text-base sm:text-lg` max ~30em, `children` in una riga di azioni `flex flex-wrap gap-2`), a destra (da `md`, `hidden md:flex`) un cerchio di 160 px `bg-app text-app-foreground shadow-glow` con `icon` a 64 px, e il nastro (un `span` `aria-hidden` di 144×32 px in alto al centro, ruotato −2°, `bg-white/60` con bordo `border-black/5`, in scuro `bg-white/15 border-white/10`). Tolti blob, velo, `eyebrow`, testo centrato e bianco.

- [ ] **Step 4: I tre usi**

- `HeroBanner.tsx`: tolti `eyebrow`, `STATS`, `Stat`, `useCountUp`, `easeOutCubic`; `icon={Scale}` (da `appBySlug('quale-conviene').mascot`); «Scopri come funziona» diventa `<Button variant="outline">` con l'icona, stesso `onClick`.
- `dispensa/index.tsx` e `utilita/index.tsx`: tolto `eyebrow`, `icon={appBySlug(…).mascot}`; le azioni della Dispensa restano `children`. In Utilità controllare il margine negativo della riga sotto il banner (`-mt-8`) col banner nuovo.

- [ ] **Step 5: Verde e typecheck**

Run: `cd apps/web && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/quale-conviene.spec.ts e2e/dispensa-scorte.spec.ts e2e/utilita.spec.ts --reporter=line`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src apps/web/e2e/quale-conviene.spec.ts
git commit -m "feat(stile): il banner delle app nuovo, senza blob né numeri"
```

### Task 4: Home, intestazione, MascotSlot

**Files:**
- Modify: `apps/web/src/routes/index.tsx`, `apps/web/src/components/Header.tsx`, `apps/web/src/components/MascotSlot.tsx`, `packages/i18n/src/locales/it/common.json` (e le altre lingue presenti nella stessa cartella `locales/*`)
- Test: `apps/web/e2e/home.spec.ts`

**Interfaces:**
- Consumes: utility del Task 1; `APPS` di `apps.ts`.
- Produces: chiave i18n `home.appsTitle` = «Le app».

- [ ] **Step 1: Test della home**

In `home.spec.ts`, nel test esistente:

```ts
await expect(page.getByRole('heading', { level: 2, name: 'Le app' })).toBeVisible();
```

- [ ] **Step 2: Vederlo fallire**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/home.spec.ts --reporter=line`
Expected: FAIL (nessun titolo «Le app»).

- [ ] **Step 3: Home come sulla tela**

- Banner `theme-site`, `bg-app-soft text-app-soft-foreground rounded-[2rem]`, testo a sinistra (h1 `home.heroTitle` alle misure della tela, `text-4xl md:text-6xl`, sottotitolo, «Scopri le app» `buttonVariants({ size: 'lg' })` con `h-12 px-6`, resta `<a href="#subapps">`), a destra da `md` i quattro cerchi delle app 2×2 (`span` `aria-hidden`, ognuno in `theme-<app>` con `bg-app text-app-foreground shadow-glow`, icona `app.mascot`), nastro come nel Hero.
- `<section id="subapps" aria-labelledby>` con `<h2 className="font-hand text-5xl">` `t('home.appsTitle')`, poi la griglia `sm:grid-cols-2`: ogni scheda in `theme-<app>`, `bg-app-soft text-app-soft-foreground rounded-[1.75rem] p-6` (niente `Card`), `MascotSlot`, titolo, descrizione, link «Apri» invariato nell'accessibilità (`aria-label` col nome) ma `buttonVariants()` (blu notte a pillola) con `ArrowRight`.

- [ ] **Step 4: MascotSlot e intestazione**

- `MascotSlot`: `bg-app text-app-foreground shadow-glow size-14 rounded-2xl`, icona `size-7`; stessa API (`role="img"`, `aria-label`).
- `Header`: prima del nome un gruppo `aria-hidden` di 4 pallini 2×2 (10 px, `gap-1`, ognuno `theme-<app> bg-app rounded-full`) da `APPS`; il link resta il nome. Nel menu «App»: via la sfumatura e il `text-white`; `hover:bg-app-soft hover:text-app-soft-foreground`, icona in un quadratino `bg-app text-app-foreground` di 32 px.

- [ ] **Step 5: Verde**

Run: `cd /home/giacomo/Workspace/risparmio-casa && bunx biome check --write apps/web/src packages/i18n && cd apps/web && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/home.spec.ts --reporter=line`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src apps/web/e2e/home.spec.ts packages/i18n
git commit -m "feat(stile): home, logo e menu delle app nello stile Morbido"
```

### Task 5: «ti serve!», livelli della Dispensa, scrittura a mano, Quale conviene senza bianco su primary

**Files:**
- Create: `apps/web/src/components/TiServe.tsx`
- Modify: `apps/web/src/features/dispensa/components/ProductCard.tsx`, `apps/web/src/features/volantini/offerte/OffersTable.tsx`, `apps/web/src/features/dispensa/components/LevelButtons.tsx`, `apps/web/src/features/dispensa/components/ToCheck.tsx`
- Modify: `apps/web/src/features/quale-conviene/components/{SectionIcon,CategoryCard,OnboardingDialog,CustomCategoryWizard}.tsx`, `apps/web/src/routes/quale-conviene/index.tsx`
- Test: `apps/web/e2e/dispensa-scorte.spec.ts`

**Interfaces:**
- Consumes: `font-hand`, `text-need`, `bg-level-0..3`, `text-app-foreground`, `bg-app`, `shadow-glow`, `bg-app-soft`, `text-app-soft-foreground`.
- Produces: `TiServe(): JSX.Element` — `<span className="font-hand text-need text-2xl leading-none font-bold">ti serve!</span>`.

- [ ] **Step 1: Test**

In `dispensa-scorte.spec.ts`, nel test «a pezzi: −1 e +1 subito…», dove oggi aspetta `ti serve` visibile:

```ts
await expect(latte.getByText('ti serve!', { exact: true })).toBeVisible();
```

- [ ] **Step 2: Vederlo fallire**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/dispensa-scorte.spec.ts --reporter=line`
Expected: FAIL (il testo è «ti serve»).

- [ ] **Step 3: `TiServe` al posto dei due Badge**

`ProductCard.tsx` e `OffersTable.tsx` (`NEEDED`) usano `<TiServe />`.

- [ ] **Step 4: Livelli e titolo a mano**

- `LevelButtons`: resta il `ButtonGroup`; il livello scelto `variant="outline"` con le classi letterali di un array `LEVEL_ON = ['bg-level-0 …', 'bg-level-1 …', 'bg-level-2 …', 'bg-level-3 …']` (ognuna con `text-app-foreground border-transparent hover:` la stessa tinta all'80%), gli altri `outline` come oggi.
- `ToCheck`: l'`h2` «Da controllare» `font-hand text-4xl font-bold` (resta `tabIndex={-1}` e il ref).

- [ ] **Step 5: Quale conviene senza bianco su primary**

- `SectionIcon`: `bg-app text-app-foreground shadow-glow` (via l'ombra teal fissa).
- `OnboardingDialog`: i due quadratini/cerchi `bg-primary … text-white` → `bg-app text-app-foreground` (il primo con `shadow-glow`).
- `CustomCategoryWizard`: `bg-primary text-white` → `bg-primary text-primary-foreground`.
- `CategoryCard`: il velo al passaggio diventa `bg-app-soft`, i testi `group-hover:text-app-soft-foreground` (via `text-white`), l'ombra `group-hover:shadow-glow`; la pillola «include» resta leggibile sul velo.
- `routes/quale-conviene/index.tsx`: via il blob sfumato nel riquadro «Non trovi quello che cerchi?».

Poi `grep -rn "text-white" apps/web/src --include='*.tsx'`: nessun risultato su sfondi `bg-primary`.

- [ ] **Step 6: Verde**

Run: `cd /home/giacomo/Workspace/risparmio-casa && bunx biome check --write apps/web/src && cd apps/web && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/dispensa-scorte.spec.ts e2e/volantini.spec.ts e2e/quale-conviene.spec.ts --reporter=line > /tmp/claude-1000/s/368742847743/scratchpad/e2e.log 2>&1; tail -5 /tmp/claude-1000/s/368742847743/scratchpad/e2e.log`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src apps/web/e2e/dispensa-scorte.spec.ts
git commit -m "feat(stile): «ti serve!» a mano, livelli colorati, Quale conviene senza bianco su primary"
```

### Task 6: Giro delle schermate, chiaro e scuro, e ritocchi

**Files:**
- Modify: quello che le schermate mostrano storto; in partenza `apps/web/src/features/volantini/**` (usi di `primary` come «rosso dell'app»: scheda attiva, voce scelta di `GroupPanes`), `apps/web/src/features/utilita/components/ToolCard.tsx` e `features/utilita/panel/ToolsWindow.tsx` (icone → quadratino `bg-app text-app-foreground shadow-glow`), `apps/web/src/components/Footer.tsx`, `apps/web/src/routes/design.tsx`, `packages/ui/src/components/ui/button-group.tsx` solo se gli angoli del gruppo a pillola escono storti.
- Modify: `CLAUDE.md` (Theming per sotto-app, Hero, caratteri)

**Interfaces:**
- Consumes: tutto quanto sopra.

- [ ] **Step 1: Schermate**

Con il server di sviluppo già avviato (`localhost:4100`, solo lettura: niente clic che salvano), Playwright MCP a 1440×900 e 390×844, in chiaro e in scuro (`localStorage['rc:theme']`): `/`, `/dispensa`, `/volantini` (Offerte, Volantini, Lista, Acquisti), `/volantini/preset`, `/volantini/categorie`, `/quale-conviene`, una categoria di Quale conviene, `/utilita`, un'utilità, la finestra Utilità aperta, `/impostazioni`, `/design`; più una schermata col fuoco da tastiera su un pulsante blu notte e su una tinta. Salvarle nello scratchpad e guardarle.

- [ ] **Step 2: Ritocchi**

Per ogni difetto visto: colori vecchi (verde del sito, rosso pieno di Volantini dove era «colore dell'app» → tinta `bg-app-soft`/`text-app-soft-foreground` o blu notte), testo illeggibile, sovrapposizioni, scorrimento orizzontale a 390 px, angoli del `ButtonGroup`. Volantini tiene `.vl-display`, ventaglio, scontrino, giallo cartellino.

- [ ] **Step 3: CLAUDE.md**

«Theming per sotto-app»: i temi dichiarano `--app`, `--app-soft`, `--app-soft-foreground`, `--accent(+fg)`; `primary` e `ring` uguali ovunque (blu notte / lavanda); utility `shadow-glow`, `shadow-soft`, `font-hand`; `Hero` con `icon` e senza `eyebrow`; caratteri Rubik e Caveat (Volantini tiene Barlow Condensed); «ti serve!» è `TiServe`.

- [ ] **Step 4: Controllo completo**

Run: `cd /home/giacomo/Workspace/risparmio-casa && bun run check > /tmp/claude-1000/s/368742847743/scratchpad/check.log 2>&1; tail -15 /tmp/claude-1000/s/368742847743/scratchpad/check.log`
Expected: tutti i task verdi.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web packages CLAUDE.md
git commit -m "feat(stile): ritocchi pagina per pagina in chiaro e in scuro"
```
