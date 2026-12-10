# Infrastruttura e servizi cloud: stato al 9 dicembre 2026, poi rimossi

Il 9 dicembre 2026 il progetto riparte **solo in locale**: via l'infrastruttura AWS
(SST), il deploy da GitHub, Neon, Sentry, il login con Clerk, Google Analytics e
il banner dei cookie. Più avanti si rifarà tutto, aggiornato. Questo documento
registra **com'era**, per non dover ricostruire niente a memoria.

## Come recuperare il codice

L'ultimo commit con tutto dentro è **`188d885`** ("fix(dispensa): rifiuta tag,
negozi e opzioni di altri utenti"). I commit successivi tolgono i pezzi.

```bash
git show 188d885:infra/api.ts                         # leggere un file
git checkout 188d885 -- sst.config.ts infra/          # riportare file nel working tree
git worktree add ../rc-infra 188d885                  # una copia completa a parte
```

Il piano originale della piattaforma, citato nel vecchio README
(`~/.claude/plans/dobbiamo-creare-un-app-melodic-stardust.md`), non esiste più
sul disco.

## Riassunto

| Pezzo | Cosa faceva | Stato reale |
|---|---|---|
| SST v4 ("Ion") su AWS | Router con dominio, web TanStack Start, API e webhook su Lambda, segreti, budget | **Mai andato online da CI**: vedi "Deploy" |
| GitHub Actions | CI + deploy staging, produzione, anteprime per PR | Deploy rimossi il 9 dicembre, la CI il 10 |
| Neon | Postgres serverless online, branch per le anteprime | Rimosso; in locale resta il Postgres di `compose.yml` |
| Sentry | Errori lato server | **Mai collegato nel codice**: c'erano solo la dipendenza e il segreto |
| Clerk | Login, registrazione, area personale, utenti nel DB via webhook | Rimosso; l'app ha **un utente locale unico** |
| Google Analytics 4 | Statistiche, solo dopo consenso | Rimosso, col banner cookie |
| vanilla-cookieconsent | Banner cookie conforme Garante 2021 | Rimosso |

## Deploy: cosa è successo davvero

- `deploy-staging.yml` (a ogni push su `main`): **19 esecuzioni, 19 fallite**.
- `pr-preview.yml` (a ogni PR): **13 esecuzioni, 13 fallite**.
- `deploy-prod.yml` (tag `v*`): **mai eseguito**.
- I log dei fallimenti non sono più scaricabili da GitHub (scaduti, HTTP 410):
  la causa non è registrata.
- Un probabile problema in `pr-preview.yml`: lo step "Create Neon branch" lancia
  `scripts/neon-branch.ts`, che esige `NEON_API_KEY` e `NEON_PROJECT_ID`, ma il
  workflow non li passa nell'ambiente.

### Fuori dal repo: cosa c'era e cosa è stato tolto

Il 9 dicembre 2026, dopo aver tolto il codice:

- **GitHub (repo `giacomorossi-dev/risparmio-casa`, pubblico).** Cancellati i 27
  deploy registrati (staging e `pr-1` … `pr-5`, 29 maggio – 1 giugno 2026), gli
  environment `staging` e `pr-1` … `pr-5` e le esecuzioni dei workflow di
  deploy; "Deploy production" disattivato. Segreti: né il repo né gli
  environment ne avevano (`AWS_DEPLOY_ROLE_ARN`, `TURBO_TOKEN`, `TURBO_TEAM` non
  sono mai stati impostati), quindi la CI non è mai arrivata ad AWS: è per
  questo che ogni deploy falliva.
- **AWS.** Nessuna traccia di SST lanciato contro AWS per questo progetto: nessun
  profilo AWS per risparmio-casa su questo computer, nessun `sst dev` o
  `sst deploy` nella cronologia della shell né nelle sessioni di Claude Code,
  nessuna app `risparmiocasa` tra i workspace locali di SST. Lo stage
  `giacomo` in `.sst/stage` era solo il nome scelto in locale. Ruolo IAM per
  l'OIDC, zona Route 53 per `risparmiocasa.app` e bootstrap SST non risultano
  mai creati. Se un giorno servisse rimuovere uno stage:
  ```bash
  git worktree add ../rc-infra 188d885 && cd ../rc-infra
  bun install && bunx sst remove --stage <stage>
  ```
  Con `removal: 'retain'` e `protect: true`, lo stage `production` non si
  cancella da solo.
- **Clerk.** L'istanza di sviluppo (chiavi `pk_test_…`/`sk_test_…`) resta sulla
  dashboard Clerk, da chiudere a mano se non serve più. Le chiavi erano solo nel
  `.env` locale (non in git).
- **Neon.** Il progetto, se è stato creato, resta sulla console Neon.

## SST: configurazione completa

App `risparmiocasa`, home `aws`, provider AWS in `eu-south-1`. Lo stage
`production` è `retain` + `protect`; gli altri si rimuovono del tutto.

`sst.config.ts`:

```ts
/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: 'risparmiocasa',
      removal: input?.stage === 'production' ? 'retain' : 'remove',
      protect: input?.stage === 'production',
      home: 'aws',
      providers: {
        aws: { region: 'eu-south-1' },
      },
    };
  },
  async run() {
    const { secrets } = await import('./infra/secrets.ts');
    const { router } = await import('./infra/router.ts');
    const { api, webhookClerk } = await import('./infra/api.ts');
    const { web } = await import('./infra/web.ts');
    const { guardrails } = await import('./infra/guardrails.ts');

    return {
      url: router.url,
      api: api.url,
      webhookClerk: webhookClerk.url,
      web: web.url,
      secrets: Object.keys(secrets),
      guardrailsBudget: guardrails.budgetName,
    };
  },
});
```

`infra/secrets.ts`, i segreti SST (`sst secret set <Nome> <valore> --stage …`):

```ts
export const secrets = {
  clerkSecretKey: new sst.Secret('ClerkSecretKey'),
  clerkPublishableKey: new sst.Secret('ClerkPublishableKey'),
  clerkWebhookSecret: new sst.Secret('ClerkWebhookSecret'),
  databaseUrl: new sst.Secret('DatabaseUrl'),
  sentryDsn: new sst.Secret('SentryDsn', ''),
};
```

`infra/router.ts`, un unico router CloudFront con i domini per stage:

```ts
const STAGE_DOMAINS: Record<string, string> = {
  production: 'risparmiocasa.app',
  staging: 'staging.risparmiocasa.app',
};

const domain = STAGE_DOMAINS[$app.stage] ?? `${$app.stage}.staging.risparmiocasa.app`;

export const router = new sst.aws.Router('Shell', {
  domain: {
    name: domain,
    dns: sst.aws.dns(),
  },
});
```

`infra/api.ts`, due Lambda dietro il router (`/api` e `/webhooks/clerk`):

```ts
import { router } from './router.ts';
import { secrets } from './secrets.ts';

const isProd = $app.stage === 'production';

const tracing = { function: { tracingConfig: { mode: 'Active' } } } as const;

export const api = new sst.aws.Function('Api', {
  handler: 'services/api/src/index.handler',
  runtime: 'nodejs22.x',
  architecture: 'arm64',
  memory: '512 MB',
  timeout: '15 seconds',
  transform: tracing,
  link: [
    secrets.clerkSecretKey,
    secrets.clerkPublishableKey,
    secrets.databaseUrl,
    secrets.sentryDsn,
  ],
  environment: {
    SST_STAGE: $app.stage,
    NODE_ENV: isProd ? 'production' : 'development',
  },
  url: {
    router: { instance: router, path: '/api' },
  },
});

export const webhookClerk = new sst.aws.Function('WebhookClerk', {
  handler: 'services/webhook-clerk/src/index.handler',
  runtime: 'nodejs22.x',
  architecture: 'arm64',
  memory: '256 MB',
  timeout: '10 seconds',
  transform: tracing,
  link: [secrets.clerkWebhookSecret, secrets.databaseUrl, secrets.sentryDsn],
  environment: {
    SST_STAGE: $app.stage,
    NODE_ENV: isProd ? 'production' : 'development',
  },
  url: {
    router: { instance: router, path: '/webhooks/clerk' },
  },
});
```

`infra/web.ts`, il sito SSR (TanStack Start) sulla radice del router:

```ts
import { api } from './api.ts';
import { router } from './router.ts';
import { secrets } from './secrets.ts';

export const web = new sst.aws.TanStackStart('Web', {
  path: 'apps/web',
  link: [secrets.clerkPublishableKey, secrets.sentryDsn, api],
  environment: {
    SST_STAGE: $app.stage,
  },
  router: {
    instance: router,
    path: '/',
  },
});
```

`infra/guardrails.ts`, un budget AWS mensile in USD per stage, filtrato sui tag
SST: 100 per `production`, 50 per `staging`, 25 per gli altri. Gli avvisi vanno
per email all'autore (l'indirizzo è nella storia git): al 50% e all'80% della
spesa reale e al 100% di quella prevista. Nome `risparmiocasa-<stage>-budget`.

```ts
new aws.budgets.Budget('Budget', {
  name: budgetName,
  budgetType: 'COST',
  limitAmount: String(limit),
  limitUnit: 'USD',
  timeUnit: 'MONTHLY',
  costFilters: [
    { name: 'TagKeyValue', values: [`sst:app$${$app.name}`, `sst:stage$${$app.stage}`] },
  ],
  notifications: [ /* 50% ACTUAL, 80% ACTUAL, 100% FORECASTED, GREATER_THAN */ ],
});
```

Contorno:

- `sst-env.d.ts`: solo `/// <reference path="./.sst/platform/config.d.ts" />`.
- `tsconfig.infra.json`: typecheck separato di `sst.config.ts`, `sst-env.d.ts` e
  `infra/**/*.ts` (estende `tsconfig.base.json`, `lib: ES2023`, opzioni strict
  allentate), lanciato da `bun run typecheck`. Richiedeva `bunx sst install` per
  generare `.sst/platform/config.d.ts` (in CI c'era uno step apposta, senza
  credenziali AWS).
- `package.json`: `sst ^4.14.3` (dev) e gli script `sst:dev`, `sst:deploy`,
  `sst:remove`.
- `.gitignore`: `.sst/`; `biome.json`: `!**/.sst` tra i file ignorati.
- `turbo.json`: `SST_STAGE` in `globalEnv`.
- Il README citava anche un modulo "Observability" in `infra/`, che non è mai
  esistito.

## API su Lambda

- `services/api/src/index.ts`: `export const handler = handle(createApp())` con
  `hono/aws-lambda`. In locale l'API gira con `services/api/src/dev.ts`
  (`@hono/node-server`), che resta.
- `/api/health` rispondeva `{ ok: true, stage: process.env.SST_STAGE ?? 'local' }`.
- `services/api/package.json`: `@sentry/aws-serverless ^10.54.0` (mai importato)
  e `@types/aws-lambda ^8.10.0`.
- `packages/config/src/pino.ts`: riconosceva la Lambda
  (`AWS_LAMBDA_FUNCTION_NAME`, niente `pino-pretty`) e metteva
  `stage: SST_STAGE ?? 'local'` in ogni riga di log.

## GitHub Actions

Tutti con `oven-sh/setup-bun@v2` (Bun 1.3.11) e `bun install --frozen-lockfile`.
Le credenziali AWS arrivavano via OIDC
(`aws-actions/configure-aws-credentials@v4`, `role-to-assume:
${{ secrets.AWS_DEPLOY_ROLE_ARN }}`, `aws-region: eu-south-1`, permesso
`id-token: write`).

- **`ci.yml` (tolta il 10 dicembre 2026).** Su PR e push verso `main`: lint,
  `bunx sst install` (per i tipi di SST, tolto il 9 dicembre), typecheck, test,
  build; job e2e Playwright (chromium) sul build SSR, con il report caricato se
  fallisce. Per rileggerla: `git log --diff-filter=D -- .github/workflows/ci.yml`
  dà il commit che la toglie, e `git show <commit>^:.github/workflows/ci.yml` il
  file.
- **`deploy-staging.yml`.** Su push a `main`, environment `staging`
  (`https://staging.risparmiocasa.app`), `bun sst deploy --stage staging` con
  `TURBO_TOKEN`/`TURBO_TEAM`. Concorrenza `deploy-staging`, senza annullare le
  esecuzioni in corso.
- **`deploy-prod.yml`.** Su tag `v*`, environment `production`
  (`https://risparmiocasa.app`, con approvazione manuale), `bun sst deploy
  --stage production`. Poi un job "Playwright smoke" con
  `BASE_URL=https://risparmiocasa.app`.
- **`pr-preview.yml`.** Su PR aperta o aggiornata: environment `pr-<n>`, branch
  Neon `pr-<n>` (`scripts/neon-branch.ts create`), `bun sst deploy --stage
  pr-<n>`, commento sulla PR con
  `https://pr-<n>.staging.risparmiocasa.app`. Alla chiusura della PR: `bun sst
  remove --stage pr-<n>` e cancellazione del branch Neon. Concorrenza per PR,
  con annullamento delle esecuzioni in corso.

Il 10 dicembre 2026, oltre a togliere `ci.yml`, su GitHub sono state cancellate
le 28 esecuzioni della CI e le sue cache, e Actions è stato disattivato nelle
impostazioni del repo (Settings → Actions → General per riattivarlo).

## Neon

- `packages/db/src/client.ts` sceglieva il driver da solo: `neon-http`
  (`@neondatabase/serverless ^1.1.0`) se l'URL conteneva `neon.tech` o se
  `DATABASE_DRIVER=neon`, altrimenti `node-postgres` (`pg`, pool `max: 1`), che
  resta.
- `scripts/neon-branch.ts <create|delete> <nome>`: crea o cancella un branch
  tramite l'API Neon v2
  (`https://console.neon.tech/api/v2/projects/$NEON_PROJECT_ID/branches`,
  `Authorization: Bearer $NEON_API_KEY`, endpoint `read_write`); alla creazione
  stampa `DATABASE_URL=<uri>`.
- `scripts/backup-dry-run.ts`: "drill" mensile di ripristino. Crea il branch
  `restore-drill-<data>` da produzione, poi due TODO (connettersi e confrontare i
  conteggi, es. `SELECT count(*) FROM users`), poi lo cancella.

## Clerk (login)

Versioni: `@clerk/tanstack-react-start ^1.3.2` (web), `@clerk/backend ^3.4.0` e
`@clerk/tanstack-start ^0.11.0` (`packages/auth`), `svix ^1.94.0` (webhook).

**Idea di fondo:** Clerk era **opzionale**. Senza chiavi (modalità "key-less":
e2e, CI, offline) il sito rendeva lo stesso, senza controlli di login. Le pagine
pubbliche non caricavano mai clerk-js.

**Web (`apps/web`):**

- `src/lib/clerk.ts`: `clerkEnabled = Boolean(VITE_CLERK_PUBLISHABLE_KEY)`.
- `src/start.ts`: `createStart` con `clerkMiddleware()` solo se c'era
  `CLERK_SECRET_KEY` e non `OFFLINE_AUTH=1` (senza la chiave, `clerkMiddleware`
  rompe l'SSR con un 500).
- `src/lib/clerk-server.ts`: server function `fetchAuthState()` (con `auth()` e
  `clerkClient().users.getUser`) → `{ isSignedIn, imageUrl, initials }`. La
  leggeva il loader di `__root` (con `staleTime: Infinity`) per l'avatar
  nell'header, senza clerk-js sul client.
- `src/components/ClerkBoundary.tsx`: l'unico `<ClerkProvider>`, con
  `signInUrl="/sign-in"`, `signUpUrl="/sign-up"` e i redirect dopo l'accesso su
  `/app`. Lo montavano solo `/sign-in`, `/sign-up`, `/app` e `/dispensa`.
- `/sign-in` e `/sign-up`: `<SignIn routing="hash" />` e `<SignUp
  routing="hash" />` dentro `AuthLayout` (sfondo a gradiente, card centrata,
  "torna alla home"), senza header né footer (`isAuthPath` in `__root`).
- `/app` ("Area personale"): se non loggato redirect a `/sign-in`; `UserButton`
  per il logout; card segnaposto "Le sub-app sono in arrivo".
- `Header`: con Clerk attivo, l'avatar (link a `/app`) o il pulsante "Accedi".
- `/dispensa`: senza Clerk `DispensaProvider` con token `null`; con Clerk
  `ClerkBoundary`, `useAuth().getToken()` e, se non loggato, la card "Accedi
  alla Dispensa".
- `src/lib/api.ts` + `packages/api-client`: il client `openapi-fetch` metteva
  `Authorization: Bearer <token Clerk>` su ogni richiesta.
- `vite.config.ts`: `optimizeDeps.include` di `@clerk/tanstack-react-start`
  (CJS `use-sync-external-store/shim`).
- `apps/web/.gitignore`: `/.clerk/` (può contenere segreti).

**API (`packages/auth/src/server.ts`, `services/api`):**

- Middleware Hono `clerkAuth()`: legge `Authorization: Bearer`, verifica con
  `verifyToken(token, { secretKey })` e richiede `sub` e `sid`, poi imposta le
  variabili `userId` (id Clerk) e `sessionId`. Errori: 401 "Token mancante",
  "Token non valido" o "Sessione scaduta o non valida"; 500 "Auth non
  configurato" senza secret. Con `OFFLINE_AUTH=1`: utente fittizio
  `user_offline_dev`, sessione `sess_offline_dev`.
- `services/api/src/lib/request.ts`: `resolveUserId` trasformava l'id Clerk in
  `users.id` locale, creando la riga alla prima richiesta
  (`getOrCreateUser`). L'email arrivava da Clerk (`primaryEmailAddress`),
  oppure era `offline@dev.local` in modalità offline.
- `/api/me`: `{ clerkId, email, plan: 'free' }`, oppure 404 "Utente non ancora
  sincronizzato". Il web non la usava.
- DB: `users.clerk_id text not null unique`.

**Webhook (`services/webhook-clerk`, Lambda su `/webhooks/clerk`):** verifica
la firma Svix (`svix-id`, `svix-timestamp`, `svix-signature`) con
`CLERK_WEBHOOK_SECRET`. Su `user.created`/`user.updated` fa upsert in `users`
sull'email primaria (salta gli eventi senza email); su `user.deleted` cancella
la riga.

**Backup:** `scripts/clerk-backup.ts` esportava gli utenti (id, email,
`createdAt`, `lastSignInAt`) in JSON, pagine da 100, per caricarli su S3 da un
workflow mai scritto.

## Google Analytics 4 e banner cookie

Versione: `vanilla-cookieconsent ^3.1.0`.

- `__root.tsx` iniettava **prima di tutto** il bootstrap di Consent Mode v2:
  ```js
  window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});
  ```
  e montava `<CookieConsent />` (che chiama `initConsent()` al mount).
  `styles.css` importava `vanilla-cookieconsent/dist/cookieconsent.css`.
- `src/lib/analytics.ts`: `loadGA4()` (no-op senza `VITE_GA_MEASUREMENT_ID`)
  passa `analytics_storage` a `granted`, inietta
  `https://www.googletagmanager.com/gtag/js?id=<ID>` e chiama
  `gtag('js', new Date())` e `gtag('config', id)`; `revokeGA4()` lo riporta a
  `denied`.
- Il footer aveva il pulsante "Preferenze cookie"
  (`data-cc="show-preferencesModal"`).
- `OnboardingDialog` di Quale conviene aspettava che il banner sparisse (classe
  `show--consent` su `<html>`, evento `cc:onConsent`) prima di aprirsi.
- La pagina `/cookie` (testo "in fase di redazione") è rimasta, con privacy e
  termini, fino al 10 dicembre 2026: vedi "Le parti da sito pubblico".

`src/lib/consent.ts` completo (configurazione e testi del banner):

```ts
/**
 * Cookie consent (vanilla-cookieconsent), 2 categorie:
 * - `necessary`: tecnici di prima parte (consent manager, auth Clerk), readOnly
 * - `analytics`: GA4 (caricato post-consenso via loadGA4)
 *
 * Conforme alle Linee Guida del Garante 10/06/2021: "Accetta tutti" e
 * "Rifiuta tutti" ugualmente prominenti, nessun dark pattern, riapertura
 * preferenze dal footer via `data-cc="show-preferencesModal"`.
 */

import * as CookieConsent from 'vanilla-cookieconsent';

import { loadGA4, revokeGA4 } from './analytics.ts';

export const consentConfig: CookieConsent.CookieConsentConfig = {
  guiOptions: {
    consentModal: {
      layout: 'bar',
      position: 'bottom',
      equalWeightButtons: true,
      flipButtons: false,
    },
    preferencesModal: {
      layout: 'box',
      position: 'right',
      equalWeightButtons: true,
      flipButtons: false,
    },
  },

  categories: {
    necessary: { enabled: true, readOnly: true },
    analytics: {
      autoClear: { cookies: [{ name: /^_ga/ }, { name: '_gid' }] },
      services: {
        ga4: {
          label: 'Google Analytics 4',
          onAccept: () => loadGA4(),
          onReject: () => revokeGA4(),
          cookies: [{ name: /^_ga/ }, { name: '_gid' }],
        },
      },
    },
  },

  language: {
    default: 'it',
    translations: {
      it: {
        consentModal: {
          title: 'Cookie e privacy',
          description:
            'Risparmio Casa usa cookie tecnici necessari al funzionamento del sito e, previo consenso, cookie di terze parti per misurare in forma aggregata l\'utilizzo del sito. Dettagli nella <a href="/privacy">privacy policy</a> e nella <a href="/cookie">cookie policy</a>. Puoi modificare le scelte dalla voce "Preferenze cookie" nel footer.',
          acceptAllBtn: 'Accetta tutti',
          acceptNecessaryBtn: 'Rifiuta tutti',
          showPreferencesBtn: 'Personalizza',
        },
        preferencesModal: {
          title: 'Preferenze cookie',
          acceptAllBtn: 'Accetta tutti',
          acceptNecessaryBtn: 'Rifiuta tutti',
          savePreferencesBtn: 'Salva preferenze',
          closeIconLabel: 'Chiudi',
          serviceCounterLabel: 'Servizio|Servizi',
          sections: [
            {
              title: 'Le tue preferenze',
              description:
                'Qui controlli ogni categoria di cookie. I cookie strettamente necessari non si possono disattivare perché servono al funzionamento del sito.',
            },
            {
              title: 'Cookie strettamente necessari',
              description:
                'Cookie tecnici di prima parte (banner consenso, autenticazione). Non raccolgono dati identificativi a fini di marketing.',
              linkedCategory: 'necessary',
            },
            {
              title: 'Statistiche',
              description:
                'Cookie di Google Analytics 4 (terze parti) per capire come gli utenti usano il sito, in forma aggregata.',
              linkedCategory: 'analytics',
            },
            {
              title: 'Maggiori informazioni',
              description:
                'Per domande sul trattamento dei dati consulta la <a href="/privacy">privacy policy</a> o scrivici dai <a href="/contatti">contatti</a>.',
            },
          ],
        },
      },
    },
  },
};

export function initConsent(): void {
  void CookieConsent.run(consentConfig);
}
```

## Le parti da sito pubblico (tolte il 10 dicembre 2026)

Servivano al sito online su `risparmiocasa.app`; in locale non servono.
L'ultimo commit che le ha tutte è **`28c45ef`** (per esempio
`git show '28c45ef:apps/web/src/routes/sitemap[.]xml.ts'`). File sotto
`apps/web/`:

- **SEO.** Le route server `src/routes/sitemap[.]xml.ts` (sotto-app, pagine
  legali e categorie di Quale conviene) e `src/routes/robots[.]txt.ts`; il link
  `canonical` su ogni pagina (`src/lib/site.ts`, con base `VITE_SITE_URL` o
  `https://risparmiocasa.app`); i meta `description`; `robots: noindex` su
  Dispensa, Volantini e sul confronto su misura. Per Quale conviene,
  `src/features/quale-conviene/lib/seo.ts`: titoli pensati per Google
  ("<categoria> al miglior prezzo · €/<unità> · Quale Conviene · Risparmio
  Casa"), meta Open Graph e Twitter, JSON-LD `Article`, `BreadcrumbList` e
  `FAQPage`, e l'immagine `public/og-image.png` (1200×630, sorgente
  `og-image.svg`).
- **Pagine.** `/contatti` (un modulo con argomento e consenso privacy, che non
  inviava niente), `/privacy`, `/termini` e `/cookie` (testi "in fase di
  redazione", componente `StaticPage`, chiavi i18n `pages.*`). Nell'header la
  voce "Contatti"; nel footer le sezioni "Risorse" e "Legale" e la riga del
  copyright.
- **Service worker.** `public/sw.js` (passthrough senza cache, rendeva l'app
  installabile) e `src/components/ServiceWorkerRegister.tsx` (solo in
  produzione). Restano `manifest.json` e `icon.svg`.
- **Tutorial di Quale conviene.** Il terzo passo chiedeva un contributo su
  Ko-fi e un grazie da `/contatti`.
- `src/start.ts`, che serviva solo ai tipi delle route server.

## Variabili d'ambiente tolte

| Variabile | Dove si usava | Valore |
|---|---|---|
| `SST_STAGE` | log, `/api/health`, turbo `globalEnv` | impostata da SST |
| `AWS_REGION` | `.env.example` (`eu-south-1`) | — |
| `CLERK_PUBLISHABLE_KEY` | SSR (`clerkMiddleware`) | dashboard Clerk, `.env` locale |
| `VITE_CLERK_PUBLISHABLE_KEY` | client (`clerkEnabled`) | stessa chiave |
| `CLERK_SECRET_KEY` | SSR, API | dashboard Clerk, `.env` locale |
| `CLERK_WEBHOOK_SECRET` | webhook (`whsec_…`) | dashboard Clerk |
| `OFFLINE_AUTH` | API e SSR: `1` = utente fittizio | `.env` (era `0`) |
| `VITE_GA_MEASUREMENT_ID` | GA4 (`G-…`), vuoto = niente GA | vuota |
| `SENTRY_DSN` | segreto SST, mai usato nel codice | vuota |
| `DATABASE_DRIVER` | `neon` forzava il driver Neon | — |
| `NEON_API_KEY`, `NEON_PROJECT_ID` | script Neon | mai nei workflow |
| `AWS_DEPLOY_ROLE_ARN`, `TURBO_TOKEN`, `TURBO_TEAM` | segreti GitHub | environment GitHub |

`DATABASE_URL`, porte, `VITE_API_URL` e `WEB_ORIGIN` restano. `SMTP_HOST` e
`SMTP_PORT` (MailHog), mai usati dal codice, sono stati tolti il 10 dicembre 2026.

## File e pacchetti rimossi

- **Radice:** `sst.config.ts`, `sst-env.d.ts`, `tsconfig.infra.json`, `infra/`
  (`api.ts`, `guardrails.ts`, `router.ts`, `secrets.ts`, `web.ts`).
- **Workflow:** `.github/workflows/deploy-prod.yml`, `deploy-staging.yml`,
  `pr-preview.yml`; il 10 dicembre 2026 anche `ci.yml`.
- **MailHog** (10 dicembre 2026): il servizio in `compose.yml`, che nessun
  codice usava.
- **Servizi:** `services/webhook-clerk/` (`@rc/webhook-clerk`) e
  `services/api/src/index.ts` (handler Lambda).
- **Pacchetto** `packages/auth` (`@rc/auth`): middleware `clerkAuth` e
  re-export dei componenti Clerk.
- **Script:** `scripts/neon-branch.ts`, `scripts/backup-dry-run.ts`,
  `scripts/clerk-backup.ts`.
- **Web:** `src/lib/clerk.ts`, `src/lib/clerk-server.ts`,
  `src/lib/analytics.ts`, `src/lib/consent.ts`,
  `src/components/ClerkBoundary.tsx`, `src/components/CookieConsent.tsx`,
  `src/components/AuthLayout.tsx`, `src/routes/sign-in.tsx`,
  `src/routes/sign-up.tsx`, `src/routes/app/` (`route.tsx`, `index.tsx`),
  `apps/web/.gitignore` (con la cartella locale `.clerk/` della modalità
  keyless di Clerk). `src/start.ts` è rimasto senza `clerkMiddleware` per i
  tipi delle route server, fino al 10 dicembre 2026.
- **Dipendenze:** `sst`, `@sentry/aws-serverless`, `@types/aws-lambda`,
  `@neondatabase/serverless`, `@clerk/tanstack-react-start`,
  `@clerk/backend`, `@clerk/tanstack-start`, `svix`, `vanilla-cookieconsent`.

## Cosa lo sostituisce, in locale

- **Un utente unico.** Il middleware dell'API crea (alla prima richiesta) e usa
  sempre lo stesso utente locale, senza token. Dal DB sparisce `users.clerk_id`.
- Il sito non ha più login, "Area personale", avatar né banner.
- Il database è il Postgres di `compose.yml` (porta 5433). Il server API locale
  è `services/api/src/dev.ts`.

## Appunti per quando si rifarà

- **Le Lambda non vanno bene per tutto.** La futura app Volantini legge dc
  piano, con una coda unica e lavori lunghi fino a un'ora (l'elenco insegne):
  servirà un processo sempre acceso (container o VM), non una Lambda, e un IP
  che dc non blocchi.
- **Il deploy non è mai riuscito:** conviene ripartire da un deploy minimo
  funzionante (un solo stage) prima di anteprime e produzione.
- **Il login va scelto di nuovo**, insieme a come portare l'utente locale unico
  (e i suoi dati) su utenti veri.
- **Banner e GA erano già fatti secondo le linee guida del Garante del
  10/06/2021**: i testi sono qui sopra.
