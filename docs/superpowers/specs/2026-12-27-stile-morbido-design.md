# Stile «Morbido» per tutto il sito (chiaro e scuro)

Data: 2026-12-27. Prova di stile: tela «Risparmio Casa: prove di stile»
(https://claude.ai/artifact/KZprB1t5TwJAn5xxKfyXKG), stile **Morbido**, modo Chiaro e Scuro.

## Perché

Il proprietario trova il sito «troppo fatto da un'AI, troppo piatto»: bianco, bordi grigi
sottili, Inter ovunque, schede tutte uguali, e un banner (blob sfumati, pillola sopra il
titolo, testo centrato, numeri in fila) che è lo schema più riconoscibile dei siti generati.
Fra sette stili provati sulla tela ha scelto **Morbido**: «mi piace questo leggero effetto
glow», e vuole anche lo scuro. Morbido nasce dall'unione di tre stili che gli piacevano, ognuno
con un difetto che va evitato:

- da **Sera**: il blu notte, le icone delle app che «si accendono» con un alone, il carattere
  morbido (Rubik). Difetto da evitare: «troppo dark mode» → la sera resta solo nel modo scuro;
- da **Allegro**: le schede tinte del colore dell'app, angoli molto tondi. Difetto: «mi ricorda
  Figma» → niente forme a goccia storte, niente carattere dei titoli di Allegro;
- da **Quaderno**: il tocco a mano. Difetto: «troppo task manager» → niente righe del
  quaderno, niente post-it storti; la scrittura a mano solo come accento.

## Obiettivi

1. Tutto il sito prende l'aspetto di Morbido, in chiaro e in scuro (il pulsante del tema c'è
   già, `rc:theme`): sfondo lilla chiarissimo / blu notte, testo blu notte / lavanda, schede
   bianche / blu scuro con ombra morbida, angoli grandi, pulsanti a pillola blu notte (chiaro)
   o lavanda (scuro), carattere Rubik.
2. Ogni app resta riconoscibile dal suo colore (verde acqua, ambra, viola, corallo), ma il
   colore non sta più sui pulsanti: sta nella **tinta** (banner, schede dell'app, voce scelta)
   e nell'**icona che si accende** (cerchio pieno del colore vivo con un alone).
3. Il banner in cima alle app diventa quello di Morbido: tinta dell'app, testo allineato a
   sinistra, a destra un grande cerchio luminoso con l'icona dell'app, un pezzetto di nastro
   adesivo in alto. Spariscono blob, velo scuro, pillola sopra il titolo e numeri in fila.
4. La home diventa quella della tela: banner lilla con i quattro cerchi luminosi delle app,
   «Le app» scritto a mano, quattro schede tinte con l'icona luminosa e «Apri».
5. L'intestazione ha il logo nuovo: quattro pallini nei colori delle app prima di «Risparmio
   Casa».
6. La scrittura a mano (Caveat) come accento: «Le app» nella home, «Da controllare» in
   Dispensa e la scritta «ti serve!» (Dispensa, Offerte). Nessun titolo nuovo: la pagina
   Utilità, che da oggi non ha più titoli di gruppo, resta senza (decisione mia).

## Non obiettivi

- Nessun cambio di funzioni, testi delle funzioni, disposizione delle pagine o flussi: cambia
  l'aspetto. Fanno eccezione le parti decorative del banner (vedi Obiettivo 3) e la scritta
  «ti serve» → «ti serve!».
- Niente rifacimento pagina per pagina: le pagine interne (Offerte, Lista, Acquisti, Preset,
  Categorie, Impostazioni, Quale conviene, Utilità) cambiano perché cambiano i colori, i
  caratteri, le misure e i componenti comuni, non perché si riscrivono.
- Niente illustrazioni o mascotte nuove (restano le icone).

## Anti-obiettivi (sarebbe un fallimento anche se funziona)

- Sfumature decorative (gradient wash), blob, forme a goccia ruotate, pillole sopra i titoli,
  file di numeri nel banner: è proprio l'aspetto «da AI» da togliere.
- Righe del quaderno, post-it ruotati, nastro adesivo ovunque: il nastro sta solo sul banner.
- Scrittura a mano su testo da leggere o sui comandi: solo titoli di sezione e «ti serve!».
- Contrasto sotto AA: testo ≥ 4,5:1, testo grande e contorni del fuoco ≥ 3:1, in chiaro e in
  scuro. I colori vivi delle app (ambra soprattutto) non reggono il testo bianco né un
  contorno del fuoco su bianco: si usano come riempimento con testo blu notte sopra, e per il
  fuoco serve una tonalità più scura in chiaro.
- Un modo scuro trascurato: ogni pagina va vista anche in scuro.

## Vincoli

- shadcn/ui Base UI con i wrapper in `packages/ui/src/components/*.tsx`: i primitivi in
  `components/ui/` restano come il registro; i default di progetto (per esempio i pulsanti a
  pillola o l'ombra delle schede) vanno nei wrapper, che sono il posto previsto per questo.
- I temi sono classi `.theme-*` in `packages/ui/src/styles/themes.css` che ridichiarano solo
  token; la fonte unica delle app è `apps/web/src/apps.ts`.
- Spaziature a multipli di 4 px; le parti dell'interfaccia non compaiono e spariscono coi dati.
- Volantini ha una sua identità da volantino da tenere: Barlow Condensed per titolo e prezzi
  (`.vl-display`), il ventaglio di copertine, lo scontrino, il giallo cartellino.
- `bun run check` verde (gli e2e controllano anche alcune opacità di pulsanti spenti:
  `aria-disabled:opacity-50` resta).

## Approcci considerati

- **A. Token e pochi componenti comuni (scelto).** Quasi tutto passa dai token
  (`globals.css`: `:root` e `.dark`; `themes.css`: un blocco per app) e da una manciata di
  componenti condivisi (Hero, Header, home, `MascotSlot`, i wrapper di Button e Card, il
  badge «ti serve!»). Le pagine interne cambiano da sole. Rischio: qualche pagina con colori
  scritti a mano o con `bg-primary` usato come «colore dell'app» va ritoccata; si trova
  guardando le pagine in chiaro e in scuro.
- **B. Pagina per pagina.** Più controllo su ogni schermata, ma molto più lavoro, e le pagine
  finirebbero per divergere. Scartato.
- **C. Un livello di componenti «di stile» sopra shadcn.** Duplica i wrapper che già esistono
  per questo scopo. Scartato.

## Come (deciso)

### Colori (dalla tela)

Chiaro (`:root`):

| token | valore |
|---|---|
| background | `#FAF9FD` |
| foreground, card-foreground, popover-foreground | `#1B1E3D` (blu notte) |
| card, popover | `#FFFFFF` |
| muted, secondary | `#F1EFF8` |
| muted-foreground | `#55597A` |
| border, input | `#E4E2F0` |
| primary / primary-foreground | `#1B1E3D` / `#FFFFFF` (uguale in tutte le app) |

Scuro (`.dark`), dalla «sera»:

| token | valore |
|---|---|
| background | `#121428` |
| foreground | `#F2F0FF` |
| card, popover | `#1C1F3B` |
| muted, secondary | `#23274A` |
| muted-foreground | `#B3B1CF` |
| border | `#2E3156`; input `#3A3E70` |
| primary / primary-foreground | `#F2F0FF` / `#121428` |

Per app tre token nuovi, più `accent`:

| app | `--app` (vivo, chiaro e scuro) | `--app-soft` chiaro / scuro | `--app-soft-foreground` chiaro / scuro |
|---|---|---|---|
| sito (home) | `#A78BFA` | `#E8E4FF` / `#2A2450` | `#1B1E3D` / `#E6E0FF` |
| Quale conviene | `#2DD4BF` | `#D9F4EE` / `#0F3B3A` | `#1B1E3D` / `#D5FBF4` |
| Dispensa | `#FBBF24` | `#FFE9CC` / `#3F2C0E` | `#1B1E3D` / `#FFE9C2` |
| Utilità | `#A78BFA` | `#E8E4FF` / `#2A2257` | `#1B1E3D` / `#E6E0FF` |
| Volantini | `#FB7185` | `#FFE1E5` / `#40182A` | `#1B1E3D` / `#FFE0E6` |

**Contorno del fuoco** (decisione mia): `--ring` blu notte `#1B1E3D` in chiaro e lavanda
`#F2F0FF` in scuro, uguale in tutte le app. I primitivi del registro lo disegnano al 50%
(`ring-ring/50`, e `outline-ring/50` in `globals.css`) e non si toccano: al 50% il blu notte
fa da 3,0:1 a 3,2:1 su sfondo e tinte, la lavanda da 3,9:1 a 4,8:1. Un colore dell'app al 50%
starebbe sotto 3:1 (il viola `#7C3AED` ~2,3:1). Il colore dell'app resta nelle tinte e nelle
icone.

Contrasti misurati (WCAG): testo ≥ 13:1 sulle tinte e ≥ 15:1 sullo sfondo; grigio del testo
secondario 6,0–7,7:1; blu notte sui colori vivi da 5,9:1 (viola) a 9,7:1 (ambra); contorni del
fuoco come sopra; «ti serve!» ≥ 5:1 su bianco e sulle tinte. Il bordo
dei campi in scuro (`#3A3E70` su `#1C1F3B`) è debole (1,6:1), come quello di oggi: va bene
finché il campo ha anche lo sfondo o l'etichetta che lo distinguono.

`--accent` = `--app-soft`, `--accent-foreground` = `--app-soft-foreground` (voci scelte,
hover dei menu). Sull'`--app` vivo il testo e le icone sono blu notte (`#1B1E3D` in chiaro,
`#121428` in scuro), mai bianchi.

**L'alone («glow»)**: un'ombra del colore vivo, `0 10px 24px -8px var(--app)` in chiaro e
`0 0 32px -4px var(--app)` in scuro, come utility (per esempio `shadow-glow`). Va sui cerchi e
sui quadratini delle icone delle app, non su testo, pulsanti o schede.

**Ombra delle schede**: `0 1px 0 rgb(27 30 61 / 4%), 0 18px 36px -26px rgb(27 30 61 / 30%)` in
chiaro; in scuro `0 20px 40px -24px rgb(0 0 0 / 70%)`.

**Angoli**: `--radius` più grande, così che le schede (`rounded-xl`) vengano attorno ai 24 px;
pulsanti a pillola.

### Misure (scelta del proprietario: «un passo più grandi»)

Fra «come oggi», «un passo più grandi» e «come la tela» il proprietario ha scelto la via di
mezzo, in tutto il sito:

- pulsanti: default 36 px di altezza (oggi 32), `sm` 32, `lg` 40, quelli a icona 36; testo dei
  pulsanti semibold; a pillola;
- testo: `text-sm` passa da 14 a 15 px (token `--text-sm` nel `@theme`, con la sua interlinea);
  `text-base` resta 16, `text-xs` resta 12. Le spaziature non cambiano (restano in rem, a
  multipli di 4 px: niente `font-size` diverso sull'`html`);
- home e banner delle app alle misure della tela (titolo grande, pulsanti da 44–48 px).

Le pagine fitte (tabelle di Volantini, finestra Utilità, barre ferme in basso) si allungano un
po': vanno guardate, e gli e2e che dipendono dalla disposizione ricontrollati.

### Caratteri

- Rubik (variabile) per testo e titoli al posto di Inter: `@fontsource-variable/rubik`; si
  toglie `@fontsource-variable/inter`.
- Caveat (700) per l'accento a mano, come utility `font-hand`: `@fontsource/caveat` (o la
  variabile).
- Volantini tiene Barlow Condensed per `.vl-display`.

### Componenti comuni

- **Hero** (`apps/web/src/components/Hero.tsx`): sfondo `--app-soft`, testo
  `--app-soft-foreground`, angoli ~32 px, testo a sinistra (titolo grande Rubik 700,
  sottotitolo, azioni come `children`), a destra un cerchio di ~160 px pieno di `--app` con
  l'icona dell'app e l'alone (nascosto sotto `md`, dove non c'è spazio), un pezzetto di nastro
  adesivo in alto al centro (decorativo, `aria-hidden`). Prende l'icona dell'app (da
  `apps.ts`). Niente più `eyebrow`, blob e velo: i tre usi (Quale conviene, Dispensa, Utilità)
  si aggiornano.
- **Quale conviene**, banner: tolta la fila di numeri che contano da soli («24 categorie · 4
  contesti di calcolo · 100% gratis · senza login») e la pillola «Confronta. Calcola.
  Risparmia.»; resta «Scopri come funziona».
- **Home** (`routes/index.tsx`): banner lilla (tema del sito) col titolo e «Scopri le app» a
  sinistra e a destra i quattro cerchi luminosi delle app (2 × 2, decorativi); «Le app» scritto
  a mano; quattro schede, ognuna nel tema della sua app, con sfondo `--app-soft`, l'icona in un
  quadratino `--app` con l'alone, titolo, descrizione e «Apri» (pulsante blu notte a pillola,
  resta un link vero col nome dell'app per i lettori di schermo).
- **MascotSlot**: diventa il quadratino luminoso (`--app`, icona blu notte, alone).
- **Header**: logo coi quattro pallini nei colori delle app prima del nome; il menu «App» perde
  la sfumatura al passaggio del mouse e usa la tinta dell'app (`--app-soft`).
- **Footer**: solo token.
- **Button** (wrapper): pillola come default di progetto, anche per `buttonVariants` usato sui
  link.
- **Card** (wrapper): ombra morbida come default di progetto.
- **«ti serve!»**: un piccolo componente comune al posto dei due `<Badge variant="destructive">ti
  serve</Badge>` (Dispensa `ProductCard`, Offerte `OffersTable`): «ti serve!» scritto a mano,
  rosso (`#B8283F` in chiaro, `#FF8FA3` in scuro), senza riquadro.
- **Titoli di sezione a mano**: `font-hand` su «Le app» (home) e «Da controllare» (Dispensa).
- **Livelli della Dispensa** (`LevelButtons`, decisione mia): restano un `ButtonGroup`; il
  livello scelto prende il colore del suo significato, come sulla tela (Finito `#FB7185`, Poco
  `#FDBA74`, Medio `#FDE68A`, Tanto `#6EE7B7`, testo blu notte in chiaro e in scuro), gli altri
  restano col contorno. Le azioni della Dispensa stanno già nel banner: la pagina non cambia
  disposizione (le sezioni «Ti serve» e «Tutto in casa» della tela non si aggiungono).
- **Meta `theme-color`** in `__root.tsx`: il blu notte (o lo sfondo chiaro) al posto del verde.

### Volantini

Prende i token come le altre app (Rubik nel testo, blu notte, angoli, ombre, scuro). Tiene il
titolo e i prezzi in Barlow Condensed, il ventaglio, lo scontrino e il giallo cartellino. Dove
oggi usa `primary` come «rosso dell'app» (sottolineatura della scheda attiva, voce scelta
dell'elenco) quel colore diventa blu notte o la tinta corallo: si decide guardando la pagina,
con la regola di sopra (colore dell'app come tinta, non come riempimento con testo bianco).

## Lasciato a chi costruisce

- I valori esatti di `--radius` e delle classi per arrivare a schede ~24 px e banner ~32 px.
- Dove serve, i ritocchi delle pagine che usano `bg-primary`/`text-primary` come «colore
  dell'app» (Volantini 16 usi, Quale conviene 25, Utilità 9, Dispensa 4): si guardano in chiaro
  e in scuro e si portano sulla tinta o sul blu notte.
- Una prova automatica dei contrasti delle coppie di token principali (testo su sfondo, testo
  su tinta, blu notte su colore vivo, contorno del fuoco su sfondo), se si riesce a leggerli in
  modo semplice (per esempio tenendo i valori in esadecimale).
- La finestra Utilità (`ToolsWindow`): stessi token; le icone dell'elenco possono diventare i
  quadratini luminosi.
- La pagina `/design`, che mostra i temi affiancati, va tenuta funzionante.

## Come si verifica

- `bun run check` verde.
- Schermate di home, Dispensa, Volantini (Offerte, Lista), Quale conviene, Utilità (pagina,
  un'utilità, la finestra) e Impostazioni, in chiaro e in scuro, sul computer e sul telefono:
  niente testo illeggibile, niente colori vecchi (verde del tema del sito, blob), il colore di
  ogni app riconoscibile.
- Il fuoco da tastiera visibile su ogni sfondo (contorno `--ring`).
