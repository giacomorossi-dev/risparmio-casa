import { expect, type Locator, type Page, test } from '@playwright/test';
import type {
  Preset,
  Product,
  ProductCategories,
  Purchase,
  Retailer,
  SearchResult,
  ShoppingItem,
} from '@rc/dc/model';
import { mockDispensaApi } from './dispensa-mock.ts';
import {
  BOLOGNA,
  CONAD,
  COOP,
  CORS,
  EUROSPIN,
  FLYERS,
  LIDL,
  MD,
  mockVolantiniApi,
  SEARCH,
  type SearchBody,
} from './volantini-mock.ts';

// L'API di Volantini è tutta simulata nel browser (volantini-mock.ts): niente
// API, DB né dc, quindi questi e2e non sono opt-in.

/** L'id della prima voce della Dispensa finta (dispensa-mock.ts). */
const DISPENSA_FIRST = '00000000-0000-4000-8000-000000000001';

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
  quantity: 1,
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
  validUntil: day(5),
});
const LISTA = [LATTE, PANE, PASTA];
/** Un prodotto del volantino Conad scaduto l'altro ieri. */
const BURRO = item({ productName: 'Burro 250 g', price: 2.39, addedAt: 4, validUntil: day(-2) });

/** Una scheda della pagina, dal nome con cui comincia (il numero accanto non conta). */
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });
/** Un prodotto dei risultati di Offerte, dal suo nome: la riga della tabella dove comincia. */
const offer = (page: Page, name: string) =>
  page.getByRole('tabpanel').getByRole('row').filter({ hasText: name }).first();

/** Le voci dell'ultima lista salvata. */
const lastItems = (mock: { puts: { body: unknown }[] }): ShoppingItem[] =>
  (mock.puts.at(-1)?.body as { items?: ShoppingItem[] } | undefined)?.items ?? [];

/** Due insegne, due prodotti per «latte» e lo stesso latte in entrambe: per ordinare e raggruppare. */
const ricca = () => {
  const [conad, lidl] = SEARCH.flyers;
  if (!conad || !lidl) throw new Error('il mock ha due volantini');
  return {
    ...SEARCH,
    flyers: [
      {
        ...conad,
        products: [
          { name: 'Latte intero 1 l', imageUrl: null, price: 1.19, query: 'latte', page: 12 },
          { name: 'Latte di capra 500 ml', imageUrl: null, price: 0.99, query: 'latte', page: 13 },
        ],
      },
      {
        ...lidl,
        products: [
          { name: 'Latte intero 1 l', imageUrl: null, price: 1.29, query: 'latte', page: 2 },
          { name: 'Pasta penne', imageUrl: null, price: 0.89, query: 'pasta', page: 3 },
        ],
      },
    ],
  };
};
/** Una sezione della tabella delle Offerte, dal titolo. */
/** Il pulsante di un gruppo nell'elenco delle Offerte (prodotti, negozi o categorie). */
const groupButton = (page: Page, name: RegExp) =>
  page
    .getByRole('navigation', { name: /^(Prodotti|Negozi|Categorie)$/ })
    .getByRole('button', { name });
/** Sceglie un gruppo e dà le sue offerte (il riquadro a destra). */
const section = async (page: Page, title: RegExp) => {
  await groupButton(page, title).click();
  return page.getByRole('region', { name: title });
};
/** L'elenco delle insegne della scheda Volantini. */
const shopsNav = (page: Page) => page.getByRole('navigation', { name: 'Negozi' });
/** Apre un'insegna dall'elenco: accanto sul computer, al posto dell'elenco sul telefono. */
const openShop = (page: Page, shop: string) =>
  shopsNav(page)
    .getByRole('button', { name: new RegExp(`^${shop}\\s*(?:Spesa\\s*)?\\d`) })
    .click();
/** Le righe dei volantini dell'insegna aperta (sul computer). */
const shopRows = (page: Page, shop: string) =>
  page
    .getByRole('region', { name: new RegExp(`${shop}$`) })
    .getByRole('table', { name: 'Volantini' })
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });

/** Il menu «Stato» della scheda Volantini: sceglie, o legge il numero di una voce. */
async function chooseStatus(page: Page, name: RegExp) {
  await page.getByRole('combobox', { name: 'Stato' }).click();
  await page.getByRole('option', { name }).click();
}
async function expectStatusCount(page: Page, name: RegExp, count: string) {
  await page.getByRole('combobox', { name: 'Stato' }).click();
  await expect(page.getByRole('option', { name })).toContainText(count);
  await page.keyboard.press('Escape');
}

/** Apre l'insegna e dà le righe dei suoi volantini (sul computer). */
/** La riga di un prodotto nel riquadro del preset: quella col suo «Modifica». */
/** «Cosa cercare» a mattoncini: aggiunge una parola da cercare (un gruppo nuovo). */
async function addWord(dialog: Locator, word: string) {
  await dialog.getByRole('button', { name: 'Aggiungi una parola da cercare' }).click();
  const input = dialog.getByRole('textbox', { name: 'Parola da cercare' });
  await input.fill(word);
  await input.press('Enter');
  await input.press('Escape');
}

/** «Cosa cercare» a mattoncini: aggiunge una parola da escludere. */
async function excludeWord(dialog: Locator, word: string) {
  await dialog.getByRole('button', { name: 'Aggiungi una parola da escludere' }).click();
  const input = dialog.getByRole('textbox', { name: 'Parola da escludere' });
  await input.fill(word);
  await input.press('Enter');
  await input.press('Escape');
}

/** Il mattoncino di una parola (il pulsante che lo modifica). */
const block = (dialog: Locator, word: string) =>
  dialog.getByRole('button', { name: `Modifica «${word}»` });

const productRow = (scope: Page | Locator, name: string) =>
  scope
    .getByRole('listitem')
    .filter({ has: scope.getByRole('button', { name: `Modifica ${name}`, exact: true }) });

const flyerRow = async (page: Page, shop: string) => {
  await openShop(page, shop);
  return shopRows(page, shop);
};

/** Un acquisto registrato, come lo restituisce GET /purchases. */
const purchase = (
  over: Partial<Purchase> & Pick<Purchase, 'id' | 'productName' | 'paidPrice'>,
): Purchase => ({
  day: day(-1),
  retailerSlug: 'conad',
  retailerName: 'Conad',
  flyerTitle: 'Sottocosto',
  flyerUrl: 'https://www.doveconviene.it/volantino/conad',
  flyerImage: null,
  page: 2,
  productImage: null,
  query: null,
  flyerPrice: over.paidPrice,
  quantity: 1,
  validUntil: day(5),
  recordedAt: new Date().toISOString(),
  ...over,
});
const ACQUISTI = [
  purchase({ id: 'p1', productName: 'Latte intero 1 l', paidPrice: 1.19, quantity: 2 }),
  purchase({ id: 'p2', productName: 'Burro 250 g', paidPrice: 1.2, flyerPrice: 2.39 }),
  purchase({
    id: 'p3',
    productName: 'Pasta penne',
    paidPrice: 0.89,
    day: day(-5),
    retailerSlug: 'lidl',
    retailerName: 'Lidl',
  }),
];
const trips = (page: Page) => page.getByRole('region', { name: /^Spesa da / });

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
    await page.goto('/volantini?scheda=boh');
    await expect(tab(page, 'Offerte')).toHaveAttribute('aria-selected', 'true');
  });

  test('la coda in lettura si vede in alto e porta a Volantini', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Lettura 12/40, 1 in coda' }).click();
    await expect(tab(page, 'Volantini')).toHaveAttribute('aria-selected', 'true');
  });

  test("la lettura si vede anche se il volantino non è nell'elenco", async ({ page }) => {
    // Un volantino di un'altra località, o di un'insegna tolta dai preset.
    await mockVolantiniApi(page, {
      flyers: {
        ...FLYERS,
        flyers: [],
        activity: {
          reading: { retailerName: 'PENNY', title: 'Natale', pagesRead: 3, pagesTotal: 10 },
          waiting: 2,
        },
      },
    });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Lettura 3/10, 2 in coda' }).click();
    await expect(page.getByRole('tabpanel')).toContainText(
      'Sto leggendo PENNY, Natale: pagina 3 di 10. Poi 2 in coda.',
    );
  });

  test('la scheda Volantini non ha numero, e nemmeno l’intestazione', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(page.getByRole('tab', { name: 'Volantini', exact: true })).toBeVisible();
    await expect(page.getByText(/volantin[oi] attiv[oi]/)).toHaveCount(0);
  });

  test("preset e categorie si gestiscono dall'intestazione, non dalle Offerte", async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const header = page
      .locator('header')
      .filter({ has: page.getByRole('heading', { name: 'Volantini' }) });
    await expect(header.getByRole('link', { name: 'Preset', exact: true })).toHaveAttribute(
      'href',
      '/volantini/preset',
    );
    await expect(header.getByRole('link', { name: 'Categorie', exact: true })).toHaveAttribute(
      'href',
      '/volantini/categorie',
    );
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('button', { name: 'Aggiungi un prodotto' })).toBeVisible();
    await expect(panel.getByRole('textbox', { name: 'Aggiungi un prodotto' })).toHaveCount(0);
    await expect(panel.getByRole('link', { name: /Gestisci i preset|Categorie/ })).toHaveCount(0);
  });

  test('togliere un prodotto si può annullare, con la sua ricerca', async ({ page }) => {
    const rules = [{ name: 'latte', expression: 'latte -soia', maxPrice: 2 }, { name: 'pasta' }];
    const mock = await mockVolantiniApi(page, { applyPuts: true });
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, products: rules }));
    await page.goto('/volantini/preset');
    const rows = page.getByRole('list', { name: 'Prodotti' }).getByRole('listitem');
    await page.getByRole('button', { name: 'Togli latte' }).click();
    await expect(page.getByRole('button', { name: 'Modifica latte' })).toHaveCount(0);
    // «Rimettilo» sta dove c'era la riga, e ci va il fuoco: non si perde.
    await expect(rows.first()).toContainText('Tolto «latte».');
    await expect(rows.nth(1)).toContainText('pasta');
    const restore = rows.first().getByRole('button', { name: 'Rimettilo' });
    await expect(restore).toBeFocused();
    await restore.click();
    await expect.poll(() => mock.state.presets[0]?.products).toEqual(rules);
    await expect(page.getByText('Tolto «latte».')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Togli latte' })).toBeFocused();
  });

  test('i prodotti del preset sono righe con Modifica e Togli', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    const rows = card.getByRole('list', { name: 'Prodotti' }).getByRole('listitem');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('latte');
    await expect(rows.nth(1)).toContainText('pasta');
    // Senza prezzo massimo lo dice: la parte del prezzo c'è sempre.
    await expect(rows.first()).toContainText('qualsiasi prezzo');
    await expect(card.getByRole('button', { name: 'Modifica latte', exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Togli latte', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Aggiungi un prodotto' })).toHaveCount(0);
  });

  test('dalle Offerte la finestra parte dal nome: si scrive subito, senza aprire il menu', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = TWO_PRESETS;
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await expect(dialog.getByLabel('Nome')).toBeFocused();
    await page.keyboard.type('yogurt greco');
    await expect(dialog.getByLabel('Nome')).toHaveValue('yogurt greco');
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });

  test('su un telefono piccolo la finestra del prodotto sta nello schermo', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const mock = await mockVolantiniApi(page);
    mock.state.presets = TWO_PRESETS;
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    // Il più alto possibile: ogni campo pieno e il nome già usato, con il suo avviso.
    await dialog.getByLabel('Nome').fill('latte');
    await addWord(dialog, 'intero');
    await excludeWord(dialog, 'soia');
    await excludeWord(dialog, 'senza');
    await dialog.getByLabel('Prezzo massimo').fill('1,50');
    await expect(dialog.getByRole('alert')).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(640);
    await expect(dialog.getByRole('button', { name: 'Aggiungi', exact: true })).toBeInViewport({
      ratio: 1,
    });
  });

  test('aggiungere un prodotto chiede tutto in una finestra', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const add = page.getByRole('button', { name: 'Aggiungi un prodotto' });
    await add.click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    // Prima di scrivere niente non c'è un errore: solo Aggiungi spento.
    await expect(dialog.getByText(/non trova niente/)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Aggiungi', exact: true })).toBeDisabled();
    await dialog.getByLabel('Nome').fill('yogurt');
    // «Cosa cercare» segue il nome finché non si tocca un mattoncino.
    await expect(block(dialog, 'yogurt')).toBeVisible();
    await excludeWord(dialog, 'soia');
    await dialog.getByLabel('Prezzo massimo').fill('1,20');
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({
        presets: [
          {
            products: [
              { name: 'latte' },
              { name: 'pasta' },
              { name: 'yogurt', expression: 'yogurt -soia', maxPrice: 1.2 },
            ],
          },
        ],
      });
    await expect(productRow(page, 'yogurt')).toBeVisible();
    await expect(add).toBeFocused();
  });

  test('oltre 10 prodotti, gli altri a richiesta', async ({ page }) => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ name: `p${String(i + 1).padStart(2, '0')}` }));
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, products: many(12) }));
    await page.goto('/volantini/preset');
    const rows = page.getByRole('list', { name: 'Prodotti' }).getByRole('listitem');
    await expect(rows).toHaveCount(10);
    await page.getByRole('button', { name: 'Mostra tutti i 12 prodotti' }).click();
    await expect(rows).toHaveCount(12);
    await page.getByRole('button', { name: 'Mostra meno' }).click();
    await expect(rows).toHaveCount(10);

    mock.state.presets = mock.state.presets.map((p) => ({ ...p, products: many(10) }));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByRole('button', { name: 'Modifica p10', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mostra tutti/ })).toHaveCount(0);
  });

  test('con 11 prodotti dice «Mostra tutti gli 11 prodotti»', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({
      ...p,
      products: Array.from({ length: 11 }, (_, i) => ({ name: `p${i + 1}` })),
    }));
    await page.goto('/volantini/preset');
    await expect(page.getByRole('button', { name: 'Mostra tutti gli 11 prodotti' })).toBeVisible();
  });

  test('salvato un prodotto, la finestra non dice che il nome è già usato', async ({ page }) => {
    await mockVolantiniApi(page, { applyPuts: true });
    await page.goto('/volantini/preset');
    // Si chiude con un'animazione: in quel momento il prodotto è già nel preset.
    await page.evaluate(() => {
      Reflect.set(window, '__taken', false);
      new MutationObserver(() => {
        if (document.body.textContent?.includes("C'è già un prodotto con questo nome"))
          Reflect.set(window, '__taken', true);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const add = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await add.getByLabel('Nome').fill('yogurt');
    await add.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(add).toBeHidden();
    await page.getByRole('button', { name: 'Modifica latte', exact: true }).click();
    const edit = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await edit.getByLabel('Nome').fill('latte intero');
    await edit.getByRole('button', { name: 'Salva' }).click();
    await expect(edit).toBeHidden();
    expect(await page.evaluate(() => Reflect.get(window, '__taken'))).toBe(false);
  });

  test('rinominando un prodotto il fuoco torna sul suo Modifica', async ({ page }) => {
    await mockVolantiniApi(page, { applyPuts: true });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte', exact: true }).click();
    const edit = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await edit.getByLabel('Nome').fill('latte intero');
    await edit.getByRole('button', { name: 'Salva' }).click();
    await expect(edit).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Modifica latte intero', exact: true }),
    ).toBeFocused();
  });

  test('un prodotto aggiunto oltre il decimo si vede', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({
      ...p,
      products: Array.from({ length: 10 }, (_, i) => ({ name: `p${i + 1}` })),
    }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('zucchine');
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Prodotti' }).getByRole('listitem')).toHaveCount(
      11,
    );
    await expect(productRow(page, 'zucchine')).toBeVisible();
  });

  test("modificando si sostituisce il prodotto con quel nome, anche se l'ordine è cambiato", async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, { applyPuts: true });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica pasta', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «pasta»' });
    await expect(editor.getByLabel('Nome')).toHaveValue('pasta');
    // Intanto un'altra scheda ha cambiato l'ordine.
    mock.state.presets = mock.state.presets.map((p) => ({
      ...p,
      products: [{ name: 'pasta' }, { name: 'latte' }],
    }));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    // Con la finestra aperta il resto della pagina è nascosto ai lettori di schermo.
    await expect(
      page
        .getByRole('list', { name: 'Prodotti', includeHidden: true })
        .getByRole('listitem', { includeHidden: true })
        .first(),
    ).toContainText('pasta');
    await editor.getByLabel('Prezzo massimo').fill('2');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.state.presets[0]?.products)
      .toEqual([{ name: 'pasta', maxPrice: 2 }, { name: 'latte' }]);
  });

  test('i negozi si tolgono dal riquadro e si rimettono', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    const retailers = () =>
      (
        mock.puts.findLast((p) => p.path === '/api/volantini/presets')?.body as
          | { presets: { retailers: string[] }[] }
          | undefined
      )?.presets[0]?.retailers;
    const pills = card.getByRole('list', { name: 'Negozi' }).getByRole('listitem');
    await card.getByRole('button', { name: 'Togli Conad' }).click();
    await expect.poll(retailers).toEqual(['lidl']);
    // «Rimettilo» sta dove c'era il negozio, e ci va il fuoco.
    await expect(pills.first()).toContainText('Tolto «Conad».');
    await expect(pills.nth(1)).toContainText('Lidl');
    const restore = pills.first().getByRole('button', { name: 'Rimettilo' });
    await expect(restore).toBeFocused();
    await restore.click();
    await expect.poll(retailers).toEqual(['conad', 'lidl']);
    await expect(card.getByRole('button', { name: 'Togli Conad' })).toBeFocused();
  });

  test('un negozio tolto e rimesso dalla scelta dei negozi non lascia «Rimettilo»', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    await card.getByRole('button', { name: 'Togli Lidl' }).click();
    await expect(card.getByText('Tolto «Lidl».')).toBeVisible();
    await card.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }).fill('lid');
    await dialog.getByRole('button', { name: /Lidl/ }).click();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(card.getByRole('button', { name: 'Togli Lidl' })).toBeVisible();
    await expect(card.getByText('Tolto «Lidl».')).toHaveCount(0);
  });

  test('aggiungendo o togliendo un negozio il fuoco torna alla ricerca dei negozi', async ({
    page,
  }) => {
    // Il pulsante cliccato sparisce: senza, il fuoco finirebbe sulla finestra.
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: ['lidl'] }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    const search = dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' });
    await dialog.getByRole('button', { name: /Conad/ }).click();
    await expect(search).toBeFocused();
    await dialog.getByRole('button', { name: 'Togli Conad' }).click();
    await expect(search).toBeFocused();
  });

  test('Aggiungi negozi apre la scelta dei negozi del preset', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: ['conad'] }));
    await page.goto('/volantini/preset');
    const add = page.getByRole('button', { name: 'Aggiungi negozi' });
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    const search = dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' });

    // Annulla non salva niente.
    await add.click();
    await expect(search).toBeFocused();
    // Si cerca anche Lidl, che sta tra le catene più diffuse.
    await search.fill('lid');
    await dialog.getByRole('button', { name: /Lidl/ }).click();
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.puts).toHaveLength(0);

    await add.click();
    await expect(dialog.getByRole('button', { name: 'Togli Lidl' })).toHaveCount(0);
    await search.fill('lid');
    await dialog.getByRole('button', { name: /Lidl/ }).click();
    await expect(dialog.getByText(WARNING(2))).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({ presets: [{ retailers: ['conad', 'lidl'] }] });
  });

  test('la finestra del preset chiede solo il nome', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Rinomina' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rinomina «Spesa»' });
    await expect(dialog.getByRole('textbox')).toHaveCount(1);
    await expect(dialog.getByRole('textbox', { name: 'Nome' })).toHaveValue('Spesa');
    await expect(
      dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }),
    ).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Aggiungi un prodotto' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Elimina|Duplica/ })).toHaveCount(0);
    await dialog.getByRole('textbox', { name: 'Nome' }).fill('Settimana');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({
        presets: [
          {
            name: 'Settimana',
            retailers: ['conad', 'lidl'],
            products: [{ name: 'latte' }, { name: 'pasta' }],
          },
        ],
      });
  });

  test("togliendo l'ultimo negozio resta Aggiungi negozi", async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: ['conad'] }));
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    await card.getByRole('button', { name: 'Togli Conad' }).click();
    await expect(card.getByRole('list', { name: 'Negozi' })).toHaveText(/^Tolto «Conad»\./);
    await expect(
      card.getByRole('list', { name: 'Negozi' }).getByRole('button', { name: /^Togli / }),
    ).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Aggiungi negozi' })).toBeVisible();
  });

  test('negozi e prodotti stanno in due colonne sul computer, in una sul telefono', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    for (const name of ['Negozi', 'Prodotti']) {
      const items = card.getByRole('list', { name }).getByRole('listitem');
      const [a, b] = [await items.nth(0).boundingBox(), await items.nth(1).boundingBox()];
      // Due voci affiancate, larghe metà elenco ciascuna (non pillole strette).
      expect(a?.y).toBe(b?.y);
      expect(a?.width).toBeGreaterThan(250);
      expect(a?.width).toBe(b?.width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const shops = card.getByRole('list', { name: 'Negozi' }).getByRole('listitem');
    expect((await shops.nth(1).boundingBox())?.y).toBeGreaterThan(
      (await shops.nth(0).boundingBox())?.y ?? 0,
    );
  });

  test('oltre 10 negozi, gli altri a richiesta', async ({ page }) => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      name: `Negozio ${i + 1}`,
      slug: `negozio-${i + 1}`,
      imageUrl: `https://img.test/n${i + 1}.png`,
      category: { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' },
      kind: 'store' as const,
    }));
    const mock = await mockVolantiniApi(page, { catalog: { retailers: many } });
    mock.state.presets = mock.state.presets.map((p) => ({
      ...p,
      retailers: many.map((r) => r.slug),
    }));
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    const items = card.getByRole('list', { name: 'Negozi' }).getByRole('listitem');
    await expect(items).toHaveCount(10);
    await card.getByRole('button', { name: 'Mostra tutti i 12 negozi' }).click();
    await expect(items).toHaveCount(12);
    await expect(items.last()).toContainText('Negozio 12');
  });

  test('sul telefono i negozi del preset hanno anche il nome', async ({ page }) => {
    // Conad e Conad City hanno loghi quasi uguali: il nome li distingue.
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const name = page.getByRole('list', { name: 'Negozi' }).getByText('Conad', { exact: true });
    // Non basta toBeVisible: un testo solo per i lettori di schermo è largo 1 pixel.
    await expect.poll(async () => (await name.boundingBox())?.width ?? 0).toBeGreaterThan(20);
  });

  test('il gruppo di un prodotto dice cosa c’è in dispensa, e se è da comprare', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await mockDispensaApi(
      page,
      [
        { name: 'Latte', currentStock: 1 },
        { name: 'Pasta', tracking: 'level', level: 3 },
      ],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini');
    // Ne resta un pezzo: è poco, e nell'elenco c'è la pillola del livello.
    await expect(groupButton(page, /^latte/)).toContainText('Poco');
    await expect(groupButton(page, /^pasta/)).not.toContainText(/Poco|Terminato/);
    const latte = page.getByRole('region', { name: 'latte', exact: true });
    await expect(latte).toContainText('In dispensa: 1 pezzo · poco');
    await expect(latte).not.toContainText('ti serve');
    // La pasta non è collegata: lo dice, e dice come si collega.
    await groupButton(page, /^pasta/).click();
    const pasta = page.getByRole('region', { name: 'pasta', exact: true });
    await expect(pasta).toContainText('Non ancora in dispensa');
  });

  test('in dispensa conta anche le altre marche del prodotto collegato', async ({ page }) => {
    await mockVolantiniApi(page);
    await mockDispensaApi(
      page,
      [
        // Collegato il latte che è finito, ma c'è l'altra marca: stesso nome, stessa sezione.
        { name: 'Latte', brand: 'Parmalat', currentStock: 0 },
        { name: 'Latte', brand: 'Granarolo', currentStock: 3 },
      ],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini');
    const latte = page.getByRole('region', { name: 'latte', exact: true });
    await expect(latte).toContainText('In dispensa: 3 pezzi (2 marche)');
    await expect(latte).not.toContainText('ti serve');
    await expect(groupButton(page, /^latte/)).not.toContainText('ti serve');
  });

  test('in dispensa somma le marche nell’unità del prodotto, con le sue soglie', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await mockDispensaApi(
      page,
      [
        { name: 'Latte', brand: 'Granarolo', packageQty: 1, unit: 'Litro', currentStock: 3 },
        { name: 'Latte', brand: 'Parmalat', packageQty: 0.5, unit: 'Litro', currentStock: 1 },
      ],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
      { groups: [{ name: 'Latte', countUnit: 'l', lowBelow: 2, fullFrom: 5 }] },
    );
    await page.goto('/volantini');
    const latte = page.getByRole('region', { name: 'latte', exact: true });
    await expect(latte).toContainText('In dispensa: 4 pezzi · 3,5 litri · medio (2 marche)');
    await expect(latte).not.toContainText('ti serve');
  });

  test('un prodotto a occhio dice il livello', async ({ page }) => {
    await mockVolantiniApi(page);
    await mockDispensaApi(
      page,
      [{ name: 'Latte', tracking: 'level', level: 3 }],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini');
    const latte = page.getByRole('region', { name: 'latte', exact: true });
    await expect(latte).toContainText('In dispensa: tanto');
    await expect(groupButton(page, /^latte/)).not.toContainText('ti serve');
  });

  test('a sinistra un gruppo per regola col numero di offerte', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(page.getByRole('navigation', { name: 'Prodotti' }).getByRole('button')).toHaveText(
      [/^latte\s*Spesa\s*1 offerta$/, /^pasta\s*Spesa\s*1 offerta$/],
    );
    await expect(groupButton(page, /^latte/)).toHaveAttribute('aria-current', 'true');
    await expect(offer(page, 'Latte intero 1 l')).toContainText('1,19 €');
    await expect(offer(page, 'Pasta penne')).toHaveCount(0);
    await groupButton(page, /^pasta/).click();
    await expect(groupButton(page, /^pasta/)).toHaveAttribute('aria-current', 'true');
    await expect(offer(page, 'Pasta penne')).toContainText('0,89 €');
    await expect(offer(page, 'Latte intero 1 l')).toHaveCount(0);
    await expect(page).toHaveURL(/gruppo=ricerca(%3A|:)pasta/);
    // Ricaricando resta quello scelto.
    await page.reload();
    await expect(groupButton(page, /^pasta/)).toHaveAttribute('aria-current', 'true');
    await expect(offer(page, 'Pasta penne')).toBeVisible();
  });

  test("il nome del volantino sta sotto l'insegna, più piccolo", async ({ page }) => {
    const [conad, lidl] = SEARCH.flyers;
    if (!conad || !lidl) throw new Error('il mock ha due volantini');
    await mockVolantiniApi(page, {
      search: { ...SEARCH, flyers: [{ ...conad, title: 'Buone Feste' }, lidl] },
    });
    await page.goto('/volantini');
    const shop = offer(page, 'Latte intero 1 l').getByRole('cell').nth(1);
    await expect(shop).toContainText('Conad');
    await expect(shop).toContainText('Buone Feste');
    await expect(page.getByRole('columnheader', { name: 'Volantino' })).toHaveCount(0);
    const size = (l: Locator) => l.evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
    expect(await size(shop.getByText('Buone Feste'))).toBeLessThan(
      await size(shop.getByText('Conad', { exact: true })),
    );
  });

  test('un gruppo scelto che sparisce col filtro: si vede il primo', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page
      .getByRole('group', { name: 'Raggruppa per' })
      .getByRole('button', { name: 'Negozio' })
      .click();
    await groupButton(page, /^Lidl/).click();
    await expect(offer(page, 'Pasta penne')).toBeVisible();
    await page.getByPlaceholder('Filtra per nome').fill('latte');
    await expect(groupButton(page, /^Lidl/)).toHaveCount(0);
    await expect(groupButton(page, /^Conad/)).toHaveAttribute('aria-current', 'true');
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
  });

  test("sul telefono prima l'elenco, poi le offerte; indietro torna all'elenco", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const latte = page.getByText('Latte intero 1 l', { exact: true });
    await expect(groupButton(page, /^latte/)).toBeVisible();
    await expect(latte).toHaveCount(0);
    await groupButton(page, /^latte/).click();
    await expect(latte).toBeVisible();
    await expect(groupButton(page, /^latte/)).toHaveCount(0);
    await page.goBack();
    await expect(groupButton(page, /^latte/)).toBeVisible();
    await expect(page).toHaveURL(/\/volantini$/);
    await expect(groupButton(page, /^latte/)).toBeInViewport();
    await groupButton(page, /^latte/).click();
    await page.getByRole('button', { name: 'Torna ai prodotti' }).click();
    await expect(groupButton(page, /^latte/)).toBeFocused();
    await expect(groupButton(page, /^latte/)).toBeInViewport();
    await expect(page).toHaveURL(/\/volantini$/);
  });

  test('sul telefono, aprendo un gruppo, le sue offerte sono sullo schermo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    await groupButton(page, /^pasta/).scrollIntoViewIfNeeded();
    await groupButton(page, /^pasta/).click();
    const title = page.getByRole('heading', { name: 'pasta' });
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
  });

  test('sul telefono, aperto da un link a un gruppo, «Prodotti» resta nella pagina', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini?gruppo=ricerca%3Alatte');
    await expect(page.getByText('Latte intero 1 l', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Torna ai prodotti' }).click();
    await expect(groupButton(page, /^latte/)).toBeVisible();
    await expect(page).toHaveURL(/\/volantini$/);
  });

  test('sul telefono, filtrando con un gruppo aperto, il fuoco resta nel filtro', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page
      .getByRole('group', { name: 'Raggruppa per' })
      .getByRole('button', { name: 'Negozio' })
      .click();
    await groupButton(page, /^Conad/).click();
    await expect(page.getByRole('button', { name: 'Torna ai negozi' })).toBeVisible();
    const filter = page.getByRole('textbox', { name: 'Filtra per nome' });
    await filter.click();
    await filter.pressSequentially('zzz');
    await expect(page.getByRole('button', { name: 'Torna ai negozi' })).toHaveCount(0);
    for (let i = 0; i < 3; i++) await filter.press('Backspace');
    // Il gruppo dell'indirizzo torna, ma il fuoco resta dove si scrive.
    await expect(page.getByRole('button', { name: 'Torna ai negozi' })).toBeVisible();
    await expect(filter).toBeFocused();
  });

  test("sul telefono un gruppo che non c'è più mostra l'elenco", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini?gruppo=ricerca%3Anulla');
    await expect(groupButton(page, /^latte/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Torna ai prodotti' })).toHaveCount(0);
  });

  test('a 360 px il dettaglio con le quantità non scorre di lato', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    await groupButton(page, /^latte/).click();
    const add = page.getByRole('button', { name: /^Aggiungi .+ da / });
    await expect(add.first()).toBeVisible();
    while ((await add.count()) > 0) await add.first().click();
    await expect(page.getByRole('combobox', { name: /^Quantità di/ })).toHaveCount(3);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBe(0);
  });

  test('il titolo del volantino apre il volantino a quella pagina, senza un "Apri" a parte', async ({
    page,
  }) => {
    const [conad, lidl] = SEARCH.flyers;
    if (!conad || !lidl) throw new Error('il mock ha due volantini');
    await mockVolantiniApi(page, {
      search: { ...SEARCH, flyers: [{ ...conad, title: 'Buone Feste' }, lidl] },
    });
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    const link = row.getByRole('link', { name: 'Buone Feste, volantino Conad a pagina 12' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', /flyerPage=12/);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(row.getByRole('link')).toHaveCount(1);
    await expect(row.getByText('Apri', { exact: true })).toHaveCount(0);
    // Raggruppando per negozio il titolo sta da solo, ed è sempre il link.
    await page
      .getByRole('group', { name: 'Raggruppa per' })
      .getByRole('button', { name: 'Negozio' })
      .click();
    await groupButton(page, /^Conad/).click();
    await expect(
      offer(page, 'Latte intero 1 l').getByRole('link', {
        name: 'Buone Feste, volantino Conad a pagina 12',
      }),
    ).toBeVisible();
    await expect(offer(page, 'Latte intero 1 l').getByText('Apri', { exact: true })).toHaveCount(0);
  });

  test('sul telefono il titolo del volantino è il link, senza "Apri"', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const [conad, lidl] = SEARCH.flyers;
    if (!conad || !lidl) throw new Error('il mock ha due volantini');
    await mockVolantiniApi(page, {
      search: { ...SEARCH, flyers: [{ ...conad, title: 'Buone Feste' }, lidl] },
    });
    await page.goto('/volantini');
    await groupButton(page, /^latte/).click();
    const offers = page.getByRole('tabpanel').getByRole('region');
    await expect(
      offers.getByRole('link', { name: 'Buone Feste, volantino Conad a pagina 12' }),
    ).toBeVisible();
    await expect(offers.getByText('Apri', { exact: true })).toHaveCount(0);
  });

  test('senza titolo del volantino, "Apri" apre il volantino a quella pagina', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    const link = row.getByRole('link', { name: 'Apri il volantino Conad a pagina 12' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', /flyerPage=12/);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(row).not.toContainText('pag. 12');
  });

  test('non conta tra i letti un volantino letto senza prodotti', async ({ page }) => {
    const empty = { ...CONAD, status: 'downloaded', productCount: 0 } as const;
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [LIDL, empty] } });
    await page.goto('/volantini');
    await expect(page.getByText('Offerte di 1 volantino della spesa già letto.')).toBeVisible();
  });

  test('mentre la prima ricerca non risponde, il menu Negozi non dice che non ce ne sono', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route('**/api/volantini/search', async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/volantini');
    await page.getByRole('button', { name: /^Negozi / }).click();
    await expect(page.getByRole('dialog').getByText('Cerco le offerte…')).toBeVisible();
    await expect(page.getByText('Nessun negozio con offerte.')).toHaveCount(0);
    answer();
    await expect(page.getByRole('checkbox', { name: 'Conad' })).toBeVisible();
  });

  test('dice quanti volantini sono letti e quanti mancano', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(page.getByText('Offerte di 1 volantino della spesa già letto.')).toBeVisible();
    await page.getByRole('button', { name: '1 ancora da leggere' }).click();
    await expect(tab(page, 'Volantini')).toHaveAttribute('aria-selected', 'true');
  });

  test('senza volantini letti lo dice', async ({ page }) => {
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [CONAD] } });
    await page.goto('/volantini');
    await expect(page.getByText('Nessun volantino ancora letto per questi negozi')).toBeVisible();
  });

  test('con elenco insegne in preparazione la ricerca dice perché non parte', async ({ page }) => {
    await mockVolantiniApi(page, {
      catalog: { status: { building: true, count: 0, updatedAt: null }, retailers: [] },
    });
    await page.goto('/volantini');
    await expect(page.getByText('Elenco delle insegne in preparazione')).toBeVisible();
  });

  test('quando un volantino finisce di leggersi la ricerca si ripete da sola', async ({ page }) => {
    const [, lidl] = SEARCH.flyers;
    if (!lidl) throw new Error('il mock ha due volantini');
    const read = { ...CONAD, status: 'downloaded' as const, pagesRead: 30, pagesTotal: 30 };
    const mock = await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [LIDL, CONAD] },
        { ...FLYERS, flyers: [LIDL, read] },
      ],
      holdFlyersUntilSearched: true,
      search: [{ flyers: [lidl], notDownloaded: 1 }, SEARCH],
    });
    await page.goto('/volantini');
    await expect(groupButton(page, /^pasta/)).toHaveAccessibleName('pasta Spesa 1 offerta');
    await expect(groupButton(page, /^latte/)).toHaveAccessibleName('latte Spesa 0 offerte');
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible({ timeout: 10_000 });
    await expect(groupButton(page, /^latte/)).toHaveAccessibleName('latte Spesa 1 offerta');
    // Una ricerca sola in più, non due (la ripetizione e la ricerca automatica insieme).
    await page.waitForTimeout(1_000);
    expect(mock.posts.filter((p) => p.path === '/api/volantini/search')).toHaveLength(2);
  });

  test("aggiunge un'offerta alla lista della spesa", async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await offer(page, 'Latte intero 1 l')
      .getByRole('button', { name: /^Aggiungi Latte intero 1 l/ })
      .click();

    await expect(
      offer(page, 'Latte intero 1 l').getByRole('combobox', {
        name: 'Quantità di Latte intero 1 l da Conad',
      }),
    ).toHaveText(/^1▼?$/);
    await expect(tab(page, 'Lista della spesa')).toContainText('1');
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/shopping-list');
    const { items } = (put?.body ?? { items: [] }) as {
      items: { productName: string; page?: number }[];
    };
    expect(items).toMatchObject([{ productName: 'Latte intero 1 l', page: 12, quantity: 1 }]);
  });

  test('una regola con esclusione: descrizione, anteprima, salvataggio e ricerca', async ({
    page,
  }) => {
    const [, lidl] = SEARCH.flyers;
    if (!lidl) throw new Error('il mock ha due volantini');
    const three = {
      flyers: [
        {
          ...lidl,
          products: [1, 2, 3].map((n) => ({
            name: `Pasta ${n}`,
            imageUrl: null,
            price: 1,
            query: 'pasta',
          })),
        },
      ],
      notDownloaded: 0,
    };
    const mock = await mockVolantiniApi(page, {
      searchFor: (body) => (body.products[0]?.expression === 'pasta -barilla' ? three : null),
    });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica pasta' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «pasta»' });
    await excludeWord(editor, 'barilla');
    await expect(editor.getByText('trova pasta; esclude barilla')).toBeVisible();
    await expect(editor.getByText('trova 3 offerte')).toBeVisible();
    await editor.getByRole('button', { name: 'Salva' }).click();

    await expect(editor).toBeHidden();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const saved = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { products: unknown[] }[];
    };
    expect(saved.presets[0]?.products).toEqual([
      { name: 'latte' },
      { name: 'pasta', expression: 'pasta -barilla' },
    ]);
    // La ricerca la fanno le Offerte.
    await page.getByRole('link', { name: 'Torna a Volantini' }).click();
    await expect
      .poll(() =>
        mock.posts.some(
          (p) =>
            p.path === '/api/volantini/search' &&
            JSON.stringify(p.body).includes('"expression":"pasta -barilla"') &&
            JSON.stringify(p.body).includes('"name":"latte"'),
        ),
      )
      .toBe(true);
  });

  test('una regola senza parole da cercare lo dice e non si salva', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica pasta' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «pasta»' });
    await excludeWord(editor, 'barilla');
    await editor.getByRole('button', { name: 'Togli «pasta»' }).click();
    await expect(
      editor.getByText('non trova niente: aggiungi almeno una parola da cercare'),
    ).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Salva' })).toBeDisabled();
  });

  test('rinominare una regola non cambia cosa cerca', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    // "Cosa cercare" parte dal nome: rinominando, la ricerca resta quella.
    await expect(block(editor, 'latte')).toBeVisible();
    await editor.getByLabel('Nome').fill('Latte fresco');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const saved = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { products: unknown[] }[];
    };
    expect(saved.presets[0]?.products).toEqual([
      { name: 'Latte fresco', expression: 'latte' },
      { name: 'pasta' },
    ]);
  });

  test('una regola non si rinomina con il nome di un altro prodotto', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await editor.getByLabel('Nome').fill('PASTA');
    await expect(editor.getByText("C'è già un prodotto con questo nome")).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Salva' })).toBeDisabled();
  });

  test("con il nome vuoto l'anteprima cerca lo stesso quello che c'è da cercare", async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await editor.getByLabel('Nome').fill('');
    // Il server toglie le regole senza nome: l'anteprima direbbe sempre 0.
    await expect
      .poll(() => {
        const previews = mock.posts.filter((p) => p.path === '/api/volantini/search');
        const body = previews.at(-1)?.body as { products: { name: string }[] } | undefined;
        return body?.products.length === 1 ? body.products[0]?.name : null;
      })
      .toBe('latte');
  });

  test('un prezzo massimo si scrive con la virgola', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await editor.getByLabel('Prezzo massimo').fill('1,5');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(productRow(page, 'latte')).toContainText('fino a 1,50 €');
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const saved = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { products: unknown[] }[];
    };
    expect(saved.presets[0]?.products).toEqual([
      { name: 'latte', maxPrice: 1.5 },
      { name: 'pasta' },
    ]);
  });

  test('un nome di prodotto già usato non si aggiunge', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('Làtte');
    await expect(dialog.getByText("C'è già un prodotto con questo nome")).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Aggiungi', exact: true })).toBeDisabled();
    await page.waitForTimeout(500);
    expect(mock.puts).toHaveLength(0);
  });

  test('una ricerca non riuscita lo dice e si riprova', async ({ page }) => {
    await mockVolantiniApi(page);
    let fail = true;
    await page.route('**/api/volantini/search', (route) =>
      fail ? route.fulfill({ status: 500, headers: CORS, body: '{}' }) : route.fallback(),
    );
    await page.goto('/volantini');
    await expect(page.getByText(/La ricerca non è riuscita/)).toBeVisible();
    await expect(
      page.getByText('Nessuna offerta nei volantini letti di questi negozi.'),
    ).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: 'Riprova la ricerca' }).click();
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
    await expect(page.getByText(/La ricerca non è riuscita/)).toHaveCount(0);
  });

  test('prima della risposta non dice che non ci sono offerte', async ({ page }) => {
    await mockVolantiniApi(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/volantini/search', async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/volantini');
    await expect(page.getByText('Cerco le offerte…')).toBeVisible();
    await expect(
      page.getByText('Nessuna offerta nei volantini letti di questi negozi.'),
    ).toHaveCount(0);
    release();
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
  });

  test("un'offerta di un volantino scaduto è segnata e non si aggiunge", async ({ page }) => {
    const [conad, lidl] = SEARCH.flyers;
    if (!conad || !lidl) throw new Error('fixture');
    await mockVolantiniApi(page, {
      search: { ...SEARCH, flyers: [{ ...conad, validUntil: day(-2) }, lidl] },
    });
    await page.goto('/volantini');
    await expect(offer(page, 'Latte intero 1 l')).toContainText(/scaduta il \d\d\/\d\d/);
    // Non si può più comprare: aggiungerla aprirebbe subito la chiusura d'obbligo.
    await expect(
      offer(page, 'Latte intero 1 l').getByRole('button', { name: /Aggiungi/ }),
    ).toHaveCount(0);
    await groupButton(page, /^pasta/).click();
    await expect(offer(page, 'Pasta penne')).toBeVisible();
    await expect(offer(page, 'Pasta penne')).not.toContainText('scaduta');
    await expect(offer(page, 'Pasta penne').getByRole('button', { name: /Aggiungi/ })).toHaveCount(
      1,
    );
  });

  test('Invio nella ricerca dei negozi aggiunge il primo, senza chiudere', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: ['conad'] }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }).fill('lid');
    await dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }).press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Togli Lidl' })).toBeVisible();
    expect(mock.puts).toHaveLength(0);
  });

  test('filtri: nome, negozi, scadenza', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();

    await page.getByRole('textbox', { name: 'Filtra per nome' }).fill('penne');
    await expect(offer(page, 'Latte intero 1 l')).toBeHidden();
    await expect(groupButton(page, /^latte/)).toHaveAccessibleName('latte Spesa 0 offerte');
    await groupButton(page, /^pasta/).click();
    await expect(offer(page, 'Pasta penne')).toBeVisible();
    await page.getByRole('textbox', { name: 'Filtra per nome' }).fill('');
    await groupButton(page, /^latte/).click();

    const shops = page.getByRole('button', { name: /^Negozi\b/ });
    await expect(shops).toContainText('tutti');
    await shops.click();
    await page.getByRole('checkbox', { name: 'Conad', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Conad', exact: true })).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(shops).toContainText('1 su 2');
    await expect(offer(page, 'Latte intero 1 l')).toBeHidden();
    await shops.click();
    await page.getByRole('button', { name: 'Tutti', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(shops).toContainText('tutti');
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();

    await page.getByLabel('Valide almeno fino al').fill(day(8));
    await expect(offer(page, 'Latte intero 1 l')).toBeHidden();
    await expect(page.getByText('Nessuna offerta con questi filtri.').first()).toBeVisible();
  });

  test('la quantità si sceglie dal menu, con Altro… per di più', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    const label = 'Quantità di Latte intero 1 l da Conad';
    await row.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: '3', exact: true }).click();
    await expect.poll(() => lastItems(mock)[0]?.quantity).toBe(3);
    const menuHeight = (await row.getByRole('combobox', { name: label }).boundingBox())?.height;
    await row.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: 'Altro…' }).click();
    const field = row.getByRole('textbox', { name: label });
    await expect(field).toBeFocused();
    // Il campo prende il posto del menu senza cambiare altezza.
    expect((await field.boundingBox())?.height).toBe(menuHeight);
    await field.fill('1,5');
    await field.press('Enter');
    await expect.poll(() => lastItems(mock)[0]?.quantity).toBe(1.5);
    // Non è un intero da 1 a 5: resta il campo.
    await expect(field).toHaveValue('1,5');
  });

  test('una quantità sbagliata non si salva, Esc rimette quella di prima', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    const label = 'Quantità di Latte intero 1 l da Conad';
    await row.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: 'Altro…' }).click();
    const field = row.getByRole('textbox', { name: label });
    for (const wrong of ['0', 'abc', '10001']) {
      await field.fill(wrong);
      await field.press('Enter');
      await expect(field).toHaveAttribute('aria-invalid', 'true');
    }
    await field.press('Escape');
    // Torna la quantità salvata, 1: col menu.
    await expect(row.getByRole('combobox', { name: label })).toHaveText(/^1▼?$/);
    await row.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: '2', exact: true }).click();
    await expect.poll(() => lastItems(mock)[0]?.quantity).toBe(2);
    // Solo l'aggiunta e il 2: le quantità sbagliate non sono partite.
    expect(mock.puts.map((p) => (p.body as { items: ShoppingItem[] }).items[0]?.quantity)).toEqual([
      1, 2,
    ]);
  });

  test('salvata una quantità dal campo, Tab va avanti e il campo non si riprende il fuoco', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    const label = 'Quantità di Latte intero 1 l da Conad';
    await row.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: 'Altro…' }).click();
    const field = row.getByRole('textbox', { name: label });
    await field.fill('7');
    await field.press('Tab');
    await expect.poll(() => lastItems(mock)[0]?.quantity).toBe(7);
    await expect(
      row.getByRole('button', { name: 'Togli Latte intero 1 l da Conad dalla lista' }),
    ).toBeFocused();
    await page.waitForTimeout(100);
    await expect(field).not.toBeFocused();
  });

  test('tornando dal campo al menu il fuoco resta sulla quantità', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    const label = 'Quantità di Latte intero 1 l da Conad';
    const menu = row.getByRole('combobox', { name: label });
    const field = row.getByRole('textbox', { name: label });
    await menu.click();
    await page.getByRole('option', { name: 'Altro…' }).click();
    await field.fill('3');
    await field.press('Enter');
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole('option', { name: 'Altro…' }).click();
    await field.press('Escape');
    await expect(menu).toBeFocused();
  });

  test('la ✕ toglie dalla lista', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    await row.getByRole('button', { name: 'Togli Latte intero 1 l da Conad dalla lista' }).click();
    await expect(row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ })).toBeVisible();
    await expect.poll(() => lastItems(mock)).toEqual([]);
  });

  test('lo stesso prodotto in più negozi è una voce sola, col prezzo più basso segnato', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    const latte = await section(page, /^latte/);
    await expect(latte.getByRole('cell', { name: 'Latte intero 1 l', exact: true })).toHaveCount(1);
    const conad = latte.getByRole('row').filter({ hasText: '1,19 €' });
    await expect(conad).toContainText('Conad');
    await expect(conad).toContainText('il più basso');
    const lidl = latte.getByRole('row').filter({ hasText: '1,29 €' });
    await expect(lidl).toContainText('Lidl');
    await expect(lidl).not.toContainText('il più basso');
  });

  test('raggruppa per negozio: una sezione per insegna, senza la colonna del negozio', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    const by = page.getByRole('group', { name: 'Raggruppa per' });
    await by.getByRole('button', { name: 'Negozio' }).click();
    await expect(by.getByRole('button', { name: 'Negozio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const shops = page.getByRole('navigation', { name: 'Negozi' }).getByRole('button');
    await expect(shops).toHaveCount(2);
    await expect(shops.nth(0)).toHaveAccessibleName('Conad Spesa 2 offerte');
    await expect(shops.nth(1)).toHaveAccessibleName('Lidl Spesa 2 offerte');
    await expect(page.getByRole('columnheader', { name: 'Negozio' })).toHaveCount(0);
    await expect(await section(page, /^Lidl/)).toContainText('Pasta penne');
    // Dove lo stesso latte costa meno che nell'altra insegna.
    await expect(
      (await section(page, /^Conad/)).getByRole('row').filter({ hasText: 'Latte intero' }),
    ).toContainText('il più basso');
    await by.getByRole('button', { name: 'Prodotto' }).click();
    await expect(page.getByRole('navigation', { name: 'Prodotti' }).getByRole('button')).toHaveText(
      [/^latte/, /^pasta/],
    );
  });

  test('le intestazioni ordinano per prezzo, prezzo al kg o l e nome', async ({ page }) => {
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    const latte = await section(page, /^latte/);
    const order = async () =>
      // Le celle col nome del prodotto: il nome sta solo nella prima riga di ogni voce.
      (await latte.getByRole('cell').allInnerTexts()).flatMap((t) =>
        t.startsWith('Latte') ? (t.match(/Latte (intero|di capra)/)?.[0] ?? []) : [],
      );
    await expect(page.getByRole('columnheader', { name: 'Prezzo' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await expect.poll(order).toEqual(['Latte di capra', 'Latte intero']);
    await page.getByRole('button', { name: 'Al kg o l' }).click();
    await expect(page.getByRole('columnheader', { name: 'Al kg o l' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await expect(page.getByRole('columnheader', { name: 'Prezzo' })).toHaveAttribute(
      'aria-sort',
      'none',
    );
    // 1,19 €/l contro 1,98 €/l.
    await expect.poll(order).toEqual(['Latte intero', 'Latte di capra']);
    await page.getByRole('columnheader', { name: 'Prodotto' }).getByRole('button').click();
    await expect.poll(order).toEqual(['Latte di capra', 'Latte intero']);
  });

  test('raggruppamento e ordinamento si ricordano anche ricaricando la pagina', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    const by = page.getByRole('group', { name: 'Raggruppa per' });
    await by.getByRole('button', { name: 'Negozio' }).click();
    await page.getByRole('columnheader', { name: 'Prodotto' }).getByRole('button').click();
    await expect(page.getByRole('columnheader', { name: 'Prodotto' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await page.reload();
    await expect(by.getByRole('button', { name: 'Negozio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('columnheader', { name: 'Prodotto' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await expect(
      page.getByRole('navigation', { name: 'Negozi' }).getByRole('button').first(),
    ).toHaveAccessibleName(/^Conad/);
  });

  test('sul telefono le offerte sono righe compatte e si ordinano dal menu', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    await groupButton(page, /^latte/).click();
    await expect(page.getByText('Latte di capra 500 ml', { exact: true })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    const order = async () =>
      (await page.getByRole('tabpanel').locator('li > p').allInnerTexts()).filter((t) =>
        t.startsWith('Latte'),
      );
    await expect.poll(order).toEqual(['Latte di capra 500 ml', 'Latte intero 1 l']);
    await page.getByRole('combobox', { name: 'Ordina per' }).click();
    await page.getByRole('option', { name: 'Prezzo al kg o l' }).click();
    await expect.poll(order).toEqual(['Latte intero 1 l', 'Latte di capra 500 ml']);
    await expect(
      page.getByRole('link', { name: 'Apri il volantino Conad a pagina 12' }),
    ).toBeVisible();
  });

  test('un salvataggio fallito si vede', async ({ page }) => {
    await mockVolantiniApi(page, { failPuts: true });
    await page.goto('/volantini');
    await offer(page, 'Latte intero 1 l')
      .getByRole('button', { name: /^Aggiungi Latte intero 1 l/ })
      .click();
    await expect(page.getByText(/^Non salvato/)).toBeVisible();
  });

  test('sul computer la località si sceglie in una finestrella sotto «Sei qui»', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const trigger = page.getByRole('button', { name: /Sei qui/ });
    await trigger.click();
    const panel = page.getByRole('dialog', { name: 'Dove fai la spesa?' });
    await expect(panel.getByRole('combobox', { name: 'Città o CAP' })).toBeFocused();
    const box = await panel.boundingBox();
    const from = await trigger.boundingBox();
    expect(box?.width ?? 9999).toBeLessThanOrEqual(480);
    expect(Math.abs((box?.x ?? 0) - (from?.x ?? 999))).toBeLessThanOrEqual(24);
  });

  test('cambiare località salva e rifà la ricerca', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();

    await page.getByRole('button', { name: /Sei qui/ }).click();
    await page.getByRole('combobox', { name: 'Città o CAP' }).fill('bolo');
    await page.getByRole('option', { name: /Bologna/ }).click();

    await expect.poll(() => mock.puts.map((p) => p.path)).toContain('/api/volantini/settings');
    const settings = mock.puts.find((p) => p.path === '/api/volantini/settings');
    expect(settings?.body).toMatchObject({ place: BOLOGNA });
    await expect
      .poll(() =>
        mock.posts.some(
          (p) =>
            p.path === '/api/volantini/search' &&
            (p.body as { place: { name: string } }).place.name === 'Bologna',
        ),
      )
      .toBe(true);
  });

  test('senza preset propone di crearne uno o di importare', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: [] } });
    await page.goto('/volantini');
    await expect(page.getByRole('link', { name: 'Crea il primo preset' })).toHaveAttribute(
      'href',
      '/volantini/preset',
    );
    await expect(
      page.getByRole('link', { name: 'Importa i dati di dove-conviene' }),
    ).toHaveAttribute('href', '/volantini/importa');
  });

  test('il menu del preset ha il tema di Volantini', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini');
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    const list = page.getByRole('listbox');
    await expect(list).toBeVisible();
    const app = await list.evaluate((el) => getComputedStyle(el).getPropertyValue('--app'));
    // Il corallo di Volantini (themes.css): primary è uguale in tutte le app, il tema sta in --app.
    expect(app.trim().toLowerCase()).toBe('#fb7185');
  });

  test('crea un preset', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Nuovo preset' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nuovo preset' });
    await dialog.getByLabel('Nome').fill('Frutta');
    await dialog.getByRole('button', { name: 'Crea' }).click();

    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.puts.map((p) => p.path)).toContain('/api/volantini/presets');
    const presets = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { id: string; name: string; retailers: string[]; products: unknown[] }[];
    };
    const frutta = presets.presets.find((p) => p.name === 'Frutta');
    expect(frutta).toMatchObject({ retailers: [], products: [] });
    // Non c'è più un preset attivo da salvare: si cerca in tutti.
    expect(mock.puts.map((p) => p.path)).not.toContain('/api/volantini/settings');
    // Il preset nuovo non ha negozi: il fuoco va dove si scelgono.
    await expect(
      page
        .getByRole('region', { name: 'Frutta', exact: true })
        .getByRole('button', { name: 'Aggiungi negozi' }),
    ).toBeFocused();
  });

  test('i negozi suggeriti sono solo negozi, anche cercando', async ({ page }) => {
    const superstore = { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' };
    const shop = (name: string, slug: string, kind: 'store' | 'brand') => ({
      name,
      slug,
      imageUrl: `https://img.test/${slug}.png`,
      category: superstore,
      kind,
    });
    const mock = await mockVolantiniApi(page, {
      catalog: {
        retailers: [shop('Conad', 'conad', 'store'), shop('Barilla', 'barilla', 'brand')],
      },
    });
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: [] }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await expect(dialog.getByRole('button', { name: /Conad/ })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Barilla/ })).toHaveCount(0);
    await dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }).fill('bari');
    await expect(dialog.getByText('Trovati: 0')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Barilla/ })).toHaveCount(0);
  });

  test("l'elenco delle insegne si aggiorna dalla scelta dei negozi", async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await expect(dialog.getByText(/^2 insegne, aggiornate il/)).toBeVisible();
    await dialog.getByRole('button', { name: "Aggiorna l'elenco delle insegne" }).click();
    await expect
      .poll(() => mock.posts.some((p) => p.path === '/api/volantini/retailers/update'))
      .toBe(true);
  });

  test('duplica un preset dal suo riquadro come "Copia di Spesa"', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    await card.getByRole('button', { name: 'Duplica' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Copia di Spesa', exact: true })).toBeVisible();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    if (!put) throw new Error('manca il salvataggio dei preset');
    const { presets } = put.body as { presets: { name: string; retailers: string[] }[] };
    expect(presets.map((p) => p.name).sort()).toEqual(['Copia di Spesa', 'Spesa']);
    expect(presets.find((p) => p.name === 'Copia di Spesa')?.retailers).toEqual(['conad', 'lidl']);
  });

  test('elimina un preset dal suo riquadro, solo dopo la conferma', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    const remove = card.getByRole('button', { name: 'Elimina' });

    // «No» non tocca niente e riporta il fuoco su Elimina.
    await remove.click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Spesa»?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(confirm).toBeHidden();
    await expect(remove).toBeFocused();
    expect(mock.puts).toHaveLength(0);

    await remove.click();
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    expect(put?.body).toEqual({ presets: [] });
    // Il riquadro non c'è più: il fuoco va sul pulsante per crearne uno.
    await expect(page.getByRole('button', { name: 'Crea il primo preset' })).toBeFocused();
    // E un avviso dice che è fatto.
    await expect(page.getByText('Eliminato «Spesa».')).toBeVisible();
  });

  test('un doppio clic su «Sì, elimina» di un preset dà un avviso solo', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    const card = page.getByRole('region', { name: 'Spesa', exact: true });
    await card.getByRole('button', { name: 'Elimina' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sì, elimina' }).dblclick();
    await expect(page.getByText('Eliminato «Spesa».')).toHaveCount(1);
    await page.waitForTimeout(500);
    await expect(page.getByText('Eliminato «Spesa».')).toHaveCount(1);
  });

  test('la lista ha uno scontrino per negozio con quanto resta da spendere', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: LISTA } });
    await page.goto('/volantini?scheda=lista');
    await expect(tab(page, 'Lista della spesa')).toHaveAttribute('aria-selected', 'true');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    const lidl = page.getByRole('region', { name: 'Lista Lidl' });
    await expect(conad).toContainText('1 da prendere su 2');
    await expect(conad).toContainText(/Da spendere.*1,19 €/);
    await expect(lidl).toContainText('fino al');
    await conad.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/shopping-list');
    expect(put?.body).toEqual({ items: [{ ...LATTE, purchased: true }, PANE, PASTA] });
  });

  test('nella lista il titolo del volantino apre la pagina del prodotto', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { shoppingList: [{ ...LATTE, flyerTitle: 'Buone Feste', page: 12 }] },
    });
    await page.goto('/volantini?scheda=lista');
    const latte = page
      .getByRole('region', { name: 'Lista Conad' })
      .getByRole('listitem')
      .filter({ hasText: 'Latte intero 1 l' });
    const link = latte.getByRole('link', { name: 'Buone Feste, volantino Conad a pagina 12' });
    await expect(link).toHaveAttribute('href', /flyerPage=12/);
    await expect(latte.getByText('Apri', { exact: true })).toHaveCount(0);
  });

  test('lo scontrino conta la quantità', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { shoppingList: [{ ...LATTE, quantity: 2 }, PANE, PASTA] },
    });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await expect(conad.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' })).toContainText(
      '2 ×',
    );
    await expect(conad).toContainText(/Da spendere.*2,38 €/);
    await expect(conad.getByRole('listitem').filter({ hasText: 'Pane' })).not.toContainText('×');
  });

  test('Ho fatto la spesa parte con la quantità della lista', async ({ page }) => {
    // Già spuntato in negozio: la riga della chiusura parte aperta.
    await mockVolantiniApi(page, {
      state: { shoppingList: [{ ...LATTE, quantity: 2.5, purchased: true }] },
    });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await expect(dialog.getByLabel('Quantità di Latte intero 1 l')).toHaveValue('2,5');
  });

  test('toglie quelli presi', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: LISTA } });
    await page.goto('/volantini?scheda=lista');
    await expect(page.getByRole('button', { name: 'Togli gli scaduti' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Togli quelli presi' }).click();
    await expect.poll(() => mock.puts.length).toBe(1);
    expect(mock.puts[0]?.body).toEqual({ items: [LATTE, PASTA] });
  });

  test('lista vuota: rimanda alle offerte', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [] } });
    await page.goto('/volantini?scheda=lista');
    await expect(page.getByText('La lista è vuota')).toBeVisible();
    await page.getByRole('button', { name: 'Vai alle offerte' }).click();
    await expect(tab(page, 'Offerte')).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/\/volantini$/);
    expect(mock.puts).toHaveLength(0);
  });

  test('ho fatto la spesa: le voci prese diventano acquisti, le altre valide restano', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [LATTE, PANE, PASTA] } });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await conad.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    // Il pane era già spuntato in negozio: si parte da lì.
    await expect(dialog.getByRole('checkbox', { name: 'Preso: Pane' })).toBeChecked();
    await dialog.getByRole('checkbox', { name: 'Preso: Pane' }).click();
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByLabel('Quantità di Latte intero 1 l').fill('2');
    await dialog.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('1,10');
    await expect(dialog).toContainText('2,20 €');
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    // Poi chiede se metterli in dispensa: qui no.
    await page
      .getByRole('dialog', { name: 'Metti in dispensa' })
      .getByRole('button', { name: 'Salta' })
      .click();
    const close = mock.posts.find((p) => p.path === '/api/volantini/purchases/close')?.body as {
      purchases: Record<string, unknown>[];
      shoppingList: unknown[];
    };
    expect(close.purchases).toHaveLength(1);
    expect(close.purchases[0]).toMatchObject({
      productName: 'Latte intero 1 l',
      retailerName: 'Conad',
      quantity: 2,
      paidPrice: 1.1,
      flyerPrice: 1.19,
      day: day(0),
    });
    expect(close.shoppingList).toEqual([PANE, PASTA]);
    await expect(conad).not.toContainText('Latte intero 1 l');
    await expect(conad).toContainText('Pane');
    // La lista nuova l'ha già salvata la chiusura: nessun PUT in più.
    expect(mock.puts).toHaveLength(0);
  });

  test('dopo la spesa, «Metti in dispensa»: il prodotto collegato, uno nuovo, i pezzi', async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      state: {
        shoppingList: [
          { ...LATTE, query: 'latte' },
          { ...PANE, query: 'pane' },
        ],
      },
    });
    const dispensa = await mockDispensaApi(
      page,
      [
        { name: 'Latte', currentStock: 1 },
        { name: 'Detersivo', tracking: 'level', level: 1 },
      ],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const close = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await close.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await close.getByLabel('Quantità di Latte intero 1 l').fill('2');
    await close.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('1,10');
    await close.getByRole('button', { name: 'Registra la spesa' }).click();

    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    // Il latte è collegato alla voce Latte: parte da lì.
    await expect(stock.getByRole('combobox', { name: 'Dove va «Latte intero 1 l»' })).toContainText(
      'Latte',
    );
    await expect(stock.getByText('+2 pezzi')).toBeVisible();
    // Il pane no: si sceglie una voce nuova col nome del prodotto del preset.
    const bread = stock.getByRole('combobox', { name: 'Dove va «Pane»' });
    await expect(bread).toContainText('Non metterlo');
    await bread.click();
    await page.getByRole('option', { name: 'Nuovo prodotto «pane»' }).click();
    await expect(stock.getByText('prodotto nuovo, +1 pezzo')).toBeVisible();
    await stock.getByRole('button', { name: 'Metti in dispensa' }).click();

    await expect(stock).toBeHidden();
    expect(dispensa.stockIns).toHaveLength(1);
    // Il latte va nella sua prima confezione (la singola); l'insegna dello scontrino viaggia
    // col carico.
    const singola = dispensa.products.find((p) => p.id === DISPENSA_FIRST)?.packs[0]?.id;
    expect(dispensa.stockIns[0]?.items).toEqual([
      {
        productKey: 'latte',
        target: { productId: DISPENSA_FIRST, packId: singola },
        quantity: 2,
      },
      { productKey: 'pane', target: { newName: 'pane' }, quantity: 1 },
    ]);
    expect(dispensa.stockIns[0]?.store).toEqual({ name: 'Conad', retailerSlug: 'conad' });
    await expect(page.getByText('In dispensa: 2 prodotti aggiornati.')).toBeVisible();
  });

  test('«Metti in dispensa» con le confezioni: parte da quella ricordata, 2 pacchi da 6 sono 12 pezzi', async ({
    page,
  }) => {
    const SIX = '00000000-0000-4000-8000-0000000009a6';
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...LATTE, query: 'latte' }] } });
    const dispensa = await mockDispensaApi(
      page,
      [
        {
          name: 'Latte',
          brand: 'Granarolo',
          packageQty: 1,
          unit: 'Litro',
          packs: [
            { id: '00000000-0000-4000-8000-0000000009a1', pieces: 1, price: 1.2 },
            { id: SIX, pieces: 6, price: 6 },
          ],
        },
      ],
      [{ productKey: 'latte', productId: DISPENSA_FIRST, packId: SIX }],
    );
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const close = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await close.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await close.getByLabel('Quantità di Latte intero 1 l').fill('2');
    await close.getByRole('button', { name: 'Registra la spesa' }).click();

    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    const where = stock.getByRole('combobox', { name: 'Dove va «Latte intero 1 l»' });
    await expect(where).toContainText('Granarolo Latte · 1 Litro · Pacco da 6');
    await expect(stock.getByText('+12 pezzi')).toBeVisible();
    // Una voce per confezione, dalla più piccola.
    await where.click();
    await expect(page.getByRole('option', { name: /^Granarolo Latte/ })).toHaveText([
      'Granarolo Latte · 1 Litro · Singola',
      'Granarolo Latte · 1 Litro · Pacco da 6',
    ]);
    await page.getByRole('option', { name: 'Granarolo Latte · 1 Litro · Singola' }).click();
    await expect(stock.getByText('+2 pezzi')).toBeVisible();
    await where.click();
    await page.getByRole('option', { name: 'Granarolo Latte · 1 Litro · Pacco da 6' }).click();
    await stock.getByRole('button', { name: 'Metti in dispensa' }).click();

    await expect(stock).toBeHidden();
    expect(dispensa.stockIns[0]?.items).toEqual([
      { productKey: 'latte', target: { productId: DISPENSA_FIRST, packId: SIX }, quantity: 2 },
    ]);
  });

  test('«Metti in dispensa» non si chiude per sbaglio', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...PANE, query: 'pane' }] } });
    // Nessuna voce col nome del pane: si parte da «Non metterlo».
    await mockDispensaApi(page, [{ name: 'Burro' }]);
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    await expect(stock.getByRole('combobox', { name: 'Dove va «Pane»' })).toBeVisible();
    // Il fuoco non parte da «Salta»: un Invio non butta via il passo.
    await expect(stock.getByRole('button', { name: 'Salta' })).not.toBeFocused();
    await expect(stock).toBeFocused();
    // Niente di scelto: la conferma è spenta ma raggiungibile.
    const confirm = stock.getByRole('button', { name: 'Metti in dispensa' });
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await expect(confirm).toHaveCSS('opacity', '0.5');
    // Un clic fuori non la chiude.
    await page.mouse.click(5, 5);
    await expect(stock).toBeVisible();
  });

  test('«Metti in dispensa» tiene le scelte se intanto la lista cambia', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { shoppingList: [{ ...PANE, query: 'pane' }] },
    });
    await mockDispensaApi(page);
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    const bread = stock.getByRole('combobox', { name: 'Dove va «Pane»' });
    await bread.click();
    await page.getByRole('option', { name: 'Nuovo prodotto «pane»' }).click();
    // La lista era vuota; un'altra scheda ci aggiunge la pasta.
    mock.state.shoppingList = [PASTA];
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(
      page.getByRole('region', { name: 'Lista Lidl', includeHidden: true }),
    ).toBeAttached();
    await expect(bread).toContainText('Nuovo prodotto «pane»');
  });

  test('«Metti in dispensa»: il prodotto con lo stesso nome, senza doppioni', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...PANE, query: 'pane' }] } });
    await mockDispensaApi(page, [{ name: 'Pane' }]);
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    const bread = stock.getByRole('combobox', { name: 'Dove va «Pane»' });
    // Mai collegato, ma c'è una voce Pane: parte da lì, e non ne offre un'altra uguale.
    await expect(bread).toContainText('Pane');
    await expect(bread).toHaveAccessibleDescription('+1 pezzo');
    await bread.click();
    await expect(page.getByRole('option')).toHaveText(['Non metterlo', 'Pane']);
  });

  test('«Metti in dispensa» chiama le voci con marca e confezione', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...PANE, query: 'pane' }] } });
    await mockDispensaApi(page, [
      { name: 'Detergente piatti', brand: 'Svelto', packageQty: 3, unit: 'Litro' },
      { name: 'Detergente piatti', brand: 'Dexal', packageQty: 1, unit: 'Litro' },
    ]);
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    await stock.getByRole('combobox', { name: 'Dove va «Pane»' }).click();
    // Due voci con lo stesso nome si distinguono da marca e confezione, in ordine.
    await expect(page.getByRole('option')).toHaveText([
      'Non metterlo',
      'Dexal Detergente piatti · 1 Litro',
      'Svelto Detergente piatti · 3 Litro',
      'Nuovo prodotto «pane»',
    ]);
  });

  test('«Metti in dispensa»: un prodotto cancellato altrove si sceglie di nuovo', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...LATTE, query: 'latte' }] } });
    const dispensa = await mockDispensaApi(
      page,
      [{ name: 'Latte' }],
      [{ productKey: 'latte', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    const milk = stock.getByRole('combobox', { name: 'Dove va «Latte intero 1 l»' });
    await expect(milk).toContainText('Latte');
    // Intanto la voce Latte si cancella dalla Dispensa, in un'altra scheda.
    dispensa.products = [];
    await stock.getByRole('button', { name: 'Metti in dispensa' }).click();
    await expect(stock.getByRole('alert')).toContainText(
      'Non c’è più il prodotto scelto per «Latte intero 1 l»: scegli di nuovo dove va.',
    );
    await expect(milk).toContainText('Non metterlo');
    await expect(stock).toBeVisible();
  });

  test('«Salta» chiude senza mettere niente in dispensa', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [{ ...PANE, query: 'pane' }] } });
    const dispensa = await mockDispensaApi(
      page,
      [{ name: 'Pane' }],
      [{ productKey: 'pane', productId: DISPENSA_FIRST }],
    );
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    await page.getByRole('button', { name: 'Registra la spesa' }).click();
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    await expect(stock.getByText('+1 pezzo')).toBeVisible();
    await stock.getByRole('button', { name: 'Salta' }).click();
    await expect(stock).toBeHidden();
    // La lista ora è vuota, e la finestra si è aperta e chiusa lo stesso.
    await expect(page.getByText('La lista è vuota')).toBeVisible();
    expect(dispensa.stockIns).toHaveLength(0);
  });

  test('quantità e prezzo sbagliati bloccano la conferma', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    const qty = dialog.getByLabel('Quantità di Latte intero 1 l');
    await qty.fill('0');
    await expect(qty).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByRole('button', { name: 'Registra la spesa' })).toBeDisabled();
    await qty.fill('0,5');
    await dialog.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('abc');
    await expect(dialog.getByRole('button', { name: 'Registra la spesa' })).toBeDisabled();
    await dialog.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('1.5');
    await expect(dialog.getByRole('button', { name: 'Registra la spesa' })).toBeEnabled();
  });

  test('il prezzo si scrive anche con €, zero è un omaggio, il totale arrotonda come lo scontrino', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [LATTE, PANE] } });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByLabel('Quantità di Latte intero 1 l').fill('1,5');
    await dialog.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('0,85 €');
    await dialog.getByLabel('Prezzo a pezzo di Pane').fill('0');
    // 1,5 × 0,85 = 1,275: sullo scontrino 1,28; il pane in omaggio non conta.
    await expect(dialog).toContainText('1,28 €');
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    const close = mock.posts.find((p) => p.path === '/api/volantini/purchases/close')?.body as {
      purchases: Record<string, unknown>[];
    };
    expect(close.purchases.map((p) => [p.productName, p.quantity, p.paidPrice])).toEqual([
      ['Latte intero 1 l', 1.5, 0.85],
      ['Pane', 1, 0],
    ]);
  });

  test('senza niente di preso la spesa non si registra, e lo dice', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    const register = dialog.getByRole('button', { name: 'Registra la spesa' });
    await expect(register).toBeDisabled();
    await expect(dialog).toContainText('Spunta quello che hai preso.');
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await expect(register).toBeEnabled();
    await expect(dialog).not.toContainText('Spunta quello che hai preso.');
  });

  test("se la chiusura non riesce la lista resta com'era", async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { shoppingList: [LATTE] },
      failCloses: 1,
    });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Spesa non registrata');
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByRole('region', { name: 'Lista Conad' })).toContainText(
      'Latte intero 1 l',
    );
    expect(mock.puts).toHaveLength(0);
  });

  test('riprovare una chiusura non riuscita non duplica gli acquisti', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [LATTE] }, failCloses: 1 });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    const ids = mock.posts
      .filter((p) => p.path === '/api/volantini/purchases/close')
      .map((p) => (p.body as { purchases: { id: string }[] }).purchases.map((x) => x.id));
    expect(ids).toHaveLength(2);
    expect(ids[1]).toEqual(ids[0]);
  });

  test('riprovare con altre voci spuntate: ogni voce tiene il suo acquisto', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { shoppingList: [LATTE, PANE] },
      failCloses: 1,
    });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    const [first, second] = mock.posts
      .filter((p) => p.path === '/api/volantini/purchases/close')
      .map((p) => (p.body as { purchases: { id: string; productName: string }[] }).purchases);
    const pane = (list: { id: string; productName: string }[] | undefined) =>
      list?.find((x) => x.productName === 'Pane')?.id;
    expect(second).toHaveLength(1);
    expect(pane(second)).toBe(pane(first));
  });

  test('con il server spento la chiusura lo dice in italiano', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.route('**/api/volantini/purchases/close', (route) => route.abort());
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Spesa non registrata: il server non risponde, è acceso?',
    );
  });

  test('aprire Volantini con voci scadute non scrive niente finché non si conferma', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [LATTE, BURRO] } });
    await page.goto('/volantini');
    await expect(page.getByRole('dialog', { name: 'Volantini scaduti: Conad' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(mock.puts).toHaveLength(0);
    expect(mock.posts.filter((p) => p.path === '/api/volantini/purchases/close')).toHaveLength(0);
  });

  test("due schede: quello che si fa in una si vede nell'altra e non si perde", async ({
    context,
  }) => {
    const mock = await mockVolantiniApi(context, {
      state: { shoppingList: [LATTE, PANE] },
      applyPuts: true,
    });
    const one = await context.newPage();
    const two = await context.newPage();
    const lista = (p: Page) => p.getByRole('region', { name: 'Lista Conad' });
    await one.goto('/volantini?scheda=lista');
    await two.goto('/volantini?scheda=lista');
    await expect(lista(two)).toBeVisible();
    await lista(one).getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    // La seconda scheda rilegge da sola: togliendo il pane non rimette il latte com'era.
    await expect(
      lista(two).getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }),
    ).toBeChecked();
    await lista(two)
      .getByRole('button', { name: /^Togli Pane/ })
      .click();
    await expect
      .poll(() => mock.state.shoppingList.map((i) => [i.productName, i.purchased]))
      .toEqual([['Latte intero 1 l', true]]);
  });

  test('tornando sulla scheda rilegge quello che è cambiato altrove', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.goto('/volantini?scheda=lista');
    await expect(page.getByRole('region', { name: 'Lista Conad' })).toBeVisible();
    // Un altro browser ha aggiunto il pane.
    mock.state.shoppingList = [LATTE, PANE];
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByRole('region', { name: 'Lista Conad' })).toContainText('Pane');
    expect(mock.puts).toHaveLength(0);
  });

  test("a mezzanotte, con la pagina aperta, arriva la chiusura d'obbligo", async ({ page }) => {
    // Il volantino finisce oggi: alle 23:59 vale ancora, dopo mezzanotte è scaduto.
    const now = new Date(2026, 11, 21, 23, 59, 0);
    await page.clock.install({ time: now });
    await mockVolantiniApi(page, {
      state: { shoppingList: [{ ...LATTE, validUntil: '2026-12-21' }] },
      flyers: { ...FLYERS, flyers: [LIDL] },
    });
    await page.goto('/volantini?scheda=lista');
    await expect(page.getByRole('region', { name: 'Lista Conad' })).toBeVisible();
    await page.clock.pauseAt(new Date(2026, 11, 21, 23, 59, 30));
    const forced = page.getByRole('dialog', { name: 'Volantini scaduti: Conad' });
    await expect(forced).toHaveCount(0);
    await page.clock.runFor(60_000);
    await expect(forced).toBeVisible();
  });

  test('la chiusura aspetta il salvataggio della lista in corso', async ({ page }) => {
    // Senza aspettarlo, il salvataggio arriverebbe dopo e rimetterebbe in lista il comprato.
    const mock = await mockVolantiniApi(page, {
      state: { shoppingList: [LATTE] },
      slowShoppingMs: 1_500,
    });
    await page.goto('/volantini?scheda=lista');
    await page
      .getByRole('region', { name: 'Lista Conad' })
      .getByRole('checkbox', { name: 'Preso: Latte intero 1 l' })
      .click();
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden({ timeout: 5_000 });
    const shopping = mock.log.filter(
      (l) => l.includes('/shopping-list') || l.includes('/purchases/close'),
    );
    expect(shopping).toEqual([
      'PUT /api/volantini/shopping-list',
      'PUT /api/volantini/shopping-list fatto',
      'POST /api/volantini/purchases/close',
    ]);
  });

  test('quantità e prezzo oltre il massimo non si registrano', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    const quantity = dialog.getByLabel('Quantità di Latte intero 1 l');
    await quantity.fill('20000');
    await expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByRole('button', { name: 'Registra la spesa' })).toBeDisabled();
    await quantity.fill('2');
    await dialog.getByLabel('Prezzo a pezzo di Latte intero 1 l').fill('200000');
    await expect(dialog.getByRole('button', { name: 'Registra la spesa' })).toBeDisabled();
  });

  test("chiusura d'obbligo, un'insegna alla volta", async ({ page }) => {
    const oldPasta = { ...PASTA, validUntil: day(-3) };
    const mock = await mockVolantiniApi(page, {
      state: { shoppingList: [LATTE, BURRO, oldPasta] },
    });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('dialog', { name: 'Volantini scaduti: Conad' });
    await expect(conad).toBeVisible();
    // Solo le voci scadute, e niente Annulla: si chiude solo confermando.
    await expect(conad).toContainText('Burro 250 g');
    await expect(conad).not.toContainText('Latte intero 1 l');
    await expect(conad.getByRole('button', { name: 'Annulla' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(conad).toBeVisible();
    expect(mock.posts.filter((p) => p.path === '/api/volantini/purchases/close')).toHaveLength(0);
    await conad.getByRole('checkbox', { name: 'Preso: Burro 250 g' }).click();
    await conad.getByRole('button', { name: 'Registra la spesa' }).click();

    const lidl = page.getByRole('dialog', { name: 'Volantini scaduti: Lidl' });
    await expect(lidl).toBeVisible();
    await lidl.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(lidl).toBeHidden();

    const closes = mock.posts
      .filter((p) => p.path === '/api/volantini/purchases/close')
      .map(
        (p) =>
          p.body as { purchases: { productName: string; day: string }[]; shoppingList: unknown[] },
      );
    expect(closes).toHaveLength(2);
    // L'acquisto d'obbligo ha la data di fine del volantino.
    expect(closes[0]?.purchases).toMatchObject([{ productName: 'Burro 250 g', day: day(-2) }]);
    expect(closes[0]?.shoppingList).toEqual([LATTE, oldPasta]);
    // Niente di preso da Lidl: la pasta scaduta sparisce comunque.
    expect(closes[1]?.purchases).toEqual([]);
    expect(closes[1]?.shoppingList).toEqual([LATTE]);
    await expect(page.getByRole('region', { name: 'Lista Conad' })).toContainText(
      'Latte intero 1 l',
    );
    await expect(page.getByRole('region', { name: 'Lista Lidl' })).toHaveCount(0);
  });

  test('acquisti: una spesa per giorno e insegna, con il totale', async ({ page }) => {
    await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    await expect(tab(page, 'Acquisti')).toHaveAttribute('aria-selected', 'true');
    await expect(trips(page)).toHaveCount(2);
    const conad = trips(page).first();
    await expect(conad).toHaveAccessibleName(/^Spesa da Conad/);
    await expect(conad).toContainText('Latte intero 1 l');
    await expect(conad).toContainText('Burro 250 g');
    await expect(conad).toContainText(/Totale.*3,58 €/);
    // Pagato meno del volantino: si vede anche il prezzo del volantino.
    await expect(conad).toContainText('2,39 €');
    await expect(trips(page).nth(1)).toHaveAccessibleName(/^Spesa da Lidl/);
  });

  test('correggere prezzo, quantità e data di un acquisto', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    await conad.getByRole('button', { name: 'Correggi Latte intero 1 l' }).click();
    await expect(conad.getByLabel('Quantità')).toHaveValue('2');
    await conad.getByLabel('Prezzo a pezzo').fill('0,99');
    await conad.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.patches)
      .toEqual([{ path: '/api/volantini/purchases/p1', body: { paidPrice: 0.99 } }]);
    await expect(conad).toContainText(/Totale.*3,18 €/);
    await expect(conad.getByLabel('Prezzo a pezzo')).toHaveCount(0);

    // Spostato a un altro giorno, l'acquisto passa a un'altra spesa.
    await conad.getByRole('button', { name: 'Correggi Burro 250 g' }).click();
    await conad.getByLabel('Data').fill(day(-5));
    await conad.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.patches.at(-1)?.body).toEqual({ day: day(-5) });
    await expect(trips(page)).toHaveCount(3);
  });

  test('una correzione sbagliata non si salva', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    await conad.getByRole('button', { name: 'Correggi Latte intero 1 l' }).click();
    await conad.getByLabel('Quantità').fill('0');
    await expect(conad.getByLabel('Quantità')).toHaveAttribute('aria-invalid', 'true');
    await expect(conad.getByRole('button', { name: 'Salva' })).toBeDisabled();
    await conad.getByLabel('Quantità').fill('1');
    // Una spesa non si fa domani.
    await conad.getByLabel('Data').fill(day(1));
    await expect(conad.getByLabel('Data')).toHaveAttribute('aria-invalid', 'true');
    await expect(conad).toContainText('La data non può essere dopo oggi.');
    await expect(conad.getByRole('button', { name: 'Salva' })).toBeDisabled();
    await conad.getByRole('button', { name: 'Annulla' }).click();
    await expect(conad.getByLabel('Quantità')).toHaveCount(0);
    expect(mock.patches).toHaveLength(0);
  });

  test('un prezzo con tre decimali si vede intero accanto alla quantità', async ({ page }) => {
    await mockVolantiniApi(page, {
      purchases: [purchase({ id: 'p1', productName: 'Latte', paidPrice: 0.795, quantity: 2 })],
    });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    await expect(conad).toContainText('2 × 0,795 €');
    await expect(conad).toContainText(/Totale.*1,59 €/);
  });

  test('cancellare un acquisto chiede conferma', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    const remove = conad.getByRole('button', { name: 'Elimina Burro 250 g' });
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Burro 250 g»?' });
    await remove.click();
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(remove).toBeFocused();
    expect(mock.deletes).toHaveLength(0);
    await remove.click();
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect.poll(() => mock.deletes).toEqual(['/api/volantini/purchases/p2']);
    await expect(confirm).toBeHidden();
    // Il suo pulsante non c'è più: il fuoco va sulla scheda.
    await expect(tab(page, 'Acquisti')).toBeFocused();
    await expect(conad).not.toContainText('Burro 250 g');
    await expect(conad).toContainText(/Totale.*2,38 €/);
  });

  test('correggendo solo la quantità il prezzo con più decimali resta quello', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      purchases: [purchase({ id: 'p1', productName: 'Latte intero 1 l', paidPrice: 1.235 })],
    });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    await conad.getByRole('button', { name: 'Correggi Latte intero 1 l' }).click();
    await expect(conad.getByLabel('Prezzo a pezzo')).toHaveValue('1,235');
    await conad.getByLabel('Quantità').fill('3');
    await conad.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.patches)
      .toEqual([{ path: '/api/volantini/purchases/p1', body: { quantity: 3 } }]);
  });

  test('un doppio clic su «Sì, elimina» elimina una volta sola', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    await conad.getByRole('button', { name: 'Elimina Burro 250 g' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sì, elimina' }).dblclick();
    await expect(conad).not.toContainText('Burro 250 g');
    await page.waitForTimeout(500);
    expect(mock.deletes).toEqual(['/api/volantini/purchases/p2']);
    await expect(page.getByText('Acquisto non eliminato')).toHaveCount(0);
  });

  test('una chiusura non riuscita e annullata non lascia errori negli Acquisti', async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      state: { shoppingList: [LATTE] },
      purchases: ACQUISTI,
      failCloses: 1,
    });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Spesa non registrata');
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await tab(page, 'Acquisti').click();
    await expect(trips(page)).toHaveCount(2);
    await expect(page.getByText('Spesa non registrata')).toHaveCount(0);
  });

  test('dopo una spesa registrata il «Non salvato» della lista sparisce', async ({ page }) => {
    // La lista non si salva, ma la chiusura la riscrive tutta: l'errore non vale più.
    await mockVolantiniApi(page, { failPuts: true });
    await page.goto('/volantini');
    await offer(page, 'Latte intero 1 l')
      .getByRole('button', { name: /^Aggiungi Latte intero 1 l/ })
      .click();
    await expect(page.getByText(/^Non salvato/)).toBeVisible();
    await tab(page, 'Lista della spesa').click();
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/^Non salvato/)).toHaveCount(0);
  });

  test('senza acquisti spiega da dove arrivano', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=acquisti');
    await expect(page.getByText(/Nessun acquisto ancora/)).toBeVisible();
    await expect(page.getByText(/«Ho fatto la spesa»/)).toBeVisible();
  });

  test("dopo «Ho fatto la spesa» l'acquisto è negli Acquisti", async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE] } });
    await page.goto('/volantini?scheda=lista');
    await page.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    await expect(dialog).toBeHidden();
    // Poi chiede se metterli in dispensa: qui no.
    await page
      .getByRole('dialog', { name: 'Metti in dispensa' })
      .getByRole('button', { name: 'Salta' })
      .click();
    await tab(page, 'Acquisti').click();
    await expect(trips(page).first()).toContainText('Latte intero 1 l');
  });

  test("un'offerta già comprata mostra l'ultimo prezzo pagato e la differenza", async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      purchases: [
        purchase({ id: 'p1', productName: 'Latte intero 1 l', paidPrice: 1, day: day(-3) }),
      ],
    });
    await page.goto('/volantini');
    const latte = offer(page, 'Latte intero 1 l');
    await expect(latte).toBeVisible();
    const when = `${day(-3).slice(8, 10)}/${day(-3).slice(5, 7)}`;
    await expect(page.getByText(`Pagato 1,00 € il ${when} da Conad`)).toBeVisible();
    await expect(latte).toContainText('+19%');
    // La pasta non si è mai comprata: niente confronto.
    await groupButton(page, /^pasta/).click();
    await expect(offer(page, 'Pasta penne')).toBeVisible();
    await expect(offer(page, 'Pasta penne')).not.toContainText('%');
  });

  test('importa i dati di dove-conviene', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: [], place: null },
      importSummary: {
        presets: [
          { name: 'Spesa', retailers: 2, products: 4 },
          { name: 'Frutta', retailers: 1, products: 2 },
        ],
        shoppingItems: 3,
        place: 'Rimini - 47921',
        unresolved: [{ preset: 'Frutta', names: ['Vecchia Insegna'] }],
        canImport: true,
        reason: null,
      },
    });
    await page.goto('/volantini');
    await page.getByRole('link', { name: 'Importa i dati di dove-conviene' }).click();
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
      state: { presets: [], place: null },
      importSummary: {
        presets: [{ name: 'Spesa', retailers: 2, products: 4 }],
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
  test('i volantini per insegna: a sinistra col numero, a destra quelli della scelta', async ({
    page,
  }) => {
    const natale = { ...LIDL, id: 'lidl-2', title: 'Natale' };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [...FLYERS.flyers, natale] } });
    await page.goto('/volantini?scheda=volantini');
    const shops = shopsNav(page).getByRole('button');
    await expect(shops).toHaveCount(5);
    for (const [i, name] of ['Conad', 'Coop', 'Eurospin', 'Lidl', 'MD'].entries())
      await expect(shops.nth(i)).toHaveAccessibleName(new RegExp(`^${name}\\s*(?:Spesa\\s*)?\\d`));
    await expect(shops.nth(3)).toHaveAccessibleName(/^Lidl\s*Spesa\s*2 volantini$/);
    await expect(shops.nth(0)).toHaveAttribute('aria-current', 'true');
    await openShop(page, 'Lidl');
    await expect(page).toHaveURL(/scheda=volantini/);
    await expect(page).toHaveURL(/gruppo=lidl/);
    await expect(shopRows(page, 'Lidl')).toHaveCount(2);
    await expect(page.getByRole('combobox', { name: 'Negozio' })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Negozio' })).toHaveCount(0);
  });

  test("il filtro per stato vale per l'elenco delle insegne, i numeri dei filtri per tutte", async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await expectStatusCount(page, /^Tutti/, '5');
    await openShop(page, 'MD');
    await expectStatusCount(page, /^Tutti/, '5');
    await chooseStatus(page, /^Da leggere/);
    await expect(shopsNav(page).getByRole('button', { name: /^Lidl/ })).toHaveCount(0);
    await expect(shopsNav(page).getByRole('button', { name: /^Coop/ })).toBeVisible();
  });

  test("un'insegna con un errore, in lettura o in coda lo dice", async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    const shop = (name: string) =>
      shopsNav(page).getByRole('button', { name: new RegExp(`^${name}\\s*(?:Spesa\\s*)?\\d`) });
    await expect(shop('MD')).toHaveAccessibleName(/con un errore/);
    await expect(shop('Coop')).toHaveAccessibleName(/in lettura/);
    await expect(shop('Conad')).toHaveAccessibleName(/in coda/);
    await expect(shop('Lidl')).toHaveAccessibleName(/^Lidl\s*Spesa\s*1 volantino$/);
  });

  test("ricaricando si ritrova l'insegna; una che non c'è più lascia la prima", async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini&gruppo=lidl');
    await expect(shopsNav(page).getByRole('button', { name: /^Lidl/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(shopRows(page, 'Lidl')).toHaveCount(1);
    await page.goto('/volantini?scheda=volantini&gruppo=nessuno');
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test("il gruppo non passa da una scheda all'altra", async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini&gruppo=lidl');
    await expect(shopRows(page, 'Lidl')).toHaveCount(1);
    await tab(page, 'Offerte').click();
    await expect(page).not.toHaveURL(/gruppo=/);
    await tab(page, 'Volantini').click();
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('sul telefono prima le insegne, poi i volantini; indietro torna alle insegne', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await expect(page.getByRole('list', { name: 'Volantini' })).toHaveCount(0);
    await openShop(page, 'Lidl');
    const lidl = page.getByRole('region', { name: /Lidl$/ });
    await expect(lidl.getByRole('heading', { name: /Lidl$/ })).toBeFocused();
    await expect(lidl.getByRole('list', { name: 'Volantini' }).getByRole('listitem')).toHaveCount(
      1,
    );
    await expect(shopsNav(page)).toHaveCount(0);
    await lidl.getByRole('button', { name: 'Torna ai negozi' }).click();
    await expect(shopsNav(page).getByRole('button', { name: /^Lidl/ })).toBeFocused();
    await openShop(page, 'Lidl');
    await expect(lidl).toBeVisible();
    await page.goBack();
    await expect(shopsNav(page)).toBeVisible();
    await expect(page).toHaveURL(/scheda=volantini/);
  });

  test("sul telefono, un filtro che toglie l'insegna aperta riporta all'elenco", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'MD');
    await expect(page.getByRole('region', { name: /MD$/ })).toBeVisible();
    await chooseStatus(page, /^Letti/);
    await expect(shopsNav(page)).toBeVisible();
    await expect(page.getByRole('region', { name: /MD$/ })).toHaveCount(0);
  });

  test("la coda che avanza non cambia l'insegna scelta", async ({ page }) => {
    const reading = { ...COOP, pagesRead: 1, pagesTotal: 3 };
    const read = { ...COOP, status: 'downloaded' as const, pagesRead: 3, pagesTotal: 3 };
    // Conad viene prima di Coop: se la scelta si perdesse, si vedrebbe Conad.
    const conad = { ...CONAD, status: 'downloaded' as const };
    await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [conad, LIDL, reading, MD] },
        { ...FLYERS, flyers: [conad, LIDL, { ...read, productCount: 7 }, MD] },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Coop');
    await expect(shopRows(page, 'Coop')).toContainText('Pagina 1 di 3');
    await expect(shopRows(page, 'Coop')).not.toContainText('Pagina', { timeout: 10_000 });
    await expect(shopRows(page, 'Coop')).toContainText('7');
    await expect(shopsNav(page).getByRole('button', { name: /^Coop/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(page).toHaveURL(/gruppo=coop/);
  });

  test("sul telefono, l'insegna nascosta da un filtro non si riapre da sola", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const reading = { ...COOP, pagesRead: 1, pagesTotal: 3 };
    const read = { ...COOP, status: 'downloaded' as const, pagesRead: 3, pagesTotal: 3 };
    await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [LIDL, reading] },
        { ...FLYERS, flyers: [LIDL, reading] },
        { ...FLYERS, flyers: [LIDL, { ...read, productCount: 7 }] },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Coop');
    await expect(page.getByRole('region', { name: /Coop$/ })).toBeVisible();
    await chooseStatus(page, /^Letti/);
    await expect(page).not.toHaveURL(/gruppo=/);
    // Coop finisce la lettura e passa il filtro: compare nell'elenco, senza aprirsi.
    await expect(shopsNav(page).getByRole('button', { name: /^Coop/ })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('region', { name: /Coop$/ })).toHaveCount(0);
  });

  test('un filtro che resta senza volantini resta, e lo dice', async ({ page }) => {
    const reading = { ...COOP, pagesRead: 1, pagesTotal: 3 };
    const read = { ...COOP, status: 'downloaded' as const, pagesRead: 3, pagesTotal: 3 };
    await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [LIDL, reading] },
        { ...FLYERS, flyers: [LIDL, reading] },
        { ...FLYERS, flyers: [LIDL, { ...read, productCount: 7 }] },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await chooseStatus(page, /^Da leggere/);
    await expect(shopsNav(page).getByRole('button')).toHaveCount(1);
    // L'ultimo da leggere è letto: il menu resta com'è e l'elenco vuoto lo dice.
    await expect(page.getByText('Nessun volantino da leggere.')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('combobox', { name: 'Stato' })).toContainText('Da leggere');
    await chooseStatus(page, /^Tutti/);
    await expect(shopsNav(page).getByRole('button')).toHaveCount(2);
  });

  test('sul telefono la riga dice scadenza e prodotti, senza il negozio', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const read = { ...LIDL, title: 'Prezzi bassi ogni giorno', expiresOn: '2026-12-27' };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [read] } });
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Lidl');
    const row = page.getByRole('list', { name: 'Volantini' }).getByRole('listitem');
    await expect(row).toContainText('fino al 27/12 · 42 prodotti');
    await expect(row).not.toContainText('Lidl');
  });

  test('i volantini mostrano il loro stato', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await expect(tab(page, 'Volantini')).toHaveAttribute('aria-selected', 'true');
    const coop = await flyerRow(page, 'Coop');
    await expect(coop).toContainText('Pagina 12 di 40');
    const bar = coop.getByRole('progressbar', { name: 'Pagine lette di Coop' });
    await expect(bar).toHaveAttribute('aria-valuenow', '12');
    await expect(bar).toHaveAttribute('aria-valuemax', '40');
    await expect(coop.getByRole('button', { name: 'Annulla Coop' })).toBeVisible();
    await expect(await flyerRow(page, 'Conad')).toContainText('In coda');
    await expect(
      (await flyerRow(page, 'Eurospin')).getByRole('button', { name: 'Leggi Eurospin' }),
    ).toBeVisible();
    await expect(await flyerRow(page, 'MD')).toContainText('Lettura non riuscita');
    await expect(
      (await flyerRow(page, 'MD')).getByRole('button', { name: 'Riprova MD' }),
    ).toBeVisible();
    await expect((await flyerRow(page, 'Lidl')).getByRole('button')).toHaveCount(0);
  });

  test('il titolo di ogni volantino lo apre, senza un "Apri" a parte', async ({ page }) => {
    const titled = { ...LIDL, title: 'Prezzi bassi ogni giorno' };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [titled, COOP] } });
    await page.goto('/volantini?scheda=volantini');
    const lidl = await flyerRow(page, 'Lidl');
    const link = lidl.getByRole('link', { name: 'Prezzi bassi ogni giorno, volantino Lidl' });
    await expect(link).toBeVisible();
    await expect(lidl.getByText('Apri', { exact: true })).toHaveCount(0);
    await expect(link).toHaveAttribute('href', LIDL.url);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    // La copertina apre lo stesso volantino, ma per tastiera e lettori di schermo il link è uno.
    await expect(lidl.getByRole('link')).toHaveCount(1);
    // Senza titolo il nome è quello del negozio.
    await expect(
      (await flyerRow(page, 'Coop')).getByRole('link', { name: 'Coop, volantino' }),
    ).toBeVisible();
  });

  test('i volantini stanno in una tabella con miniature piccole', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    const table = page.getByRole('table', { name: 'Volantini' });
    for (const name of ['Volantino', 'Fino al', 'Prodotti', 'Stato'])
      await expect(table.getByRole('columnheader', { name })).toBeVisible();
    const lidl = await flyerRow(page, 'Lidl');
    // Letto: i prodotti trovati, e nessuno stato da dire.
    await expect(lidl).toContainText('42');
    await expect(lidl).not.toContainText('Letto');
    // La copertina: l'immagine nel suo link nascosto.
    const box = await lidl.locator('a[aria-hidden] img').boundingBox();
    expect(box?.width).toBeLessThanOrEqual(48);
  });

  test("ordina i volantini dell'insegna per scadenza", async ({ page }) => {
    const flyers = [
      { ...LIDL, id: 'l1', title: 'Natale', expiresOn: '2026-12-27' },
      { ...LIDL, id: 'l2', title: 'Sempre', expiresOn: null },
      { ...LIDL, id: 'l3', title: 'Weekend', expiresOn: '2026-12-24' },
    ];
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers } });
    await page.goto('/volantini?scheda=volantini');
    const table = page.getByRole('table', { name: 'Volantini' });
    const titles = () => table.locator('tbody tr td:nth-child(1)');
    const header = table.getByRole('columnheader', { name: 'Fino al' });
    // Di partenza dalla scadenza più vicina; senza data in fondo.
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(titles()).toHaveText([/Weekend/, /Natale/, /Sempre/]);
    await header.getByRole('button').click();
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    // Senza data resta in fondo.
    await expect(titles()).toHaveText([/Natale/, /Weekend/, /Sempre/]);
  });

  test('a ogni larghezza le miniature restano intere e niente esce di lato', async ({ page }) => {
    // Come i dati veri: negozi e titoli lunghi, un saltato con «Leggi comunque».
    const superstore = {
      ...LIDL,
      id: 'superstore',
      retailerSlug: 'conad-superstore',
      retailerName: 'Conad Superstore',
      title: 'Catalogo Giocattolo Superstore dal 12 novembre al 24 dicembre',
      skippedFromPage: 3,
      expiresOn: '2026-12-24',
    };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [...FLYERS.flyers, superstore] } });
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto('/volantini?scheda=volantini');
    // Sotto lg prima l'elenco delle insegne: si apre quella coi nomi lunghi, che poi resta scelta.
    await openShop(page, 'Conad Superstore');
    for (const width of [768, 800, 900, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      // Quello giusto per la larghezza: subito dopo il cambio c'è ancora l'altro, che sta per sparire.
      const panel = page.getByRole('tabpanel');
      const list =
        width >= 1024
          ? panel.getByRole('table', { name: 'Volantini' })
          : panel.getByRole('list', { name: 'Volantini' });
      await expect(list).toBeVisible();
      const sizes = await list.evaluate((el) => {
        // Quello che scorre di lato: la pagina, o il riquadro della tabella.
        const scrolls = (box: Element | null) => (box ? box.scrollWidth - box.clientWidth : 0);
        const page = document.documentElement;
        return {
          sideways: Math.max(scrolls(page), scrolls(el.closest('[data-slot=table-container]'))),
          thumbs: [...el.querySelectorAll('img')]
            .filter((img) => img.closest('a[aria-hidden]'))
            .map((img) => img.getBoundingClientRect().width),
        };
      });
      expect(sizes.sideways, `${width} px`).toBe(0);
      for (const w of sizes.thumbs) expect(w, `${width} px`).toBeGreaterThanOrEqual(32);
    }
  });

  test('sul telefono un volantino letto sta in due righe, coi prodotti trovati', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const read = { ...LIDL, title: 'Prezzi bassi ogni giorno', expiresOn: '2026-12-27' };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [read] } });
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Lidl');
    const row = page.getByRole('list', { name: 'Volantini' }).getByRole('listitem');
    await expect(row).toContainText('42 prodotti');
    await expect(row).not.toContainText('Letto');
    await expect(
      row.getByRole('link', { name: 'Prezzi bassi ogni giorno, volantino Lidl' }),
    ).toBeVisible();
    await expect(row.getByText('Apri', { exact: true })).toHaveCount(0);
    const box = await row.boundingBox();
    expect(box?.height).toBeLessThan(75);
  });

  test('sul telefono un volantino saltato sta in poche righe', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const skipped = {
      ...LIDL,
      retailerName: 'Ipercoop',
      title: 'Catalogo Addobbo Natale',
      skippedFromPage: 4,
      expiresOn: '2026-12-24',
      productCount: 0,
    };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [skipped] } });
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Ipercoop');
    const row = page.getByRole('list', { name: 'Volantini' }).getByRole('listitem');
    // L'insegna sta nel titolo del riquadro, non nella riga.
    await expect(row).toHaveText(/^Catalogo Addobbo Natale/);
    await expect(row).not.toContainText('Ipercoop');
    await expect(row).toContainText('Non è spesa');
    await expect(row).toContainText('da pag. 4');
    // Zero prodotti non si ripete: lo stato dice già com'è andata.
    await expect(row).not.toContainText('0 prodotti');
    await expect(row.getByRole('button', { name: /^Leggi comunque/ })).toBeVisible();
    const box = await row.boundingBox();
    // Oggi ~110 px (spazi a multipli di 4): una riga in più ne aggiungerebbe almeno 20.
    expect(box?.height).toBeLessThan(120);
  });

  test('una parola lunghissima nel titolo va a capo', async ({ page }) => {
    const long = { ...LIDL, title: `Superofferte${'tuttoaprezzibassissimi'.repeat(5)}` };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [long, MD] } });
    await page.goto('/volantini?scheda=volantini');
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      // Sul telefono si apre l'insegna, che poi resta scelta.
      if (width < 1024) await openShop(page, 'Lidl');
      await expect(page.getByText(/^Superofferte/)).toBeVisible();
      const sideways = await page.evaluate(() => {
        const scrolls = (box: Element | null) => (box ? box.scrollWidth - box.clientWidth : 0);
        return Math.max(
          scrolls(document.documentElement),
          scrolls(document.querySelector('[data-slot=table-container]')),
        );
      });
      expect(sideways, `${width} px`).toBe(0);
    }
  });

  test("un nome di negozio lunghissimo si accorcia e non allarga l'elenco", async ({ page }) => {
    const long = {
      ...LIDL,
      retailerName: 'Supermercati Fratelli Rossi e Figli della Riviera',
      title: 'Offerte',
    };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [long, MD] } });
    await page.goto('/volantini?scheda=volantini');
    const button = shopsNav(page).getByRole('button', { name: /^Supermercati/ });
    const box = await button.boundingBox();
    // Largo quanto l'elenco (15rem), col numero sempre dentro.
    expect(box?.width).toBeLessThanOrEqual(240);
    // Il numero resta dentro: l'elenco non scorre di lato.
    const sideways = await shopsNav(page).evaluate((nav) => nav.scrollWidth - nav.clientWidth);
    expect(sideways).toBe(0);
  });

  test('la tabella dei volantini non ha colonne vuote', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    const headers = page.getByRole('table', { name: 'Volantini' }).getByRole('columnheader');
    await expect(headers).toHaveText(['Volantino', 'Fino al', 'Prodotti', 'Stato', 'Azioni']);
  });

  test('il ventaglio delle copertine non fa scorrere la pagina di lato', async ({ page }) => {
    // Sette insegne: le copertine ai lati sono le più ruotate.
    const shops = ['Aldi', 'Conad', 'Coop', 'Eurospin', 'Ipercoop', 'Lidl', 'MD'];
    const flyers = shops.map((name) => ({
      ...EUROSPIN,
      id: name.toLowerCase(),
      retailerSlug: name.toLowerCase(),
      retailerName: name,
    }));
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers } });
    for (const width of [800, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/volantini?scheda=volantini');
      await expect(page.getByRole('button', { name: 'Vedi i 7 volantini' })).toBeVisible();
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways, `${width} px`).toBe(0);
    }
  });

  test('sul telefono i volantini sono righe compatte', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await expect(shopsNav(page).getByRole('button')).toHaveCount(FLYERS.flyers.length);
    await openShop(page, 'Coop');
    const list = page.getByRole('tabpanel').getByRole('list', { name: 'Volantini' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('table', { name: 'Volantini' })).toHaveCount(0);
    const coop = list.getByRole('listitem');
    // Poche righe brevi: titolo, quello che c'è da dire, stato con l'azione.
    const box = await coop.boundingBox();
    expect(box?.height).toBeLessThan(90);
    await expect(coop.getByRole('button', { name: 'Annulla Coop' })).toBeVisible();
    await expect(coop.getByRole('link', { name: 'Coop, volantino' })).toBeVisible();
    await expect(coop).toContainText('Pagina 12 di 40');
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBe(0);
  });

  test('Cerca volantini nuovi chiede una scansione e mostra le categorie non lette', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, {
      scan: { ...FLYERS, errors: ['Categoria «Discount» non letta: dc non risponde'] },
    });
    await page.goto('/volantini?scheda=volantini');
    await page.getByRole('button', { name: 'Cerca volantini nuovi' }).click();
    await expect(page.getByText('Categoria «Discount» non letta: dc non risponde')).toBeVisible();
    expect(mock.posts.some((p) => p.path === '/api/volantini/scan')).toBe(true);
  });

  test('la scheda Volantini dice quando ha cercato da solo', async ({ page }) => {
    await mockVolantiniApi(page, {
      autoScan: {
        ranAt: new Date(Date.now() - 60_000).toISOString(),
        queued: 2,
        errors: ['Categoria «Discount» non letta: dc non risponde'],
      },
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(
      page.getByText(
        /^Ultima ricerca automatica: (oggi|ieri) alle \d\d:\d\d, 2 volantini messi in coda\.$/,
      ),
    ).toBeVisible();
    // In rosso: dentro l'elenco degli errori.
    await expect(
      page
        .locator('.text-destructive')
        .getByText('Categoria «Discount» non letta: dc non risponde'),
    ).toBeVisible();
  });

  test('un volantino annullato a mano non conta fra i nuovi e lo dice', async ({ page }) => {
    const annullato = {
      ...EUROSPIN,
      id: 'aldi',
      retailerSlug: 'aldi',
      retailerName: 'Aldi',
      cancelled: true,
    };
    const mock = await mockVolantiniApi(page, {
      flyers: { ...FLYERS, flyers: [...FLYERS.flyers, annullato] },
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(page.getByText('Annullato', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Leggi il nuovo' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/download')?.body)
      .toEqual({ ids: [EUROSPIN.id] });
  });

  test('i volantini trovati da una ricerca in corso compaiono senza ricaricare', async ({
    page,
  }) => {
    // Niente in coda: senza la ricerca in corso la scheda non si aggiornerebbe da sola.
    const calm = { ...FLYERS, flyers: [LIDL, EUROSPIN] };
    const nuovo = { ...EUROSPIN, id: 'aldi', retailerSlug: 'aldi', retailerName: 'Aldi' };
    await mockVolantiniApi(page, {
      flyers: [
        { ...calm, searching: true },
        { ...calm, flyers: [...calm.flyers, nuovo], searching: false },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(page.getByText('Sto cercando i volantini nuovi…')).toBeVisible();
    await expect(shopsNav(page).getByRole('button', { name: /^Aldi/ })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('Sto cercando i volantini nuovi…')).toBeHidden();
  });

  test('aggiungendo un negozio legge i volantini solo a salvataggio finito', async ({ page }) => {
    const superstore = { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' };
    const shop = (name: string, slug: string) => ({
      name,
      slug,
      imageUrl: `https://img.test/${slug}.png`,
      category: superstore,
      kind: 'store' as const,
    });
    const mock = await mockVolantiniApi(page, {
      slowPresetsMs: 800,
      catalog: {
        retailers: [shop('Conad', 'conad'), shop('Lidl', 'lidl'), shop('Eurospin', 'eurospin')],
      },
    });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await dialog.getByRole('button', { name: /Eurospin/ }).click();
    await dialog.getByRole('button', { name: 'Salva' }).click();

    const saved = 'PUT /api/volantini/presets fatto';
    await expect.poll(() => mock.log.includes(saved), { timeout: 5_000 }).toBe(true);
    await expect
      .poll(() => mock.log.lastIndexOf('POST /api/volantini/flyers'))
      .toBeGreaterThan(mock.log.indexOf(saved));
    // Mentre il server salvava i preset nessuno ha chiesto i volantini.
    const started = mock.log.indexOf('PUT /api/volantini/presets');
    expect(mock.log.slice(started, mock.log.indexOf(saved))).not.toContain(
      'POST /api/volantini/flyers',
    );
  });

  test('Leggi il nuovo mette in coda quelli da leggere', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await page.getByRole('button', { name: 'Leggi il nuovo' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/download')?.body)
      .toEqual({ ids: [EUROSPIN.id] });
  });

  test('un volantino saltato dice da che pagina e Leggi comunque lo rimette in coda', async ({
    page,
  }) => {
    const skipped = { ...LIDL, title: 'Catalogo Giocattolo', skippedFromPage: 3 };
    const mock = await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [skipped] } });
    await page.goto('/volantini?scheda=volantini');
    await expect(await flyerRow(page, 'Lidl')).toContainText('Non è spesa');
    await expect(await flyerRow(page, 'Lidl')).toContainText('saltato da pag. 3');
    await page.getByRole('button', { name: 'Leggi comunque Lidl · Catalogo Giocattolo' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/read-all')?.body)
      .toEqual({ id: LIDL.id });
  });

  test('un volantino letto senza prodotti ha Rileggi, che lo rimette in coda', async ({ page }) => {
    const empty = { ...LIDL, title: 'Carta Insieme', productCount: 0 };
    const mock = await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [empty] } });
    await page.goto('/volantini?scheda=volantini');
    await expect(await flyerRow(page, 'Lidl')).toContainText('Nessun prodotto');
    await page.getByRole('button', { name: 'Rileggi Lidl · Carta Insieme' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/read-all')?.body)
      .toEqual({ id: LIDL.id });
  });

  test('segue la lettura fino alla fine', async ({ page }) => {
    const base = { ...FLYERS, flyers: [{ ...COOP, pagesTotal: 3 }] };
    await mockVolantiniApi(page, {
      flyers: [
        { ...base, flyers: [{ ...COOP, pagesRead: 1, pagesTotal: 3 }] },
        { ...base, flyers: [{ ...COOP, status: 'downloaded', pagesRead: 3, pagesTotal: 3 }] },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(await flyerRow(page, 'Coop')).toContainText('Pagina 1 di 3');
    await expect(await flyerRow(page, 'Coop')).not.toContainText('Pagina', { timeout: 10_000 });
    await expect((await flyerRow(page, 'Coop')).getByRole('progressbar')).toHaveCount(0);
  });

  test('Annulla un volantino in lettura', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await (await flyerRow(page, 'Coop')).getByRole('button', { name: 'Annulla Coop' }).click();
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
    await page.goto('/volantini?scheda=volantini');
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
    await page.goto('/volantini?scheda=volantini');
    const md = await flyerRow(page, 'MD');
    await expect(md.locator('code')).toHaveText('bun run dev:bootstrap');
    await expect(md).toContainText('Modello non trovato: lancia bun run dev:bootstrap');
    await expect(md).not.toContainText('`');
  });

  test('in pausa per la memoria lo dice', async ({ page }) => {
    await mockVolantiniApi(page, {
      flyers: { ...FLYERS, queue: { state: 'paused', availableGb: 5, neededGb: 8 } },
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(page.getByText('In pausa: servono 8 GB di memoria libera, ora 5')).toBeVisible();
  });

  test('Leggi i nuovi conta tutte le insegne', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await openShop(page, 'Lidl');
    await expect(shopRows(page, 'Lidl')).toHaveCount(1);
    await page.getByRole('button', { name: 'Leggi il nuovo' }).click();
    await expect
      .poll(() => mock.posts.find((p) => p.path === '/api/volantini/flyers/download')?.body)
      .toEqual({ ids: [EUROSPIN.id] });
  });

  test('la scheda mostra le insegne di tutti i preset', async ({ page }) => {
    const preset = (id: string, retailers: string[]) => ({
      id,
      name: id,
      retailers,
      products: [],
      createdAt: 1,
      updatedAt: 1,
    });
    const mock = await mockVolantiniApi(page, {
      state: { presets: [preset('spesa', ['conad']), preset('discount', ['lidl'])] },
      flyers: { ...FLYERS, flyers: [CONAD, LIDL] },
    });
    await page.goto('/volantini?scheda=volantini');
    // La coda legge i volantini delle insegne di tutti i preset, non solo di quello attivo.
    await expect
      .poll(() => {
        const read = mock.posts.findLast((p) => p.path === '/api/volantini/flyers')?.body as
          | { retailers: { slug?: string }[] }
          | undefined;
        return read?.retailers.map((r) => r.slug).sort();
      })
      .toEqual(['conad', 'lidl']);
    await expect(shopsNav(page).getByRole('button')).toHaveCount(2);
    // Con due preset il nome del pulsante ha anche i preset dell'insegna, prima del numero.
    await shopsNav(page).getByRole('button', { name: /^Lidl/ }).click();
    await expect(shopRows(page, 'Lidl')).toHaveCount(1);
    await expect(shopRows(page, 'Conad')).toHaveCount(0);
  });

  test("un'insegna scelta che sparisce lascia la prima", async ({ page }) => {
    // Coop è in lettura: la scheda rilegge l'elenco, e la seconda volta resta solo Lidl.
    const read = { ...COOP, status: 'downloaded' as const, pagesRead: 40 };
    await mockVolantiniApi(page, {
      flyers: [
        { ...FLYERS, flyers: [LIDL, COOP, MD] },
        {
          ...FLYERS,
          flyers: [{ ...LIDL }, { ...read, retailerSlug: 'lidl', retailerName: 'Lidl' }],
        },
      ],
    });
    await page.goto('/volantini?scheda=volantini');
    await expect(await flyerRow(page, 'MD')).toHaveCount(1);
    await expect(shopsNav(page).getByRole('button', { name: /^MD/ })).toBeHidden({
      timeout: 10_000,
    });
    await expect(shopRows(page, 'Lidl')).toHaveCount(2);
  });

  test("un'insegna senza slug si sceglie per nome, anche dall'indirizzo", async ({ page }) => {
    const mercato = {
      ...EUROSPIN,
      id: 'mercato',
      retailerSlug: null,
      retailerName: 'Mercato Rossi',
    };
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [LIDL, mercato] } });
    await page.goto('/volantini?scheda=volantini');
    await expect(await flyerRow(page, 'Mercato Rossi')).toHaveCount(1);
    await page.reload();
    await expect(shopsNav(page).getByRole('button', { name: /^Mercato Rossi/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(shopRows(page, 'Mercato Rossi')).toHaveCount(1);
  });

  test('con un volantino solo il ventaglio dice «Vedi il volantino»', async ({ page }) => {
    await mockVolantiniApi(page, { flyers: { ...FLYERS, flyers: [LIDL] } });
    await page.goto('/volantini');
    await expect(page.getByRole('button', { name: 'Vedi il volantino' })).toBeVisible();
  });
});

test.describe('volantini: categorie', () => {
  const ALIMENTI = {
    id: 'cat-alimenti',
    name: 'Alimenti',
    icon: 'carrot',
    color: 'menta',
  } as const;
  const PULIZIA = {
    id: 'cat-pulizia',
    name: 'Pulizia casa',
    icon: 'spray-can',
    color: 'lavanda',
  } as const;
  const lastCategories = (mock: { puts: { path: string; body: unknown }[] }) =>
    mock.puts.filter((p) => p.path === '/api/volantini/categories').at(-1)?.body as
      | ProductCategories
      | undefined;
  const panel = (page: Page) => page.getByRole('navigation', { name: 'Categorie' });
  const filterButton = (page: Page, label: string) =>
    panel(page).getByRole('button', { name: new RegExp(`^${label},`) });
  const categoryAction = async (page: Page, name: string, action: 'Modifica' | 'Elimina') => {
    await panel(page)
      .getByRole('button', { name: `Azioni per ${name}` })
      .click();
    await page.getByRole('menuitem', { name: action }).click();
  };
  // Il pannello non scorre di lato e ogni ⋯ sta dentro il suo riquadro.
  const expectPanelFits = async (nav: Locator) => {
    const fit = await nav.evaluate((el) => {
      const viewport = el.closest<HTMLElement>('[data-slot=scroll-area-viewport]');
      if (!viewport) return null;
      const right = viewport.getBoundingClientRect().right;
      const menus = [...el.querySelectorAll('button[aria-label^="Azioni per"]')];
      return {
        sideways: viewport.scrollWidth - viewport.clientWidth,
        outside: menus.filter((b) => b.getBoundingClientRect().right > right + 0.5).length,
      };
    });
    expect(fit).toEqual({ sideways: 0, outside: 0 });
  };
  // L'avviso in vista: quello sostituito resta un attimo nel DOM mentre esce.
  const notice = (page: Page) => page.locator('[data-sonner-toast]:not([data-removed="true"])');
  const confirmDelete = (page: Page) =>
    page.getByRole('alertdialog').getByRole('button', { name: 'Sì, elimina' }).click();

  test('la pagina delle categorie: esempi e conteggi', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { applyPuts: true });
    await page.goto('/volantini');
    await page.getByRole('link', { name: 'Categorie', exact: true }).click();
    await expect(page).toHaveURL(/\/volantini\/categorie$/);
    await page.getByRole('button', { name: 'Aggiungi le categorie di esempio' }).click();
    await expect(panel(page).getByRole('button', { name: /^Azioni per / })).toHaveCount(6);
    await expect(filterButton(page, 'Alimenti')).toHaveAccessibleName('Alimenti, 0 prodotti');
    const alimenti = mock.state.categories.list.find((c) => c.name === 'Alimenti');
    mock.state.categories = { ...mock.state.categories, byProduct: { latte: alimenti?.id ?? '' } };
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(filterButton(page, 'Alimenti')).toHaveAccessibleName('Alimenti, 1 prodotto');
  });

  test('una categoria nuova con nome, icona e colore; un nome già usato non si salva', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await editor.getByLabel('Nome').fill('Pulizia');
    await editor.getByRole('button', { name: /^Icona/ }).click();
    await page.getByRole('radio', { name: 'spray' }).check();
    await expect(editor.getByRole('button', { name: 'Icona: spray' })).toBeVisible();
    await editor.getByRole('radio', { name: 'Lavanda' }).check();
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor).toBeHidden();
    await expect
      .poll(() => lastCategories(mock)?.list)
      .toEqual([expect.objectContaining({ name: 'Pulizia', icon: 'spray-can', color: 'lavanda' })]);
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    await editor.getByLabel('Nome').fill('pulìzia');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor.getByText("C'è già una categoria con questo nome.")).toBeVisible();
    expect(lastCategories(mock)?.list).toHaveLength(1);
  });

  test('Escape nel riquadro delle icone non chiude la finestrella', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await editor.getByRole('button', { name: /^Icona/ }).click();
    await expect(page.getByRole('radio', { name: 'spray' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('radio', { name: 'spray' })).toBeHidden();
    await expect(editor).toBeVisible();
  });

  test('la finestra del prodotto non ha Togli né Gestisci le categorie', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await expect(editor.getByRole('button', { name: 'Salva' })).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Annulla' })).toBeVisible();
    // Le × dei mattoncini («Togli «latte»») non tolgono il prodotto.
    await expect(editor.getByRole('button', { name: /^Togli(?! «)/ })).toHaveCount(0);
    await expect(editor.getByRole('link', { name: /Gestisci le categorie/ })).toHaveCount(0);
  });

  test('la categoria si sceglie anche dal prodotto e lo segue quando si rinomina', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI, PULIZIA], byProduct: {} } },
    });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await editor.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Alimenti' }).click();
    await editor.getByLabel('Nome').fill('latte intero');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(productRow(page, 'latte intero')).toContainText('Alimenti');
    await expect.poll(() => lastCategories(mock)?.byProduct['latte intero']).toBe(ALIMENTI.id);
  });

  test('cancellare una categoria la toglie ai prodotti', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI, PULIZIA], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini/categorie');
    await categoryAction(page, 'Alimenti', 'Elimina');
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toHaveAccessibleName('Eliminare «Alimenti»?');
    await expect(confirm).toHaveAccessibleDescription('I suoi prodotti restano senza categoria.');
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(confirm).toBeHidden();
    await expect.poll(() => lastCategories(mock)).toEqual({ list: [PULIZIA], byProduct: {} });
    await page.getByRole('link', { name: 'Torna a Volantini' }).click();
    await page.getByRole('link', { name: 'Preset', exact: true }).click();
    await expect(productRow(page, 'latte')).toBeVisible();
    await expect(productRow(page, 'latte')).not.toContainText('Alimenti');
  });

  test('raggruppa per categoria: una sezione per categoria, Senza categoria in fondo', async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      search: ricca(),
      state: { categories: { list: [ALIMENTI, PULIZIA], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini');
    const by = page.getByRole('group', { name: 'Raggruppa per' });
    await by.getByRole('button', { name: 'Categoria' }).click();
    await expect(by.getByRole('button', { name: 'Categoria' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.getByRole('navigation', { name: 'Categorie' }).getByRole('button'),
    ).toHaveText([/^Alimenti\s*3 offerte$/, /^Senza categoria\s*1 offerta$/]);
    await expect(page.getByRole('columnheader', { name: 'Negozio' })).toBeVisible();
    await expect(await section(page, /^Alimenti/)).toContainText('Latte di capra');
    await expect(await section(page, /^Senza categoria/)).toContainText('Pasta penne');
  });

  test('sul telefono la tabella delle categorie dice il nome, non solo l’icona', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini/categorie');
    const name = page.getByRole('row', { name: /latte/ }).getByText('Alimenti', { exact: true });
    expect((await name.boundingBox())?.width ?? 0).toBeGreaterThan(20);
    const header = page.getByRole('columnheader', { name: /Categoria/ }).getByText('Categoria');
    expect((await header.boundingBox())?.width ?? 0).toBeGreaterThan(20);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
  });

  test('sul telefono, con anche Categoria, i filtri non allargano la pagina', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini');
    await expect(
      page.getByRole('group', { name: 'Raggruppa per' }).getByRole('button', { name: 'Categoria' }),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
  });

  test('senza categorie il raggruppamento per categoria c’è e mette tutto in Senza categoria', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    const by = page.getByRole('group', { name: 'Raggruppa per' });
    await by.getByRole('button', { name: 'Categoria' }).click();
    await expect(
      page.getByRole('navigation', { name: 'Categorie' }).getByRole('button'),
    ).toHaveText([/^Senza categoria/]);
  });

  test('una vista per categoria salvata resta per categoria anche senza categorie', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'rc:volantini:offerte',
        JSON.stringify({ grouping: 'categoria', sort: 'prezzo' }),
      ),
    );
    await mockVolantiniApi(page, { search: ricca() });
    await page.goto('/volantini');
    await expect(
      page.getByRole('group', { name: 'Raggruppa per' }).getByRole('button', { name: 'Categoria' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('navigation', { name: 'Categorie' }).getByRole('button'),
    ).toHaveText([/^Senza categoria/]);
  });

  const PRIL = item({ productName: 'Pril piatti', price: 1.5, addedAt: 5, query: 'pril' });
  const conCategorie = {
    shoppingList: [{ ...LATTE, query: 'latte' }, PRIL, PANE],
    categories: {
      list: [PULIZIA, ALIMENTI],
      byProduct: { latte: ALIMENTI.id, pril: PULIZIA.id },
    },
  };

  test('nello scontrino le voci sono raggruppate per categoria', async ({ page }) => {
    await mockVolantiniApi(page, { state: conCategorie });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await expect(conad.getByRole('heading', { level: 4 })).toHaveText([
      'Alimenti',
      'Pulizia casa',
      'Senza categoria',
    ]);
    await expect(
      conad.getByRole('group', { name: 'Alimenti' }).getByRole('checkbox'),
    ).toHaveAccessibleName('Preso: Latte intero 1 l');
    await expect(
      conad.getByRole('group', { name: 'Pulizia casa' }).getByRole('checkbox'),
    ).toHaveAccessibleName('Preso: Pril piatti');
    await expect(
      conad.getByRole('group', { name: 'Senza categoria' }).getByRole('checkbox'),
    ).toHaveAccessibleName('Preso: Pane');
    await expect(conad).toContainText('2 da prendere su 3');
  });

  test('senza categorie lo scontrino è come prima', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: LISTA } });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await expect(conad.getByRole('checkbox')).toHaveCount(2);
    await expect(conad.getByRole('heading', { level: 4 })).toHaveCount(0);
  });

  test('sul telefono si vedono le intestazioni delle categorie', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page, { state: conCategorie });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    for (const name of ['Alimenti', 'Pulizia casa', 'Senza categoria'])
      await expect(conad.getByRole('heading', { level: 4, name })).toBeVisible();
  });

  test('rinominando verso un nome che ha già una categoria, il menu mostra quella', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page, {
      state: {
        categories: {
          list: [ALIMENTI, PULIZIA],
          byProduct: { latte: ALIMENTI.id, 'latte intero': PULIZIA.id },
        },
      },
    });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    const select = editor.getByRole('combobox', { name: 'Categoria' });
    await expect(select).toContainText('Alimenti');
    await editor.getByLabel('Nome').fill('latte intero');
    await expect(select).toContainText('Pulizia casa');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(productRow(page, 'latte intero')).toContainText('Pulizia casa');
    expect(lastCategories(mock)?.byProduct['latte intero'] ?? PULIZIA.id).toBe(PULIZIA.id);
  });

  test('uno scontrino senza voci con categoria non ha intestazioni', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: {
        shoppingList: LISTA,
        categories: { list: [ALIMENTI], byProduct: { pril: ALIMENTI.id } },
      },
    });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await expect(conad.getByRole('checkbox')).toHaveCount(2);
    await expect(conad.getByRole('heading', { level: 4 })).toHaveCount(0);
  });

  const THREE = {
    presets: [
      {
        id: 'spesa',
        name: 'Spesa',
        retailers: ['conad', 'lidl'],
        products: [{ name: 'latte' }, { name: 'pasta' }, { name: 'burro' }],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
  const products = (page: Page) => page.getByRole('table', { name: 'Prodotti' });
  const productRows = (page: Page) => products(page).locator('tbody tr');
  const pickAll = (page: Page) =>
    products(page).getByRole('checkbox', { name: 'Scegli tutti i prodotti visibili' });
  const pick = (page: Page, name: string) =>
    products(page).getByRole('checkbox', { name: `Scegli ${name}` });

  test('assegnare una categoria a più prodotti in un colpo', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI, PULIZIA], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await expect(productRows(page)).toHaveCount(3);
    for (const name of ['latte', 'pasta', 'burro']) await pick(page, name).click();
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await expect(bar).toContainText('3 scelti');
    await bar.getByRole('combobox', { name: 'Assegna a' }).click();
    await page.getByRole('option', { name: 'Alimenti' }).click();
    await expect
      .poll(() => lastCategories(mock)?.byProduct)
      .toEqual({
        latte: ALIMENTI.id,
        pasta: ALIMENTI.id,
        burro: ALIMENTI.id,
      });
    await expect(notice(page)).toContainText('3 prodotti spostati in Alimenti');
    await expect(bar).toBeHidden();
    await expect(pick(page, 'latte')).not.toBeChecked();
    await expect(filterButton(page, 'Alimenti')).toHaveAccessibleName('Alimenti, 3 prodotti');
    await page.getByRole('link', { name: 'Torna a Volantini' }).click();
    await page.getByRole('link', { name: 'Preset', exact: true }).click();
    await expect(productRow(page, 'latte')).toContainText('Alimenti');
  });

  test('senza niente di spuntato la barra non c’è', async ({ page }) => {
    await mockVolantiniApi(page, { state: THREE });
    await page.goto('/volantini/categorie');
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await expect(productRows(page)).toHaveCount(3);
    await expect(bar).toHaveCount(0);
    await pick(page, 'latte').click();
    await expect(bar).toContainText('1 scelto');
    await bar.getByRole('button', { name: 'Annulla la scelta' }).click();
    await expect(bar).toHaveCount(0);
    // La barra se ne va: il cursore torna sulla ricerca, non si perde.
    await expect(page.getByLabel('Cerca un prodotto')).toBeFocused();
  });

  test('Annulla nell’avviso rimette le categorie di prima e la scelta', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: {
        ...THREE,
        categories: { list: [ALIMENTI, PULIZIA], byProduct: { latte: PULIZIA.id } },
      },
    });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await pick(page, 'pasta').click();
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await bar.getByRole('combobox', { name: 'Assegna a' }).click();
    await page.getByRole('option', { name: 'Alimenti' }).click();
    await expect
      .poll(() => lastCategories(mock)?.byProduct)
      .toEqual({ latte: ALIMENTI.id, pasta: ALIMENTI.id });
    await expect(notice(page)).toContainText('2 prodotti spostati in Alimenti');
    await expect(page.getByLabel('Cerca un prodotto')).toBeFocused();
    await notice(page).getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => lastCategories(mock)?.byProduct).toEqual({ latte: PULIZIA.id });
    await expect(notice(page)).toHaveCount(0);
    await expect(bar).toContainText('2 scelti');
    await expect(pick(page, 'latte')).toBeChecked();
    await expect(pick(page, 'pasta')).toBeChecked();
    await expect(page.getByLabel('Cerca un prodotto')).toBeFocused();
  });

  // L'avviso sta sopra la barra: si possono usare insieme.
  const expectNoticeAboveBar = async (page: Page) => {
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await expect
      .poll(async () => {
        const n = await notice(page).boundingBox();
        const b = await bar.boundingBox();
        return n !== null && b !== null && n.y + n.height <= b.y;
      })
      .toBe(true);
  };
  const moveTo = async (page: Page, name: string, category = 'Alimenti') => {
    await pick(page, name).click();
    await page
      .getByRole('region', { name: 'Prodotti scelti' })
      .getByRole('combobox', { name: 'Assegna a' })
      .click();
    await page.getByRole('option', { name: category }).click();
    await page.mouse.move(0, 0);
  };

  test('l’avviso sta sopra la barra, che resta usabile; uno alla volta; via in 4 secondi', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await moveTo(page, 'latte');
    await expect(notice(page)).toContainText('1 prodotto spostato in Alimenti');
    await pick(page, 'pasta').click();
    await expect(bar).toContainText('1 scelto');
    await expect(notice(page)).toHaveCount(1);
    await expectNoticeAboveBar(page);
    await bar.getByRole('button', { name: 'Togli la categoria' }).click();
    // Prima il nuovo, poi il conto: subito dopo il clic c'è ancora solo il vecchio.
    await expect(notice(page).filter({ hasText: 'Categoria tolta a 1 prodotto' })).toBeVisible();
    await expect(notice(page)).toHaveCount(1);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2500);
    await expect(notice(page)).toHaveCount(1);
    await expect(notice(page)).toHaveCount(0, { timeout: 3000 });
  });

  for (const width of [768, 1280])
    test(`a ${width} px, in fondo alla pagina, l’avviso sta sopra la barra`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await mockVolantiniApi(page, {
        state: { ...THREE, categories: { list: [ALIMENTI], byProduct: {} } },
      });
      await page.goto('/volantini/categorie');
      await moveTo(page, 'latte');
      await pick(page, 'pasta').click();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expectNoticeAboveBar(page);
    });

  test('sul telefono l’avviso sta sopra la barra, che sta in due righe', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await moveTo(page, 'latte');
    await pick(page, 'pasta').click();
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await expect(bar).toContainText('1 scelto');
    expect((await bar.boundingBox())?.height).toBeLessThan(95);
    // In cima e in fondo alla pagina (dove sotto la tabella c'è il piè di pagina).
    for (const top of [true, false]) {
      await page.evaluate((t) => window.scrollTo(0, t ? 0 : document.body.scrollHeight), top);
      await expectNoticeAboveBar(page);
      await expect(notice(page)).toBeInViewport({ ratio: 1 });
    }
    // In fondo, la barra non copre l'ultimo prodotto.
    const last = await page.getByRole('row').last().boundingBox();
    const b = await bar.boundingBox();
    expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThanOrEqual(b?.y ?? 0);
  });

  test('Annulla con altri prodotti spuntati lascia la scelta com’è', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await moveTo(page, 'latte');
    await expect.poll(() => lastCategories(mock)?.byProduct).toEqual({ latte: ALIMENTI.id });
    await pick(page, 'pasta').click();
    await notice(page).getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => lastCategories(mock)?.byProduct).toEqual({});
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toContainText('1 scelto');
    await expect(pick(page, 'pasta')).toBeChecked();
    await expect(pick(page, 'latte')).not.toBeChecked();
  });

  test('togliere la categoria a più prodotti', async ({ page }) => {
    const all = { latte: ALIMENTI.id, pasta: ALIMENTI.id, burro: ALIMENTI.id };
    const mock = await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: all } },
    });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await pick(page, 'pasta').click();
    await page
      .getByRole('region', { name: 'Prodotti scelti' })
      .getByRole('button', { name: 'Togli la categoria' })
      .click();
    await expect.poll(() => lastCategories(mock)?.byProduct).toEqual({ burro: ALIMENTI.id });
    await expect(notice(page)).toContainText('Categoria tolta a 2 prodotti');
  });

  test('le spunte restano cambiando filtro; la spunta in testa sceglie i visibili', async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await filterButton(page, 'Senza categoria').click();
    await expect(productRows(page)).toHaveCount(2);
    await pickAll(page).click();
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toContainText('3 scelti');
    await filterButton(page, 'Tutti').click();
    for (const name of ['latte', 'pasta', 'burro']) await expect(pick(page, name)).toBeChecked();
  });

  test('la spunta in testa non sceglie quelli nascosti dal filtro', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: { latte: ALIMENTI.id } } },
    });
    await page.goto('/volantini/categorie');
    await filterButton(page, 'Senza categoria').click();
    await pickAll(page).click();
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toContainText('2 scelti');
    await filterButton(page, 'Tutti').click();
    await expect(pick(page, 'latte')).not.toBeChecked();
  });

  test('cercare un prodotto per nome', async ({ page }) => {
    await mockVolantiniApi(page, { state: THREE });
    await page.goto('/volantini/categorie');
    await page.getByLabel('Cerca un prodotto').fill('PAS');
    await expect(productRows(page)).toHaveCount(1);
    await expect(products(page)).toContainText('pasta');
    await page.getByLabel('Cerca un prodotto').fill('zzz');
    await expect(page.getByText('Nessun prodotto con questi filtri.')).toBeVisible();
  });

  test('il filtro su una categoria cancellata torna a Tutte', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI, PULIZIA], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await filterButton(page, 'Pulizia casa').click();
    await expect(page.getByText('Nessun prodotto con questi filtri.')).toBeVisible();
    await categoryAction(page, 'Pulizia casa', 'Elimina');
    await confirmDelete(page);
    await expect(productRows(page)).toHaveCount(3);
    await expect(filterButton(page, 'Tutti')).toHaveAttribute('aria-pressed', 'true');
  });

  test('senza prodotti nei preset la pagina lo dice', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: [] } });
    await page.goto('/volantini/categorie');
    await expect(
      page.getByText('Nessun prodotto nei preset: aggiungili dalle Offerte.'),
    ).toBeVisible();
  });

  test('sul telefono la pagina delle categorie non scorre di lato, anche con nomi lunghi', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const long = 'detersivo lavatrice concentrato al sapone di marsiglia';
    const LUNGA = { ...PULIZIA, id: 'cat-lunga', name: 'Prodotti per la casa e per il bucato ok' };
    await mockVolantiniApi(page, {
      state: {
        presets: [{ ...THREE.presets[0], products: [{ name: 'latte' }, { name: long }] }],
        categories: { list: [ALIMENTI, LUNGA], byProduct: { [long]: LUNGA.id } },
      },
    });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await pick(page, long).click();
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toBeVisible();
    const width = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await width()).toBeLessThanOrEqual(360);
    await page.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: LUNGA.name }).click();
    await expect(productRows(page)).toHaveCount(1);
    expect(await width()).toBeLessThanOrEqual(360);
  });

  test('un prodotto spuntato che sparisce dai preset non riceve la categoria', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await pick(page, 'pasta').click();
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await expect(bar).toContainText('2 scelti');
    mock.state.presets = [
      { ...THREE.presets[0], products: [{ name: 'latte' }, { name: 'penne' }, { name: 'burro' }] },
    ];
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(products(page)).toContainText('penne');
    await expect(bar).toContainText('1 scelto');
    await bar.getByRole('combobox', { name: 'Assegna a' }).click();
    await page.getByRole('option', { name: 'Alimenti' }).click();
    await expect.poll(() => lastCategories(mock)?.byProduct).toEqual({ latte: ALIMENTI.id });
    await expect(notice(page)).toContainText('1 prodotto spostato in Alimenti');
  });

  test('le icone si scorrono con le frecce; Invio sceglie e chiude', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    // Da tastiera: il riquadro si apre con Invio.
    await editor.getByRole('button', { name: /^Icona/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('radio', { name: 'etichetta' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    // Oltre l'animazione di chiusura: una freccia non deve chiudere il riquadro.
    await page.waitForTimeout(300);
    await expect(page.getByRole('radio', { name: 'cestino' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'carota' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('radio', { name: 'carota' })).toBeHidden();
    await expect(editor.getByRole('button', { name: 'Icona: carota' })).toBeVisible();
    await expect(editor).toBeVisible();
  });

  test('chiudendo la modifica non lampeggia «Nuova categoria»; una nuova parte vuota', async ({
    page,
  }) => {
    await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await categoryAction(page, 'Alimenti', 'Modifica');
    const editor = page.getByRole('dialog', { name: 'Modifica categoria' });
    await expect(editor).toBeVisible();
    await page.evaluate(() => {
      const w = window as unknown as { titles: string[] };
      w.titles = [];
      new MutationObserver(() => {
        const title = document.querySelector('[role="dialog"] h2')?.textContent;
        if (title) w.titles.push(title);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await editor.getByRole('button', { name: 'Annulla' }).click();
    await expect(editor).toBeHidden();
    const titles = await page.evaluate(() => (window as unknown as { titles: string[] }).titles);
    expect(titles).not.toContain('Nuova categoria');
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    const fresh = page.getByRole('dialog', { name: 'Nuova categoria' });
    await fresh.getByLabel('Nome').fill('Prova');
    await fresh.getByRole('button', { name: 'Annulla' }).click();
    await expect(fresh).toBeHidden();
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    await expect(fresh.getByLabel('Nome')).toHaveValue('');
  });

  test('la finestrella si apre sul nome; un nome vuoto lo dice al campo', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await page.getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await expect(editor.getByLabel('Nome')).toBeFocused();
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor.getByLabel('Nome')).toHaveAccessibleDescription('Scrivi un nome.');
  });

  test('cancellata una categoria, il focus torna su «Nuova categoria»', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { categories: { list: [ALIMENTI, PULIZIA], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await categoryAction(page, 'Alimenti', 'Elimina');
    await confirmDelete(page);
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Nuova categoria' })).toBeFocused();
  });

  test('un prodotto che sparisce e torna non è più spuntato', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: THREE });
    await page.goto('/volantini/categorie');
    await pick(page, 'latte').click();
    await pick(page, 'pasta').click();
    const refresh = () =>
      page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    mock.state.presets = [
      { ...THREE.presets[0], products: [{ name: 'latte' }, { name: 'penne' }, { name: 'burro' }] },
    ];
    await refresh();
    await expect(products(page)).toContainText('penne');
    mock.state.presets = THREE.presets;
    await refresh();
    await expect(products(page)).toContainText('pasta');
    await expect(pick(page, 'pasta')).not.toBeChecked();
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toContainText('1 scelto');
  });

  test("con 25 categorie non si può crearne un'altra", async ({ page }) => {
    const list = Array.from({ length: 25 }, (_, i) => ({
      ...ALIMENTI,
      id: `cat-${i}`,
      name: `Categoria ${i}`,
    }));
    await mockVolantiniApi(page, { state: { categories: { list, byProduct: {} } } });
    await page.goto('/volantini/categorie');
    await expect(page.getByText('Categoria 24').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuova categoria' })).toHaveCount(0);
  });

  test('il pannello filtra i prodotti e mostra i conteggi', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: {
        ...THREE,
        categories: {
          list: [ALIMENTI, PULIZIA],
          byProduct: { latte: ALIMENTI.id, burro: ALIMENTI.id },
        },
      },
    });
    await page.goto('/volantini/categorie');
    await expect(filterButton(page, 'Tutti')).toHaveAccessibleName('Tutti, 3 prodotti');
    await expect(filterButton(page, 'Senza categoria')).toHaveAccessibleName(
      'Senza categoria, 1 prodotto',
    );
    await expect(filterButton(page, 'Alimenti')).toHaveAccessibleName('Alimenti, 2 prodotti');
    await expect(filterButton(page, 'Pulizia casa')).toHaveAccessibleName(
      'Pulizia casa, 0 prodotti',
    );
    await expect(filterButton(page, 'Tutti')).toHaveAttribute('aria-pressed', 'true');
    await filterButton(page, 'Alimenti').click();
    await expect(filterButton(page, 'Alimenti')).toHaveAttribute('aria-pressed', 'true');
    await expect(productRows(page)).toHaveCount(2);
    await expect(products(page)).not.toContainText('pasta');
  });

  test('la finestrella di modifica non ha più Elimina', async ({ page }) => {
    await mockVolantiniApi(page, { state: { categories: { list: [ALIMENTI], byProduct: {} } } });
    await page.goto('/volantini/categorie');
    await categoryAction(page, 'Alimenti', 'Modifica');
    const editor = page.getByRole('dialog', { name: 'Modifica categoria' });
    await expect(editor.getByRole('button', { name: 'Salva' })).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Elimina' })).toHaveCount(0);
  });

  test('sul telefono il filtro è un menu e le categorie stanno in un drawer', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const LUNGA = { ...PULIZIA, id: 'cat-lunga', name: 'PRODOTTI PER LA CASA E PER IL BUCATO OK!' };
    await mockVolantiniApi(page, {
      state: {
        ...THREE,
        categories: { list: [ALIMENTI, LUNGA], byProduct: { latte: ALIMENTI.id } },
      },
    });
    await page.goto('/volantini/categorie');
    await expect(panel(page)).toBeHidden();
    await page.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Alimenti' }).click();
    await expect(productRows(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Categorie', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Categorie' });
    await expect(drawer.getByRole('navigation', { name: 'Categorie' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await expectPanelFits(drawer.getByRole('navigation', { name: 'Categorie' }));
    await drawer.getByRole('button', { name: 'Azioni per Alimenti' }).click();
    await page.getByRole('menuitem', { name: 'Modifica' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Modifica categoria' })).toBeVisible();
  });

  test('la spunta in testa sceglie e toglie solo i visibili, e appare a metà', async ({ page }) => {
    await mockVolantiniApi(page, { state: THREE });
    await page.goto('/volantini/categorie');
    const bar = page.getByRole('region', { name: 'Prodotti scelti' });
    await pick(page, 'burro').click();
    await expect(pickAll(page)).toHaveAttribute('aria-checked', 'mixed');
    await page.getByLabel('Cerca un prodotto').fill('a');
    await expect(productRows(page)).toHaveCount(2);
    await pickAll(page).click();
    await expect(bar).toContainText('3 scelti');
    await pickAll(page).click();
    await expect(bar).toContainText('1 scelto');
    await page.getByLabel('Cerca un prodotto').fill('');
    await expect(pick(page, 'burro')).toBeChecked();
    await expect(pickAll(page)).toHaveAttribute('aria-checked', 'mixed');
  });

  test('ordinare per categoria; senza categoria resta in fondo nei due versi', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: {
        ...THREE,
        categories: {
          list: [ALIMENTI, PULIZIA],
          byProduct: { latte: ALIMENTI.id, burro: PULIZIA.id },
        },
      },
    });
    await page.goto('/volantini/categorie');
    await expect(productRows(page)).toHaveText([/burro/, /latte/, /pasta/]);
    await products(page).getByRole('button', { name: 'Categoria' }).click();
    await expect(productRows(page)).toHaveText([/latte/, /burro/, /pasta/]);
    await expect(products(page).getByRole('columnheader', { name: 'Categoria' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await products(page).getByRole('button', { name: 'Categoria' }).click();
    await expect(productRows(page)).toHaveText([/burro/, /latte/, /pasta/]);
    await expect(products(page).getByRole('columnheader', { name: 'Categoria' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  test('il primo tocco su Categoria ordina dalla A anche se in cima non ne hanno', async ({
    page,
  }) => {
    const plain = Array.from({ length: 12 }, (_, i) => `arancia ${i + 1}`);
    await mockVolantiniApi(page, {
      state: {
        presets: [
          {
            ...THREE.presets[0],
            products: [...plain, 'zucca', 'zucchero'].map((name) => ({ name })),
          },
        ],
        categories: {
          list: [ALIMENTI, PULIZIA],
          byProduct: { zucca: PULIZIA.id, zucchero: ALIMENTI.id },
        },
      },
    });
    await page.goto('/volantini/categorie');
    await products(page).getByRole('button', { name: 'Categoria' }).click();
    await expect(products(page).getByRole('columnheader', { name: 'Categoria' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await expect(productRows(page).nth(0)).toContainText('zucchero');
    await expect(productRows(page).nth(1)).toContainText('zucca');
  });

  for (const [width, height] of [
    [1280, 720],
    [360, 740],
  ] as const) {
    test(`a ${width}×${height} la riga delle azioni si vede senza scorrere la pagina`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await mockVolantiniApi(page, { state: THREE });
      await page.goto('/volantini/categorie');
      // La prima riga: a 740 px la seconda sta sul bordo dello schermo, e per cliccarla
      // Playwright farebbe scorrere la pagina da sé.
      await pick(page, 'burro').click();
      const bar = page.getByRole('region', { name: 'Prodotti scelti' });
      await expect(bar).toContainText('1 scelto');
      await expect(bar).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  }

  test('Nuova categoria sta in cima al pannello', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI, PULIZIA], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    const fresh = page.getByRole('button', { name: 'Nuova categoria' });
    await expect(fresh).toBeInViewport({ ratio: 1 });
    const top = async (l: Locator) => (await l.boundingBox())?.y ?? Number.POSITIVE_INFINITY;
    expect(await top(fresh)).toBeLessThan(await top(filterButton(page, 'Tutti')));
  });

  test('nomi lunghi nel pannello: conteggi e menu restano dentro', async ({ page }) => {
    const LUNGA = { ...PULIZIA, id: 'cat-lunga', name: 'Prodotti per la casa e per il bucato ok' };
    await mockVolantiniApi(page, {
      state: { ...THREE, categories: { list: [ALIMENTI, LUNGA], byProduct: {} } },
    });
    await page.goto('/volantini/categorie');
    await expect(panel(page)).toBeVisible();
    await expectPanelFits(panel(page));
  });

  test('toccare una riga la spunta; la casella cambia una volta sola', async ({ page }) => {
    await mockVolantiniApi(page, { state: THREE });
    await page.goto('/volantini/categorie');
    await productRows(page).filter({ hasText: 'pasta' }).getByText('pasta').click();
    await expect(pick(page, 'pasta')).toBeChecked();
    await pick(page, 'pasta').click();
    await expect(pick(page, 'pasta')).not.toBeChecked();
    await pick(page, 'latte').click();
    await expect(pick(page, 'latte')).toBeChecked();
  });

  test('300 prodotti: la tabella scorre dentro e la pagina non si allunga', async ({ page }) => {
    const names = Array.from(
      { length: 300 },
      (_, i) => `prodotto ${String(i + 1).padStart(3, '0')}`,
    );
    await mockVolantiniApi(page, {
      state: { presets: [{ ...THREE.presets[0], products: names.map((name) => ({ name })) }] },
    });
    await page.goto('/volantini/categorie');
    await expect(productRows(page)).toHaveCount(300);
    const box = await products(page).evaluate((table) => {
      let el: HTMLElement | null = table.parentElement;
      while (el && !['auto', 'scroll'].includes(getComputedStyle(el).overflowY))
        el = el.parentElement;
      return el && { scroll: el.scrollHeight, client: el.clientHeight };
    });
    expect(box?.scroll).toBeGreaterThan(box?.client ?? Number.POSITIVE_INFINITY);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(2200);
  });

  test("due schede: una categoria data in una si vede nell'altra", async ({ context }) => {
    await mockVolantiniApi(context, {
      applyPuts: true,
      state: { categories: { list: [ALIMENTI], byProduct: {} } },
    });
    const one = await context.newPage();
    const two = await context.newPage();
    await one.goto('/volantini/preset');
    await two.goto('/volantini/preset');
    await expect(two.getByRole('button', { name: 'Modifica latte' })).toBeVisible();
    await one.getByRole('button', { name: 'Modifica latte' }).click();
    const rule = one.getByRole('dialog', { name: 'Modifica «latte»' });
    await rule.getByRole('combobox', { name: 'Categoria' }).click();
    await one.getByRole('option', { name: 'Alimenti' }).click();
    await rule.getByRole('button', { name: 'Salva' }).click();
    await expect(productRow(two, 'latte')).toContainText('Alimenti');
  });
});

/** Due preset: Spesa da Conad, Discount da Lidl; latte in entrambi, con parole diverse. */
const TWO_PRESETS: Preset[] = [
  {
    id: 'spesa',
    name: 'Spesa',
    retailers: ['conad'],
    products: [{ name: 'latte' }, { name: 'pasta' }],
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'discount',
    name: 'Discount',
    retailers: ['lidl'],
    products: [{ name: 'latte', expression: 'latte -soia' }, { name: 'caffè' }],
    createdAt: 2,
    updatedAt: 2,
  },
];

/** Cosa trova ogni negozio per ogni prodotto cercato. */
const FOUND: Record<string, Record<string, Product>> = {
  conad: {
    latte: { name: 'Latte di soia', imageUrl: null, price: 1.5, query: 'latte', page: 4 },
    pasta: { name: 'Pasta 500 g', imageUrl: null, price: 0.79, query: 'pasta', page: 6 },
  },
  lidl: {
    latte: { name: 'Latte intero 1 l', imageUrl: null, price: 1.09, query: 'latte', page: 2 },
    caffè: { name: 'Caffè 250 g', imageUrl: null, price: 2.99, query: 'caffè', page: 5 },
  },
};

/** Risponde dal corpo: un volantino per negozio cercato, con quello che trova lì. */
const byBody = (body: SearchBody): SearchResult => {
  const [conad, lidl] = SEARCH.flyers;
  if (!conad || !lidl) throw new Error('il mock ha due volantini');
  return {
    flyers: body.retailers.map((r) => ({
      ...(r.slug === 'conad' ? conad : lidl),
      products: body.products.flatMap((p) => {
        const found = FOUND[r.slug ?? '']?.[p.name];
        return found ? [found] : [];
      }),
    })),
    notDownloaded: 0,
  };
};

/** I corpi delle ricerche fatte: negozi e prodotti, per confrontarli. */
const searchBodies = (mock: { posts: { path: string; body: unknown }[] }) =>
  mock.posts
    .filter((p) => p.path === '/api/volantini/search')
    .map((p) => {
      const b = p.body as SearchBody;
      return JSON.stringify([b.retailers.map((r) => r.slug), b.products]);
    });

const productsNav = (page: Page) => page.getByRole('navigation', { name: 'Prodotti' });

test.describe('Volantini: preset insieme', () => {
  test('cerca in tutti i preset, ognuno nei suoi negozi', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: TWO_PRESETS },
      searchFor: byBody,
    });
    await page.goto('/volantini');
    await productsNav(page).getByRole('button', { name: /caffè/i }).click();
    await expect(offer(page, 'Caffè 250 g')).toBeVisible();
    const bodies = searchBodies(mock);
    expect(bodies).toContain(JSON.stringify([['conad'], [{ name: 'latte' }, { name: 'pasta' }]]));
    expect(bodies).toContain(
      JSON.stringify([['lidl'], [{ name: 'latte', expression: 'latte -soia' }, { name: 'caffè' }]]),
    );
  });

  test('un preset senza negozi non blocca la ricerca degli altri', async ({ page }) => {
    const [spesa, discount] = TWO_PRESETS;
    if (!spesa || !discount) throw new Error('due preset');
    await mockVolantiniApi(page, {
      state: { presets: [{ ...spesa, retailers: [] }, discount] },
      searchFor: byBody,
    });
    await page.goto('/volantini');
    await productsNav(page).getByRole('button', { name: /caffè/i }).click();
    await expect(offer(page, 'Caffè 250 g')).toBeVisible();
    await expect(page.getByText('I preset non hanno negozi')).toHaveCount(0);
  });

  test('le offerte di tutti i preset, una voce per prodotto', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS }, searchFor: byBody });
    await page.goto('/volantini');
    const nav = productsNav(page);
    await expect(nav.getByRole('button')).toHaveCount(3);
    await expect(nav.getByRole('button', { name: /latte/i })).toContainText('Discount, Spesa');
    await expect(nav.getByRole('button', { name: /caffè/i })).toContainText('Discount');
    await expect(nav.getByRole('button', { name: /pasta/i })).toContainText('Spesa');
    await nav.getByRole('button', { name: /latte/i }).click();
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
    // Il soia viene dalla regola di Spesa (Conad), che non lo esclude.
    await expect(offer(page, 'Latte di soia')).toBeVisible();
  });

  test('il filtro per preset restringe ai suoi prodotti e negozi', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS }, searchFor: byBody });
    await page.goto('/volantini');
    const nav = productsNav(page);
    await expect(nav.getByRole('button')).toHaveCount(3);
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await expect(nav.getByRole('button')).toHaveCount(2);
    await nav.getByRole('button', { name: /latte/i }).click();
    await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
    await expect(page.getByRole('tabpanel').getByText('Latte di soia')).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Tutti' }).click();
    await expect(nav.getByRole('button')).toHaveCount(3);
  });

  test('un preset scelto nel filtro che sparisce riporta a Tutti', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: TWO_PRESETS },
      searchFor: byBody,
    });
    await page.goto('/volantini');
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await expect(productsNav(page).getByRole('button')).toHaveCount(2);
    // Un'altra scheda cancella Discount: questa rilegge tornando in vista.
    const [spesa, third] = [TWO_PRESETS[0], { ...TWO_PRESETS[1], id: 'altro', name: 'Altro' }];
    if (!spesa) throw new Error('due preset');
    mock.state.presets = [spesa, third as Preset];
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByRole('combobox', { name: 'Preset', exact: true })).toHaveText(/Tutti/);
    await expect(productsNav(page).getByRole('button', { name: /pasta/i })).toBeVisible();
  });

  test('aggiungere un prodotto lo mette nel preset scelto', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: { presets: TWO_PRESETS },
      searchFor: byBody,
    });
    const products = () => {
      const body = mock.puts.findLast((p) => p.path === '/api/volantini/presets')?.body as
        | { presets: Preset[] }
        | undefined;
      return body?.presets.map((p) => [p.id, p.products.map((r) => r.name)]);
    };
    await page.goto('/volantini');
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    // Di partenza il preset del filtro.
    const preset = dialog.getByRole('combobox', { name: 'Preset' });
    await expect(preset).toContainText('Discount');
    // Discount ha già il caffè: non si aggiunge; in Spesa sì.
    await dialog.getByLabel('Nome').fill('caffè');
    await expect(dialog.getByText("C'è già un prodotto con questo nome")).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Aggiungi', exact: true })).toBeDisabled();
    await preset.click();
    await page.getByRole('option', { name: 'Spesa' }).click();
    await expect(dialog.getByText("C'è già un prodotto con questo nome")).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Aggiungi', exact: true })).toBeEnabled();

    await dialog.getByLabel('Nome').fill('yogurt');
    await preset.click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(products).toEqual([
      ['spesa', ['latte', 'pasta']],
      ['discount', ['latte', 'caffè', 'yogurt']],
    ]);
    await expect(page.getByText('Aggiunto «yogurt» a Discount.')).toBeVisible();
  });

  test('con un preset solo la finestra mostra lo stesso il preset', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await expect(dialog.getByLabel('Nome')).toBeVisible();
    // Le parti non spariscono secondo i dati: il campo c'è, con l'unico preset.
    await expect(dialog.getByRole('combobox', { name: 'Preset' })).toHaveText(/Spesa/);
  });

  test('nelle Categorie ogni prodotto dice i suoi preset, e si filtra per preset', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini/categorie');
    const table = page.getByRole('table', { name: 'Prodotti' });
    const row = (name: string) =>
      table
        .getByRole('row')
        .filter({ has: page.getByRole('checkbox', { name: `Scegli ${name}`, exact: true }) });
    await expect(row('latte')).toContainText('Discount, Spesa');
    await expect(row('pasta')).toContainText('Spesa');
    await expect(row('pasta')).not.toContainText('Discount');

    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await expect(row('pasta')).toHaveCount(0);
    await expect(row('latte')).toBeVisible();
    await expect(row('caffè')).toBeVisible();
    // «Scegli tutti» prende i prodotti di quel preset: una categoria a tutto il preset.
    await page.getByRole('checkbox', { name: 'Scegli tutti i prodotti visibili' }).click();
    await expect(page.getByRole('region', { name: 'Prodotti scelti' })).toContainText('2 scelti');
  });

  test('nelle Categorie, con un preset solo, ci sono il menu e il preset sotto i prodotti', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await expect(page.getByRole('checkbox', { name: 'Scegli latte' })).toBeVisible();
    // Il filtro è un menu: c'è anche con un preset solo.
    const menu = page.getByRole('combobox', { name: 'Preset', exact: true });
    await expect(menu).toHaveText(/Tutti/);
    await menu.click();
    await expect(page.getByRole('option')).toHaveText(['Tutti', 'Spesa']);
    await page.keyboard.press('Escape');
    await expect(
      page
        .getByRole('table', { name: 'Prodotti' })
        .getByRole('row')
        .filter({ has: page.getByRole('checkbox', { name: 'Scegli latte', exact: true }) }),
    ).toContainText('Spesa');
  });

  test('il preset della finestra sparito ripiega sul primo', async ({ page }) => {
    const mock = await mockVolantiniApi(page, {
      state: {
        presets: [
          ...TWO_PRESETS,
          {
            id: 'bevande',
            name: 'Bevande',
            retailers: ['conad'],
            products: [{ name: 'latte' }, { name: 'pasta' }],
            createdAt: 3,
            updatedAt: 3,
          },
        ],
      },
      searchFor: byBody,
      applyPuts: true,
    });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    const preset = dialog.getByRole('combobox', { name: 'Preset' });
    await preset.click();
    await page.getByRole('option', { name: 'Discount' }).click();
    await expect(preset).toContainText('Discount');
    // Un'altra scheda cancella Discount.
    mock.state.presets = mock.state.presets.filter((p) => p.id !== 'discount');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(preset).toContainText('Bevande');
    await dialog.getByLabel('Nome').fill('acqua');
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect
      .poll(() => mock.state.presets.find((p) => p.id === 'bevande')?.products.map((r) => r.name))
      .toEqual(['latte', 'pasta', 'acqua']);
  });

  test("raggruppando per negozio la nota dice i preset dell'insegna", async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS }, searchFor: byBody });
    await page.goto('/volantini');
    await page
      .getByRole('group', { name: 'Raggruppa per' })
      .getByRole('button', { name: 'Negozio' })
      .click();
    const shops = page.getByRole('navigation', { name: 'Negozi' });
    await expect(shops.getByRole('button', { name: /Lidl/ })).toContainText('Discount');
    await expect(shops.getByRole('button', { name: /Conad/ })).toContainText('Spesa');
  });

  test('una ricerca che fallisce lo dice e si può riprovare', async ({ page }) => {
    await mockVolantiniApi(page, {
      state: { presets: TWO_PRESETS },
      searchFor: byBody,
      failSearch: (body) => body.retailers.some((r) => r.slug === 'lidl'),
    });
    await page.goto('/volantini');
    await expect(page.getByText(/La ricerca non è riuscita/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Riprova la ricerca' })).toBeVisible();
  });
});

const WARNING = (n: number) =>
  `Leggo i volantini di tutte le insegne dei preset (ora ${n}): ogni insegna in più allunga la lettura dei volantini nuovi.`;

test.describe('Volantini: la scheda per preset', () => {
  test('sotto ogni insegna i suoi preset', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini?scheda=volantini');
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toContainText('Spesa');
    await expect(shopsNav(page).getByRole('button', { name: /^Lidl/ })).toContainText('Discount');
  });

  test('il filtro per preset restringe insegne, numeri e Leggi i nuovi', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini?scheda=volantini');
    // Eurospin, da leggere, non sta in nessuno dei due preset: lo conta solo «Tutti».
    await expect(page.getByRole('button', { name: 'Leggi il nuovo' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Spesa' }).click();
    await expect(shopsNav(page).getByRole('button')).toHaveCount(1);
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toBeVisible();
    await expectStatusCount(page, /^Tutti/, '1');
    await expect(page.getByRole('button', { name: 'Leggi il nuovo' })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Tutti' }).click();
    await expectStatusCount(page, /^Tutti/, '5');
  });

  test('un preset senza volantini scelto nel filtro lo dice', async ({ page }) => {
    const empty: Preset = {
      ...TWO_PRESETS[0],
      id: 'vuoto',
      name: 'Vuoto',
      retailers: [],
    } as Preset;
    await mockVolantiniApi(page, { state: { presets: [...TWO_PRESETS, empty] } });
    await page.goto('/volantini?scheda=volantini');
    await page.getByRole('combobox', { name: 'Preset', exact: true }).click();
    await page.getByRole('option', { name: 'Vuoto' }).click();
    await expect(page.getByText('Nessun volantino per le insegne di questo preset.')).toBeVisible();
  });

  test('con un preset solo la scheda ha il filtro per preset e i preset sotto le insegne', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toBeVisible();
    // Il filtro è un menu: c'è anche con un preset solo.
    const menu = page.getByRole('combobox', { name: 'Preset', exact: true });
    await expect(menu).toHaveText(/Tutti/);
    await menu.click();
    await expect(page.getByRole('option')).toHaveText(['Tutti', 'Spesa']);
    await page.keyboard.press('Escape');
    await expect(shopsNav(page).getByRole('button', { name: /^Conad/ })).toContainText('Spesa');
  });
});

test('con un negozio solo il filtro dei negozi resta', async ({ page }) => {
  const [conad] = SEARCH.flyers;
  if (!conad) throw new Error('fixture');
  await mockVolantiniApi(page, { search: { ...SEARCH, flyers: [conad] } });
  await page.goto('/volantini');
  await expect(offer(page, 'Latte intero 1 l')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Negozi\b/ })).toContainText('tutti');
});

test('con un preset solo ci sono il filtro per preset e i preset sotto i prodotti', async ({
  page,
}) => {
  await mockVolantiniApi(page);
  await page.goto('/volantini');
  const nav = productsNav(page);
  await expect(nav.getByRole('button', { name: /latte/i })).toContainText('Spesa');
  // Il filtro è un menu: c'è anche con un preset solo.
  const menu = page.getByRole('combobox', { name: 'Preset', exact: true });
  await expect(menu).toHaveText(/Tutti/);
  await menu.click();
  await expect(page.getByRole('option')).toHaveText(['Tutti', 'Spesa']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Aggiungilo al preset' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Cosa cerco' })).toHaveCount(0);
});

test.describe('Volantini: pagina Preset', () => {
  test('il link Preset porta alla pagina, che mostra un riquadro per preset', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini');
    await page.getByRole('link', { name: 'Preset', exact: true }).click();
    await expect(page).toHaveURL(/\/volantini\/preset$/);
    const cards = page.getByRole('region');
    await expect(cards.first()).toHaveAccessibleName('Discount');
    await expect(cards.nth(1)).toHaveAccessibleName('Spesa');
    const discount = page.getByRole('region', { name: 'Discount' });
    await expect(discount.getByText('Lidl')).toBeVisible();
    await expect(
      discount.getByRole('button', { name: 'Modifica caffè', exact: true }),
    ).toBeVisible();
    const spesa = page.getByRole('region', { name: 'Spesa' });
    await expect(spesa.getByText('Conad')).toBeVisible();
    await expect(spesa.getByRole('button', { name: 'Modifica pasta', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Torna a Volantini' })).toHaveAttribute(
      'href',
      '/volantini',
    );
  });

  test('nuovo preset dalla pagina', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Nuovo preset' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo preset' });
    await dialog.getByLabel('Nome').fill('Bevande');
    await dialog.getByRole('button', { name: 'Crea' }).click();
    await expect(page.getByRole('region', { name: 'Bevande' })).toBeVisible();
    await expect
      .poll(
        () =>
          (
            mock.puts.findLast((p) => p.path === '/api/volantini/presets')?.body as
              | { presets: unknown[] }
              | undefined
          )?.presets.length,
      )
      .toBe(3);
  });

  test("l'anteprima di una regola conta nei negozi del suo preset", async ({ page }) => {
    const mock = await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini/preset');
    await page
      .getByRole('region', { name: 'Discount' })
      .getByRole('button', { name: 'Modifica latte', exact: true })
      .click();
    await expect
      .poll(() =>
        mock.posts
          .filter((p) => p.path === '/api/volantini/search')
          .map((p) => (p.body as SearchBody).retailers.map((r) => r.slug).join(',')),
      )
      .toContain('lidl');
    const slugs = mock.posts
      .filter((p) => p.path === '/api/volantini/search')
      .map((p) => (p.body as SearchBody).retailers.map((r) => r.slug).join(','));
    expect(slugs).not.toContain('conad');
  });

  test("l'avviso dice quante insegne si leggono", async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: TWO_PRESETS } });
    await page.goto('/volantini/preset');
    await page
      .getByRole('region', { name: 'Spesa' })
      .getByRole('button', { name: 'Aggiungi negozi' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await expect(dialog.getByText(WARNING(2))).toBeVisible();
    await dialog.getByRole('button', { name: 'Togli Conad' }).click();
    await expect(dialog.getByText(WARNING(1))).toBeVisible();
  });

  test('senza preset la pagina invita a crearne uno', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: [] } });
    await page.goto('/volantini/preset');
    await expect(page.getByRole('heading', { name: 'Preset', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/volantini\/preset$/);
    await page.getByRole('button', { name: 'Crea il primo preset' }).click();
    await expect(page.getByRole('dialog', { name: 'Nuovo preset' })).toBeVisible();
  });
});

const shop = (name: string, slug: string, category = 'iper-e-super'): Retailer => ({
  name,
  slug,
  imageUrl: `https://img.test/${slug}.png`,
  category: { name: category, url: `https://www.doveconviene.it/${category}` },
  kind: 'store',
});

test.describe('Volantini: scelta dei negozi', () => {
  const CATALOG = [
    shop('A&O', 'a-o'),
    shop('Pet Store Conad', 'pet-store-conad', 'animali'),
    shop('Conad', 'conad'),
    shop('Conad City', 'conad-city'),
    shop('Lidl', 'lidl', 'discount'),
  ];
  const openShops = async (page: Page) => {
    const mock = await mockVolantiniApi(page, { catalog: { retailers: CATALOG } });
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: [] }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    return {
      mock,
      dialog,
      search: dialog.getByRole('textbox', { name: 'Cerca un negozio da aggiungere' }),
    };
  };

  test('cercando «conad» e premendo Invio si aggiunge Conad, non «Pet Store Conad»', async ({
    page,
  }) => {
    const { dialog, search } = await openShops(page);
    await search.fill('conad');
    await search.press('Enter');
    await expect(dialog.getByRole('button', { name: 'Togli Conad', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Togli Pet Store Conad' })).toHaveCount(0);
  });

  test('prima di cercare propone le catene più diffuse, non le prime in ordine alfabetico', async ({
    page,
  }) => {
    const { dialog } = await openShops(page);
    await expect(dialog.getByText('Le più diffuse')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Conad', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Lidl', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'A&O', exact: true })).toHaveCount(0);
  });

  test('con le catene più diffuse già tutte scelte, dice di cercare le altre', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { catalog: { retailers: CATALOG } });
    mock.state.presets = mock.state.presets.map((p) => ({ ...p, retailers: ['conad', 'lidl'] }));
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi negozi' }).click();
    const dialog = page.getByRole('dialog', { name: 'Negozi di «Spesa»' });
    await expect(
      dialog.getByText('Le hai già scelte tutte: cerca le altre per nome.'),
    ).toBeVisible();
  });

  test('aggiunto un negozio con un clic, scrivendo si comincia una ricerca nuova', async ({
    page,
  }) => {
    const { dialog, search } = await openShops(page);
    await search.fill('conad');
    await dialog.getByRole('button', { name: 'Conad', exact: true }).click();
    await expect(search).toBeFocused();
    // La ricerca resta, per aggiungere anche Conad City…
    await expect(dialog.getByRole('button', { name: 'Conad City', exact: true })).toBeVisible();
    // …ma è selezionata: scrivendo la si sostituisce.
    await page.keyboard.type('lid');
    await expect(search).toHaveValue('lid');
    await expect(dialog.getByRole('button', { name: 'Lidl', exact: true })).toBeVisible();
  });
});

test.describe('Volantini: giro da utente', () => {
  test('cambiata la data di un acquisto, il fuoco torna su Correggi', async ({ page }) => {
    await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    await trips(page).first().getByRole('button', { name: 'Correggi Burro 250 g' }).click();
    await page.getByLabel('Data').fill(day(-5));
    await page.getByRole('button', { name: 'Salva' }).click();
    // Passa a un'altra spesa, ma il fuoco la segue.
    await expect(trips(page)).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Correggi Burro 250 g' })).toBeFocused();
  });

  test("un'eliminazione non riuscita lascia aperta la conferma, con l'errore", async ({ page }) => {
    const mock = await mockVolantiniApi(page, { purchases: ACQUISTI, failDeletes: 1 });
    await page.goto('/volantini?scheda=acquisti');
    await trips(page).first().getByRole('button', { name: 'Elimina Burro 250 g' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Burro 250 g»?' });
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(confirm.getByRole('alert')).toContainText('Acquisto non eliminato');
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(confirm).toBeHidden();
    await expect.poll(() => mock.deletes).toHaveLength(2);
    await expect(trips(page).first()).not.toContainText('Burro 250 g');
  });

  test('annullata «Nuova categoria», il fuoco torna sul pulsante', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    const create = dialog.getByRole('button', { name: 'Nuova categoria' });
    await create.click();
    await page
      .getByRole('dialog', { name: 'Nuova categoria' })
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect(create).toBeFocused();
  });

  test('il menu Stato ha tutte le voci, anche quelle a zero', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini?scheda=volantini');
    await page.getByRole('combobox', { name: 'Stato' }).click();
    await expect(page.getByRole('option')).toHaveText([
      /^Tutti/,
      /^Letti/,
      /^Saltati, non spesa/,
      /^Da leggere/,
      /^Scaduti/,
    ]);
  });

  test('correggere un acquisto: il fuoco va sulla data, con Esc torna su Correggi', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { purchases: ACQUISTI });
    await page.goto('/volantini?scheda=acquisti');
    const conad = trips(page).first();
    const edit = conad.getByRole('button', { name: 'Correggi Latte intero 1 l' });
    await edit.click();
    await expect(conad.getByLabel('Data')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(conad.getByLabel('Quantità')).toHaveCount(0);
    await expect(edit).toBeFocused();
    await edit.click();
    await conad.getByLabel('Prezzo a pezzo').fill('0,99');
    await conad.getByRole('button', { name: 'Salva' }).click();
    await expect(conad.getByLabel('Prezzo a pezzo')).toHaveCount(0);
    await expect(edit).toBeFocused();
  });

  test('registrata la spesa, un avviso porta agli acquisti', async ({ page }) => {
    await mockVolantiniApi(page, { state: { shoppingList: [LATTE, PANE, PASTA] } });
    await page.goto('/volantini?scheda=lista');
    const conad = page.getByRole('region', { name: 'Lista Conad' });
    await conad.getByRole('button', { name: 'Ho fatto la spesa' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ho fatto la spesa da Conad' });
    await dialog.getByRole('checkbox', { name: 'Preso: Latte intero 1 l' }).click();
    await dialog.getByRole('button', { name: 'Registra la spesa' }).click();
    // Prima «Metti in dispensa»: l'avviso arriva quando la finestra si chiude, non sotto di lei.
    const stock = page.getByRole('dialog', { name: 'Metti in dispensa' });
    await expect(stock.getByRole('combobox').first()).toBeVisible();
    await expect(page.getByText('Spesa da Conad registrata: 2 acquisti.')).toHaveCount(0);
    await stock.getByRole('button', { name: 'Salta' }).click();
    await expect(page.getByText('Spesa da Conad registrata: 2 acquisti.')).toBeVisible();
    await page.getByRole('button', { name: 'Vedi gli acquisti' }).click();
    await expect(tab(page, 'Acquisti')).toHaveAttribute('aria-selected', 'true');
  });

  test('dopo Aggiungi il fuoco va sulla quantità, dopo la × torna su Aggiungi', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const row = offer(page, 'Latte intero 1 l');
    await row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ }).click();
    await expect(
      row.getByRole('combobox', { name: 'Quantità di Latte intero 1 l da Conad' }),
    ).toBeFocused();
    await row.getByRole('button', { name: 'Togli Latte intero 1 l da Conad dalla lista' }).click();
    await expect(row.getByRole('button', { name: /^Aggiungi Latte intero 1 l/ })).toBeFocused();
  });

  test('aggiunte le categorie di esempio, il fuoco va su «Nuova categoria»', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/categorie');
    await page.getByRole('button', { name: 'Aggiungi le categorie di esempio' }).click();
    await expect(page.getByRole('button', { name: /^Alimenti/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuova categoria' })).toBeFocused();
  });

  test('la prima volta dice di quale zona sono i volantini', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: [], place: null } });
    await page.goto('/volantini');
    await expect(
      page.getByText('I volantini sono quelli dei negozi vicini a Rimini'),
    ).toBeVisible();
  });

  test('la scheda Volantini senza preset porta a crearne uno', async ({ page }) => {
    await mockVolantiniApi(page, { state: { presets: [] } });
    await page.goto('/volantini?scheda=volantini');
    await page.getByRole('link', { name: 'Crea il primo preset' }).click();
    await expect(page).toHaveURL(/\/volantini\/preset$/);
  });

  test('la barra dei filtri delle Offerte c’è anche quando non trova niente', async ({ page }) => {
    await mockVolantiniApi(page, { search: { ...SEARCH, flyers: [] } });
    await page.goto('/volantini');
    await expect(page.getByText(/Offerte di \d+ volantin/)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Filtra per nome' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Raggruppa per' })).toBeVisible();
  });

  test('la regola in chiaro dice anche il prezzo massimo', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await page.keyboard.type('Latte');
    await dialog.getByRole('textbox', { name: 'Prezzo massimo' }).fill('1,5');
    await expect(dialog.getByText('trova latte, fino a 1,50 €')).toBeVisible();
  });

  test('nella finestra del prodotto si crea una categoria e resta scelta', async ({ page }) => {
    const mock = await mockVolantiniApi(page, { applyPuts: true });
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await page.keyboard.type('Latte intero');
    await dialog.getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await expect(editor.getByRole('textbox', { name: 'Nome' })).toBeFocused();
    await page.keyboard.type('Latticini');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor).toBeHidden();
    // La finestra del prodotto resta aperta, con la categoria nuova scelta.
    const select = dialog.getByRole('combobox', { name: 'Categoria' });
    await expect(select).toHaveText(/Latticini/);
    await expect(select).toBeFocused();
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(() => {
        const { list, byProduct } = mock.state.categories;
        const id = list.find((c) => c.name === 'Latticini')?.id;
        return id !== undefined && Object.values(byProduct).includes(id);
      })
      .toBe(true);
  });

  test('la riga di un prodotto dice il prezzo su una riga sua e la ricerca in parole', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    mock.state.presets = mock.state.presets.map((p) => ({
      ...p,
      products: [
        {
          name: 'Pasta',
          expression: 'pasta or spaghetti or penne or fusilli or rigatoni -glutine',
          maxPrice: 1,
        },
      ],
    }));
    await page.goto('/volantini/preset');
    const row = page.getByRole('list', { name: 'Prodotti' }).getByRole('listitem');
    // Il prezzo non finisce tagliato in fondo a una ricerca lunga.
    await expect(row.getByText('fino a 1,00 €', { exact: true })).toBeVisible();
    await expect(row).toContainText(
      'trova pasta, spaghetti, penne, fusilli o rigatoni; esclude glutine',
    );
    await expect(row).not.toContainText(/\bor\b/);
  });

  test('sul telefono i filtri stanno in «Filtri»: la barra resta bassa e i filtri valgono', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    const bar = page.getByRole('region', { name: 'Filtri' });
    await expect(bar.getByRole('textbox', { name: 'Filtra per nome' })).toBeVisible();
    await expect(bar.getByRole('group', { name: 'Raggruppa per' })).toBeVisible();
    await expect(bar.getByRole('combobox', { name: 'Preset' })).toHaveCount(0);
    expect((await bar.boundingBox())?.height ?? 999).toBeLessThan(112);

    const open = bar.getByRole('button', { name: /^Filtri/ });
    await expect(open).toContainText('nessuno');
    await open.click();
    const sheet = page.getByRole('dialog', { name: 'Filtri' });
    await expect(sheet.getByRole('combobox', { name: 'Preset' })).toBeVisible();
    await expect(sheet.getByLabel('Valide almeno fino al')).toBeVisible();
    await sheet.getByRole('checkbox', { name: 'Conad' }).click();
    await sheet.getByRole('button', { name: 'Mostra le offerte' }).click();
    await expect(sheet).toBeHidden();
    await expect(open).toContainText('1 attivo');
    await expect(open).toBeFocused();

    await open.click();
    await expect(sheet.getByRole('checkbox', { name: 'Conad' })).not.toBeChecked();
    await sheet.getByRole('button', { name: 'Togli i filtri' }).click();
    await expect(sheet.getByRole('checkbox', { name: 'Conad' })).toBeChecked();
    await expect(sheet.getByRole('button', { name: 'Togli i filtri' })).toHaveCSS('opacity', '0.5');
    // Il fuoco della tastiera resta dov'era, non cade sulla pagina.
    await expect(sheet.getByRole('button', { name: 'Togli i filtri' })).toBeFocused();
  });

  test('se la prima ricerca non riesce, il menu Negozi non dice che sta cercando', async ({
    page,
  }) => {
    await mockVolantiniApi(page, { failSearch: () => true });
    await page.goto('/volantini');
    await expect(page.getByText(/La ricerca non è riuscita/)).toBeVisible();
    await page.getByRole('button', { name: /^Negozi / }).click();
    await expect(page.getByRole('dialog').getByText('Nessun negozio con offerte.')).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Cerco le offerte…')).toHaveCount(0);
  });

  test('«Cosa cercare» a mattoncini: alternative, esclusi, modifica e togli', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('riso');
    await expect(block(dialog, 'riso')).toBeVisible();

    // Due alternative nella stessa riga: Invio aggiunge e il campo resta per la prossima.
    await dialog.getByRole('button', { name: "Aggiungi un'alternativa a «riso»" }).click();
    const alt = dialog.getByRole('textbox', { name: 'Alternativa a «riso»' });
    await alt.fill('basmati');
    await alt.press('Enter');
    await alt.fill('carnaroli');
    await alt.press('Enter');
    await alt.press('Escape');
    // Esc chiude il campo, non la finestra.
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: "Aggiungi un'alternativa a «riso»" }),
    ).toBeFocused();
    await addWord(dialog, 'scotti');
    await excludeWord(dialog, 'integrale');
    await expect(
      dialog.getByText('trova (riso, basmati o carnaroli) e scotti; esclude integrale'),
    ).toBeVisible();

    // Un clic sul mattoncino lo modifica; la × lo toglie.
    await block(dialog, 'scotti').click();
    const edit = dialog.getByRole('textbox', { name: 'Modifica «scotti»' });
    await expect(edit).toHaveValue('scotti');
    await edit.fill('Gallo');
    await edit.press('Enter');
    await expect(block(dialog, 'Gallo')).toBeFocused();
    await dialog.getByRole('button', { name: 'Togli «carnaroli»' }).click();
    await expect(block(dialog, 'carnaroli')).toHaveCount(0);
    await expect(page.locator('body')).not.toBeFocused();

    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({
        presets: [
          {
            products: [
              { name: 'latte' },
              { name: 'pasta' },
              { name: 'riso', expression: '(riso or basmati) Gallo -integrale' },
            ],
          },
        ],
      });
  });

  test('svuotare un mattoncino e uscire non lo toglie: la × tocca la parola giusta', async ({
    page,
  }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('latte intero fresco');
    await block(dialog, 'latte').click();
    await dialog.getByRole('textbox', { name: 'Modifica «latte»' }).fill('');
    await dialog.getByRole('button', { name: 'Togli «intero»' }).click();
    await expect(block(dialog, 'intero')).toHaveCount(0);
    await expect(block(dialog, 'latte')).toBeVisible();
    await expect(block(dialog, 'fresco')).toBeVisible();
  });

  test('un nome con parentesi vuole tutte le sue parole, come prima', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('Yogurt (bianco intero)');
    await expect(dialog.getByText('trova yogurt e bianco e intero')).toBeVisible();
  });

  test('una parola scritta e non ancora aggiunta: «Salva» basta premerlo una volta', async ({
    page,
  }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    // Senza parole «Salva» è spento; poi se ne scrive una, senza Invio.
    await editor.getByRole('button', { name: 'Togli «latte»' }).click();
    const save = editor.getByRole('button', { name: 'Salva' });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveCSS('opacity', '0.5');
    await editor.getByRole('button', { name: 'Aggiungi una parola da cercare' }).click();
    await editor.getByRole('textbox', { name: 'Parola da cercare' }).fill('panna');
    // Un clic vero sul pulsante ancora spento, come lo fa chi lo vede lì: Playwright
    // altrimenti aspetterebbe che si accenda.
    await save.click({ force: true });
    await expect(editor).toBeHidden();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({
        presets: [{ products: [{ name: 'latte', expression: 'panna' }, { name: 'pasta' }] }],
      });
  });

  test('un mattoncino con due parole le vuole una dopo l’altra', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Modifica latte' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica «latte»' });
    await block(editor, 'latte').click();
    const edit = editor.getByRole('textbox', { name: 'Modifica «latte»' });
    await edit.fill('latte intero');
    await edit.press('Enter');
    await expect(editor.getByText('trova «latte intero»')).toBeVisible();
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.puts.find((p) => p.path === '/api/volantini/presets')?.body)
      .toMatchObject({
        presets: [
          { products: [{ name: 'latte', expression: '"latte intero"' }, { name: 'pasta' }] },
        ],
      });
  });
});
