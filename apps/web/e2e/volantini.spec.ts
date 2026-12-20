import { expect, type Page, test } from '@playwright/test';
import type { ShoppingItem } from '@rc/dc/model';

import {
  BOLOGNA,
  COOP,
  CORS,
  EUROSPIN,
  FLYERS,
  LIDL,
  MD,
  mockVolantiniApi,
  SEARCH,
} from './volantini-mock.ts';

// L'API di Volantini è tutta simulata nel browser (volantini-mock.ts): niente
// API, DB né dc, quindi questi e2e non sono opt-in.
/** Un giorno di calendario locale, come lo leggono gli helper di scadenza: YYYY-MM-DD. */
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const item = (over: Partial<ShoppingItem> & Pick<ShoppingItem, 'productName'>): ShoppingItem => ({
  productImage: null,
  price: 1,
  flyerName: 'Conad',
  flyerUrl: 'https://www.doveconviene.it/volantino/conad',
  validUntil: day(7),
  retailerSlug: 'conad',
  addedAt: 1,
  purchased: false,
  ...over,
});

const LATTE = item({ productName: 'Latte intero 1 l', price: 1.19, addedAt: 1 });
const PANE = item({ productName: 'Pane', price: 0.5, addedAt: 2, purchased: true });
const PASTA = item({
  productName: 'Pasta penne',
  price: 0.89,
  addedAt: 3,
  flyerName: 'Lidl',
  flyerUrl: 'https://www.doveconviene.it/volantino/lidl',
  retailerSlug: 'lidl',
  validUntil: day(-1),
});
const LISTA = [LATTE, PANE, PASTA];

/** Una scheda della pagina, dal nome con cui comincia (il numero accanto non conta). */
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });
const flyersPanel = (page: Page) => page.getByRole('region', { name: 'Volantini vicini' });
const flyerItem = (page: Page, name: string) =>
  flyersPanel(page).getByRole('listitem').filter({ hasText: name });

test.describe('volantini', () => {
  test('apre Volantini senza salvare nulla', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(tab(page, 'Offerte')).toHaveAttribute('aria-selected', 'true');
    await page.waitForTimeout(1000);
    expect(mock.puts).toHaveLength(0);
  });

  test("le schede si cambiano con clic e frecce, e stanno nell'indirizzo", async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await tab(page, 'Volantini').click();
    await expect(page).toHaveURL(/scheda=volantini/);
    await expect(tab(page, 'Volantini')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Lista della spesa')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Lista della spesa')).toBeFocused();
    await expect(page).toHaveURL(/scheda=lista/);
  });

  test('un indirizzo vecchio o sbagliato apre la scheda giusta', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/lista');
    await expect(tab(page, 'Lista della spesa')).toHaveAttribute('aria-selected', 'true');
    await page.goto('/volantini/preset');
    await expect(tab(page, 'Offerte')).toHaveAttribute('aria-selected', 'true');
    await page.goto('/volantini?scheda=boh');
    await expect(tab(page, 'Offerte')).toHaveAttribute('aria-selected', 'true');
  });

  test('la coda in lettura si vede in alto e porta a Volantini', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Lettura 12/40, 1 in coda' }).click();
    await expect(tab(page, 'Volantini')).toHaveAttribute('aria-selected', 'true');
  });

  test('cerca nei volantini scaricati e mostra i risultati per prodotto', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const summary = page.getByRole('region', { name: 'Riepilogo' });
    await expect(summary.getByRole('button', { name: /latte.*€ 1,19/ })).toBeVisible();
    await expect(summary.getByRole('button', { name: /pasta.*€ 0,89/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^latte/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^pasta/ })).toBeVisible();
    await expect(page.getByText('Cercato in 2 volantini scaricati.')).toBeVisible();
    await expect(page.getByText('cerca in 1 volantino scaricato')).toBeVisible();
  });

  test('ogni prodotto ha "pag. N" che apre il volantino a quella pagina', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' });
    const link = row.getByRole('link', { name: 'pag. 12' });
    await expect(link).toHaveAttribute('href', /flyerPage=12/);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('dice quanti volantini non sono ancora scaricati', async ({ page }) => {
    await mockVolantiniApi(page, { search: { ...SEARCH, notDownloaded: 2 } });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    await expect(page.getByText('2 volantini non ancora scaricati.')).toBeVisible();
  });

  test('senza volantini scaricati Cerca è spento e dice perché', async ({ page }) => {
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [COOP] } });
    await page.goto('/volantini');

    await expect(
      page.getByText('Nessun volantino scaricato: premi Scansiona, poi Scarica'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerca', exact: true })).toBeDisabled();
  });

  test('quando un volantino finisce di scaricarsi la ricerca si ripete da sola', async ({
    page,
  }) => {
    const [conad, lidl] = SEARCH.flyers;
    if (!conad || !lidl) throw new Error('il mock ha due volantini');
    const downloaded = { ...COOP, status: 'downloaded' as const, pagesRead: 40 };
    await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [LIDL, COOP] },
        { ...FLYERS, flyers: [LIDL, downloaded] },
      ],
      holdFlyersUntilSearched: true,
      search: [{ flyers: [lidl], notDownloaded: 1 }, SEARCH],
    });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca', exact: true }).click();
    await expect(page.getByText('Cercato in 1 volantino scaricato.')).toBeVisible();
    await expect(page.getByRole('heading', { name: /^pasta/ })).toContainText('1 offerta');
    await page.getByRole('textbox', { name: 'Filtra i risultati' }).fill('e');

    await expect(page.getByText('Cercato in 2 volantini scaricati.')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Filtra i risultati' })).toHaveValue('e');
  });

  test('senza insegne note nel preset Scansiona è spento e lo dice', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: {
        presets: [
          {
            id: 'spesa',
            name: 'Spesa',
            retailers: ['sparita'],
            products: [{ name: 'latte' }],
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    });
    await page.goto('/volantini');

    await expect(
      page.getByText("Scegli almeno un'insegna nel preset per cercare i volantini vicini."),
    ).toBeVisible();
    await expect(flyersPanel(page).getByRole('button', { name: 'Scansiona' })).toBeDisabled();
  });

  test('aggiunge un prodotto alla lista della spesa', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' });
    await row.getByRole('button', { name: 'Nella lista della spesa' }).click();

    await expect(page.getByRole('link', { name: /Lista della spesa\s*1/ })).toBeVisible();
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    if (!put) throw new Error('manca il salvataggio della lista');
    expect(put.path).toBe('/api/volantini/shopping-list');
    const { items } = put.body as { items: { productName: string }[] };
    expect(items).toHaveLength(1);
    expect(items[0]?.productName).toBe('Latte intero 1 l');
    expect(items[0]).toMatchObject({ page: 12 });

    await page.getByRole('link', { name: /Lista della spesa/ }).click();
    await expect(page.getByRole('link', { name: 'pag. 12' })).toBeVisible();
  });

  test('un salvataggio fallito si vede', async ({ page }) => {
    await mockVolantiniApi(page, { failPuts: true });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' });
    await row.getByRole('button', { name: 'Nella lista della spesa' }).click();

    await expect(page.getByText(/^Non salvato/)).toBeVisible();
  });

  test('cambiare località azzera i risultati', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();
    await expect(page.getByText('Cercato in 2 volantini scaricati.')).toBeVisible();

    await page.getByRole('button', { name: /Sei qui/ }).click();
    await page.getByRole('combobox', { name: 'Città o CAP' }).fill('bolo');
    await page.getByRole('option', { name: /Bologna/ }).click();

    await expect(page.getByText('Cercato in 2 volantini scaricati.')).toBeHidden();
    await expect(page.getByText(/Premi Cerca/)).toBeVisible();
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/settings');
    expect(put?.body).toMatchObject({ place: BOLOGNA });
  });

  test('crea un preset e lo rende attivo', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Nuovo preset' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nuovo preset' });
    await dialog.getByLabel('Nome').fill('Frutta');
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByText('Conad').click();
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByPlaceholder(/es\. latte/).fill('mele');
    await dialog.getByPlaceholder(/es\. latte/).press('Enter');
    await dialog.getByRole('button', { name: 'Salva' }).click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/volantini\/preset$/);
    await expect.poll(() => mock.puts.map((p) => p.path)).toContain('/api/volantini/settings');
    const presets = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { id: string; name: string; retailers: string[]; products: unknown[] }[];
    };
    const frutta = presets.presets.find((p) => p.name === 'Frutta');
    expect(frutta).toMatchObject({ retailers: ['conad'], products: [{ name: 'mele' }] });
    const settings = mock.puts.find((p) => p.path === '/api/volantini/settings')?.body;
    expect(settings).toMatchObject({ activePresetId: frutta?.id });
  });

  test('duplica un preset come "Copia di Spesa"', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Duplica Spesa' }).click();

    const dialog = page.getByRole('dialog', { name: 'Duplica preset' });
    await expect(dialog.getByLabel('Nome')).toHaveValue('Copia di Spesa');
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByRole('button', { name: 'Salva' }).click();

    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    if (!put) throw new Error('manca il salvataggio dei preset');
    const { presets } = put.body as { presets: { name: string; retailers: string[] }[] };
    expect(presets.map((p) => p.name).sort()).toEqual(['Copia di Spesa', 'Spesa']);
    expect(presets.find((p) => p.name === 'Copia di Spesa')?.retailers).toEqual(['conad', 'lidl']);
  });

  test('elimina un preset dopo la conferma', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Elimina Spesa' }).click();

    const dialog = page.getByRole('dialog', { name: /Eliminare il preset «Spesa»/ });
    await expect(dialog).toBeVisible();
    expect(mock.puts).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Elimina' }).click();

    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    expect(put?.body).toEqual({ presets: [] });
  });

  test('con elenco insegne in preparazione la ricerca dice perché non parte', async ({ page }) => {
    await mockVolantiniApi(page, {
      catalog: { status: { building: true, count: 0, updatedAt: null }, retailers: [] },
    });
    await page.goto('/volantini');
    await expect(page.getByText('Elenco delle insegne in preparazione')).toBeVisible();
  });

  test('raggruppa per volantino e segna gli acquistati', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: LISTA } });
    await page.goto('/volantini/lista');

    await expect(page.getByRole('heading', { name: 'Lista della spesa' })).toBeVisible();
    await expect(page.getByText('Conad', { exact: true })).toBeVisible();
    await expect(page.getByText('Lidl', { exact: true })).toBeVisible();
    await expect(page.getByText('2 prodotti · 1 acquistato')).toBeVisible();
    await expect(page.getByText('Scaduto', { exact: true })).toBeVisible();

    await page.getByRole('checkbox', { name: 'Acquistato: Latte intero 1 l' }).click();

    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/shopping-list');
    expect(put?.body).toEqual({
      items: [{ ...LATTE, purchased: true }, PANE, PASTA],
    });
  });

  test('rimuove gli acquistati e gli scaduti', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: LISTA } });
    await page.goto('/volantini/lista');

    await page.getByRole('button', { name: 'Rimuovi acquistati (1)' }).click();
    await expect.poll(() => mock.puts.length).toBe(1);
    expect(mock.puts[0]?.body).toEqual({ items: [LATTE, PASTA] });

    await page.getByRole('button', { name: 'Rimuovi scaduti (1)' }).click();
    await expect.poll(() => mock.puts.length).toBe(2);
    expect(mock.puts[1]?.body).toEqual({ items: [LATTE] });
  });

  test('lista vuota: rimanda ai risultati', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [] } });
    await page.goto('/volantini/lista');

    await expect(page.getByText('La lista della spesa è vuota')).toBeVisible();
    await page.getByRole('link', { name: 'Vai ai risultati' }).click();
    await expect(page).toHaveURL(/\/volantini$/);
    expect(mock.puts).toHaveLength(0);
  });

  test('importa i dati di dove-conviene', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: [], activePresetId: null, place: null },
      importSummary: {
        presets: [
          { name: 'Spesa', retailers: 2, products: 4 },
          { name: 'Frutta', retailers: 1, products: 2 },
        ],
        activePreset: 'Spesa',
        shoppingItems: 3,
        place: 'Rimini - 47921',
        unresolved: [{ preset: 'Frutta', names: ['Vecchia Insegna'] }],
        canImport: true,
        reason: null,
      },
    });
    await page.goto('/volantini');
    await page.getByRole('link', { name: /Porta qui i tuoi dati/ }).click();
    await expect(page).toHaveURL(/\/volantini\/importa$/);

    const text = '{"dove-conviene:presets":"[]"}';
    await page.getByRole('textbox', { name: 'Incolla qui' }).fill(text);
    await page.getByRole('button', { name: 'Controlla' }).click();

    await expect(page.getByText('Spesa', { exact: true })).toBeVisible();
    await expect(page.getByText('Frutta', { exact: true })).toBeVisible();
    await expect(page.getByText('3 prodotti')).toBeVisible();
    await expect(page.getByText('Rimini - 47921')).toBeVisible();
    await expect(page.getByText('Vecchia Insegna')).toBeVisible();
    expect(mock.posts.map((p) => p.path)).toEqual(['/api/volantini/import/preview']);

    await page.getByRole('button', { name: 'Importa' }).click();
    await expect(page).toHaveURL(/\/volantini$/);
    expect(mock.posts.at(-1)).toEqual({ path: '/api/volantini/import', body: { text } });
    expect(mock.puts).toHaveLength(0);
  });

  test("dopo l'importazione non salva lo stato vecchio sopra quello importato", async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: [], activePresetId: null, place: null },
      importSummary: {
        presets: [{ name: 'Spesa', retailers: 2, products: 4 }],
        activePreset: 'Spesa',
        shoppingItems: 0,
        place: 'Rimini - 47921',
        unresolved: [],
        canImport: true,
        reason: null,
      },
    });
    // Il ricaricamento dopo l'importazione aspetta finché il test non lo fa
    // fallire; il primo caricamento e "Riprova" passano.
    let hold: Promise<void> | null = null;
    let fail = () => {};
    await page.route('**/api/volantini/state', async (route) => {
      if (!hold || route.request().method() !== 'GET') return route.fallback();
      await hold;
      return route.fulfill({ status: 500, headers: CORS });
    });
    const choosePlace = async () => {
      await page.getByRole('button', { name: /Sei qui/ }).click();
      await page.getByRole('combobox', { name: 'Città o CAP' }).fill('bolo');
      await page.getByRole('option', { name: /Bologna/ }).click();
    };

    await page.goto('/volantini/importa');
    await page.getByRole('textbox', { name: 'Incolla qui' }).fill('{}');
    await page.getByRole('button', { name: 'Controlla' }).click();
    hold = new Promise((resolve) => {
      fail = resolve;
    });
    const reloading = page.waitForRequest(
      (r) => r.method() === 'GET' && r.url().endsWith('/api/volantini/state'),
    );
    await page.getByRole('button', { name: 'Importa' }).click();
    await reloading;

    // La località cambiata mentre arriva lo stato importato non si salva.
    await choosePlace();
    fail();
    await expect(page.getByText(/Non riesco a leggere i tuoi dati/)).toBeVisible();
    await page.waitForTimeout(500);
    expect(mock.puts).toHaveLength(0);
    // Finché lo stato non si rilegge la località non si può cambiare.
    await expect(page.getByRole('button', { name: /Sei qui/ })).toHaveCount(0);

    // "Riprova" rilegge lo stato e i salvataggi ripartono.
    hold = null;
    await page.getByRole('button', { name: 'Riprova' }).click();
    await choosePlace();
    await expect.poll(() => mock.puts.length).toBe(1);
    expect(mock.puts[0]).toMatchObject({
      path: '/api/volantini/settings',
      body: { place: BOLOGNA },
    });
  });

  test('con Volantini già usato spiega perché non si può importare', async ({ page }) => {
    await mockVolantiniApi(page, {
      importSummary: {
        presets: [{ name: 'Spesa', retailers: 2, products: 4 }],
        activePreset: 'Spesa',
        shoppingItems: 0,
        place: null,
        unresolved: [],
        canImport: false,
        reason: 'Volantini ha già dei dati: si importa solo in un Volantini vuoto.',
      },
    });
    await page.goto('/volantini/importa');
    await page.getByRole('textbox', { name: 'Incolla qui' }).fill('{}');
    await page.getByRole('button', { name: 'Controlla' }).click();

    await expect(page.getByText('Volantini ha già dei dati')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Importa' })).toHaveCount(0);
  });
  test('mostra i volantini trovati con il loro stato', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');

    await expect(flyersPanel(page)).toContainText('5 trovati, 1 scaricato');
    await expect(flyerItem(page, 'Lidl')).toContainText('scaricato');
    const coop = flyerItem(page, 'Coop');
    await expect(coop).toContainText('in scaricamento 12/40');
    const bar = coop.getByRole('progressbar', { name: 'Pagine lette di Coop' });
    await expect(bar).toHaveAttribute('aria-valuenow', '12');
    await expect(bar).toHaveAttribute('aria-valuemax', '40');
    await expect(coop.getByRole('button', { name: 'Annulla' })).toBeVisible();
    await expect(flyerItem(page, 'Conad')).toContainText('in coda');
    await expect(
      flyerItem(page, 'Eurospin').getByRole('button', { name: 'Scarica' }),
    ).toBeVisible();
    await expect(flyerItem(page, 'MD').getByRole('button', { name: 'Riprova' })).toBeVisible();
  });

  test('Scansiona chiede una nuova scansione e mostra le categorie non lette', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      scan: { ...FLYERS, errors: ['Categoria «Discount» non letta: dc non risponde'] },
    });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Scansiona' }).click();

    await expect(page.getByText('Categoria «Discount» non letta: dc non risponde')).toBeVisible();
    expect(mock.posts.some((p) => p.path === '/api/volantini/scan')).toBe(true);
  });

  test('Scarica tutti mette in coda quelli da scaricare', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Scarica tutti' }).click();

    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/download')?.body)
      .toEqual({ ids: [EUROSPIN.id] });
  });

  test('un volantino saltato mostra la pagina del salto e Leggi comunque lo rimette in coda', async ({
    page,
  }) => {
    const skipped = { ...LIDL, title: 'Catalogo Giocattolo', skippedFromPage: 3 };
    const mock = await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [skipped] } });
    await page.goto('/volantini');

    await expect(flyerItem(page, 'Lidl')).toContainText('saltato: non è spesa (da pag. 3)');
    await page.getByRole('button', { name: 'Leggi comunque Lidl · Catalogo Giocattolo' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/read-all')?.body)
      .toEqual({ id: LIDL.id });
  });

  test('segue lo scaricamento fino a scaricato', async ({ page }) => {
    const base = { ...FLYERS, flyers: [{ ...COOP, pagesTotal: 3 }] };
    await mockVolantiniApi(page, {
      flyers: [
        { ...base, flyers: [{ ...COOP, pagesRead: 1, pagesTotal: 3 }] },
        { ...base, flyers: [{ ...COOP, status: 'downloaded', pagesRead: 3, pagesTotal: 3 }] },
      ],
    });
    await page.goto('/volantini');

    await expect(flyerItem(page, 'Coop')).toContainText('in scaricamento 1/3');
    await expect(flyerItem(page, 'Coop')).toContainText('scaricato', { timeout: 10_000 });
    await expect(flyerItem(page, 'Coop')).not.toContainText('in scaricamento');
  });

  test('Annulla un volantino in scaricamento', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await flyerItem(page, 'Coop').getByRole('button', { name: 'Annulla' }).click();

    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/cancel')?.body)
      .toEqual({ id: COOP.id });
  });

  test('coda ferma: mostra il motivo e Riprendi', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      flyers: {
        ...FLYERS,
        queue: { state: 'stopped', reason: 'Ollama non è avviato: lancia `bun run dev`' },
      },
    });
    await page.goto('/volantini');

    // Il testo fra backtick è codice, senza i backtick.
    const reason = page.getByText('Ollama non è avviato: lancia bun run dev');
    await expect(reason).toBeVisible();
    await expect(reason.locator('code')).toHaveText('bun run dev');
    await page.getByRole('button', { name: 'Riprendi' }).click();
    await expect
      .poll(() => mock.posts.some((p) => p.path === '/api/volantini/queue/resume'))
      .toBe(true);
  });

  test("l'errore di un volantino mostra come codice il testo fra backtick", async ({ page }) => {
    await mockVolantiniApi(page, {
      flyers: {
        ...FLYERS,
        flyers: [{ ...MD, error: 'Modello non trovato: lancia `bun run dev:bootstrap`' }],
      },
    });
    await page.goto('/volantini');

    const md = flyerItem(page, 'MD');
    await expect(md.locator('code')).toHaveText('bun run dev:bootstrap');
    await expect(md).toContainText('Modello non trovato: lancia bun run dev:bootstrap');
    await expect(md).not.toContainText('`');
  });

  test('in pausa per la memoria lo dice', async ({ page }) => {
    await mockVolantiniApi(page, {
      flyers: { ...FLYERS, queue: { state: 'paused', availableGb: 5, neededGb: 8 } },
    });
    await page.goto('/volantini');

    await expect(page.getByText('In pausa: servono 8 GB di memoria libera, ora 5')).toBeVisible();
  });

  test('Risorse: scegliere Basso lo salva', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');

    await expect(page.getByRole('button', { name: 'Medio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Basso' }).click();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/queue/level')?.body)
      .toEqual({ level: 'low' });
  });

  test('i volantini scaricati si possono togliere dai risultati', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');

    const lidl = flyerItem(page, 'Lidl');
    await expect(lidl.getByRole('checkbox', { name: 'nei risultati: Lidl' })).toBeChecked();
    await expect(flyerItem(page, 'Coop').getByRole('checkbox')).toHaveCount(0);
    await lidl.getByRole('checkbox', { name: 'nei risultati: Lidl' }).click();
    await expect(lidl.getByRole('checkbox', { name: 'nei risultati: Lidl' })).not.toBeChecked();
    await flyersPanel(page).getByRole('button', { name: 'Tutti', exact: true }).click();
    await expect(lidl.getByRole('checkbox', { name: 'nei risultati: Lidl' })).toBeChecked();
  });

  test('un volantino tolto dai risultati resta tolto dopo Cerca; cambiare località lo rimette', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const included = flyerItem(page, 'Lidl').getByRole('checkbox', {
      name: 'nei risultati: Lidl',
    });
    await included.click();
    await expect(included).not.toBeChecked();

    await page.getByRole('button', { name: 'Cerca' }).click();
    await expect(page.getByText('Cercato in 2 volantini scaricati.')).toBeVisible();
    await expect(included).not.toBeChecked();

    await page.getByRole('button', { name: /Sei qui/ }).click();
    await page.getByRole('combobox', { name: 'Città o CAP' }).fill('bolo');
    await page.getByRole('option', { name: /Bologna/ }).click();
    await expect(included).toBeChecked();
  });
});
