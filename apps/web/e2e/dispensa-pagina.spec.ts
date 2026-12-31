// La pagina della Dispensa in una colonna: una scheda per categoria, una riga per prodotto,
// le marche a richiesta; la ricerca, «Mostra» e «Scarica CSV». API finta nel browser
// (dispensa-mock.ts).
import { readFile } from 'node:fs/promises';

import { expect, type Locator, type Page, test } from '@playwright/test';

import { type MockOptions, mockDispensaApi, openGroup } from './dispensa-mock.ts';

const CUCINA = '00000000-0000-4000-8000-000000000601';
const BAGNO = '00000000-0000-4000-8000-000000000602';
const LAVATRICE = '00000000-0000-4000-8000-000000000603';
const SECTIONS = [
  { id: CUCINA, name: 'Cucina', icon: 'utensils', color: 'albicocca' },
  { id: BAGNO, name: 'Bagno', icon: 'bath', color: 'rosa' },
  { id: LAVATRICE, name: 'Lavatrice', icon: 'washing-machine', color: 'pervinca' },
];

const piatti = { name: 'Detergente piatti', sectionId: CUCINA };
const PRODUCTS = [
  {
    ...piatti,
    brand: 'Svelto',
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 2.97,
    choice: 'quality' as const,
    currentStock: 2,
  },
  {
    ...piatti,
    brand: 'Dexal',
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 1.79,
    currentStock: 1,
  },
  { name: 'Scottex', sectionId: CUCINA, brand: 'Scottex', packageQty: 4, unit: 'rotoli' },
  {
    name: 'Sapone mani',
    sectionId: BAGNO,
    brand: 'Felce Azzurra',
    packageQty: 300,
    unit: 'ml',
    currentStock: 3,
  },
  { name: 'Sale', sectionId: CUCINA, tracking: 'level' as const, level: 2 },
];

const open = async (page: Page) => {
  const mock = await mockDispensaApi(page, PRODUCTS, [], { sections: SECTIONS });
  await page.goto('/dispensa');
  return mock;
};
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);
const groupNames = (page: Page) =>
  page
    .getByTestId('group-row')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-group-name')));
const marche = (page: Page, name: string) =>
  page.getByRole('button', { name: `Mostra marche e prezzi di ${name}` });
const marcaRow = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);
/** −1 e +1 dentro una riga. */
const stockButtons = (row: Locator) => row.getByRole('button', { name: /un pezzo di/ });

test.describe('Dispensa: la pagina in una colonna', () => {
  test('una scheda per categoria, nell’ordine scelto, con quanti prodotti e quanti da comprare', async ({
    page,
  }) => {
    await open(page);
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Cucina',
      'Bagno',
      'Lavatrice',
    ]);
    await expect(region(page, 'Cucina')).toContainText('3 prodotti · 1 da comprare');
    await expect(region(page, 'Bagno')).toContainText('1 prodotto');
    await expect(region(page, 'Bagno')).not.toContainText('da comprare');
    await expect(region(page, 'Lavatrice')).toContainText('Nessun prodotto in questa categoria.');
    // Il riquadro «Da controllare» non sta più sempre in pagina: è una scelta di «Mostra».
    await expect(page.getByRole('heading', { name: 'Da controllare' })).toHaveCount(0);
  });

  test('la riga del prodotto dice quali marche e quanti pezzi; −1/+1 dentro, sulle marche aperte', async ({
    page,
  }) => {
    const mock = await open(page);
    // Una marca sola: nella riga del prodotto il totale, ma −1/+1 stanno sulla marca.
    const sapone = groupRow(page, 'Sapone mani');
    await expect(sapone).toContainText('Felce Azzurra · 300 ml');
    await expect(sapone).toContainText('3 pezzi');
    await expect(stockButtons(sapone)).toHaveCount(0);
    await expect(sapone.getByTestId('current-stock')).toHaveCount(0);
    await openGroup(page, 'Sapone mani');
    const felce = marcaRow(page, 'Felce Azzurra Sapone mani');
    await expect(felce.getByTestId('current-stock')).toHaveText('3');
    await felce
      .getByRole('button', { name: 'Aggiungi un pezzo di Felce Azzurra Sapone mani · 300 ml' })
      .click();
    await expect(felce.getByTestId('current-stock')).toHaveText('4');
    await expect(sapone).toContainText('4 pezzi');
    expect(mock.movements).toEqual([
      { id: '00000000-0000-4000-8000-000000000004', body: { type: 'add', quantity: 1 } },
    ]);
    await expect(stockButtons(sapone)).toHaveCount(0);

    const detergente = groupRow(page, 'Detergente piatti');
    await expect(detergente).toContainText('2 marche: Svelto, Dexal');
    await expect(detergente).toContainText('3 pezzi');
    await expect(stockButtons(detergente)).toHaveCount(0);
    // Le marche di Sapone mani sono aperte; quelle di Detergente piatti no.
    await expect(page.getByTestId('product-row')).toHaveCount(1);

    await expect(marche(page, 'Detergente piatti')).toHaveAttribute('aria-expanded', 'false');
    await marche(page, 'Detergente piatti').click();
    await expect(marche(page, 'Detergente piatti')).toHaveAttribute('aria-expanded', 'true');
    const rows = region(page, 'Cucina').getByTestId('product-row');
    await expect(rows).toHaveCount(2);
    expect(
      await rows.evaluateAll((list) => list.map((r) => r.getAttribute('data-product-name'))),
    ).toEqual(['Svelto Detergente piatti', 'Dexal Detergente piatti']);
    // Una riga per confezione, col prezzo e quello al litro; «più conveniente» su quella che
    // costa meno per unità tra tutte le marche del prodotto.
    const svelto = marcaRow(page, 'Svelto Detergente piatti');
    const dexal = marcaRow(page, 'Dexal Detergente piatti');
    const sveltoPacks = svelto.getByRole('list', {
      name: 'Confezioni di Svelto Detergente piatti',
    });
    const dexalPacks = dexal.getByRole('list', { name: 'Confezioni di Dexal Detergente piatti' });
    await expect(sveltoPacks.getByRole('listitem')).toHaveText(['Singola 2,97 € · 0,99 €/Litro']);
    await expect(dexalPacks.getByRole('listitem')).toHaveText([
      /^Singola 1,79 € · 0,60 €\/Litro\s*più conveniente$/,
    ]);
    await expect(page.getByText('più conveniente', { exact: true })).toHaveCount(1);
    await expect(svelto.getByRole('img', { name: 'Qualità' })).toBeVisible();
    await expect(stockButtons(svelto)).toHaveCount(2);
    await dexal
      .getByRole('button', { name: 'Togli un pezzo di Dexal Detergente piatti · 3 Litro' })
      .click();
    await expect(dexal.getByTestId('current-stock')).toHaveText('0');
    await expect(
      region(page, 'Cucina').getByRole('link', { name: 'Aggiungi una marca a Detergente piatti' }),
    ).toBeVisible();

    await marche(page, 'Detergente piatti').click();
    await expect(marche(page, 'Detergente piatti')).toHaveAttribute('aria-expanded', 'false');
    await expect(region(page, 'Cucina').getByTestId('product-row')).toHaveCount(0);
    // Sapone mani resta aperto: ogni prodotto si apre e si chiude da sé.
    await expect(felce).toBeVisible();
  });

  test('«Da comprare» lascia i prodotti terminati, e lo dice dove non ce ne sono', async ({
    page,
  }) => {
    await open(page);
    // Scottex è terminato: lo dice la pillola del livello (non c'è più «ti serve!»).
    const scottex = groupRow(page, 'Scottex');
    await expect(scottex).toContainText('Terminato');
    await expect(scottex).toContainText('0 pezzi');
    await expect(scottex).not.toContainText('ti serve');
    const needed = page.getByRole('button', { name: 'Da comprare 1' });
    await needed.click();
    await expect(needed).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => groupNames(page)).toEqual(['Scottex']);
    await expect(region(page, 'Bagno')).toContainText('Niente da comprare qui.');
    await expect(region(page, 'Cucina')).toContainText('3 prodotti · 1 da comprare');

    await page.getByRole('button', { name: 'Tutti', exact: true }).click();
    await expect
      .poll(() => groupNames(page))
      .toEqual(['Detergente piatti', 'Sale', 'Scottex', 'Sapone mani']);
  });

  test('a occhio niente −1/+1, né sul prodotto né sulla marca', async ({ page }) => {
    await open(page);
    const sale = groupRow(page, 'Sale');
    await expect(sale.getByRole('combobox', { name: 'Quanto Sale c’è' })).toContainText('Medio');
    await expect(stockButtons(sale)).toHaveCount(0);
    await openGroup(page, 'Sale');
    const marca = marcaRow(page, 'Sale');
    await expect(marca).toBeVisible();
    await expect(stockButtons(marca)).toHaveCount(0);
    await expect(marca.getByTestId('current-stock')).toHaveCount(0);
    // E niente «Carico…» nel suo ⋯: si conta col livello.
    await marca.getByRole('button', { name: 'Azioni per Sale' }).click();
    await expect(page.getByRole('menuitem', { name: 'Modifica' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Carico…' })).toHaveCount(0);
  });

  test('la ricerca trova nel nome del prodotto e nelle marche', async ({ page }) => {
    await open(page);
    const search = page.getByRole('searchbox', { name: 'Cerca un prodotto' });
    await search.fill('dexal');
    await expect.poll(() => groupNames(page)).toEqual(['Detergente piatti']);
    await expect(region(page, 'Bagno')).toContainText('Nessun prodotto trovato qui.');
    await search.fill('SAPONE');
    await expect.poll(() => groupNames(page)).toEqual(['Sapone mani']);
  });

  test('«Da controllare» mostra l’elenco con «Va bene così» al posto delle categorie', async ({
    page,
  }) => {
    await open(page);
    await page.getByRole('button', { name: 'Da controllare 1' }).click();
    await expect(page.getByRole('heading', { name: 'Da controllare' })).toBeVisible();
    await expect(page.getByTestId('dispensa-section')).toHaveCount(0);
    await page.getByRole('button', { name: 'Va bene così: Sale' }).click();
    await expect(page.getByText('Tutto a posto: niente da controllare.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Da controllare 0' })).toBeVisible();
  });

  test('tornando da una marca la sua riga è aperta, col fuoco sul link', async ({ page }) => {
    await open(page);
    await marche(page, 'Detergente piatti').click();
    await page.getByRole('link', { name: 'Dexal Detergente piatti · 3 Litro' }).click();
    await expect(page).toHaveURL(/\/dispensa\/marca\//);
    await page.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(marche(page, 'Detergente piatti')).toHaveAttribute('aria-expanded', 'true');
    await expect(
      page.getByRole('link', { name: 'Dexal Detergente piatti · 3 Litro' }),
    ).toBeFocused();
  });
});

const CSV_HEADER =
  'Categoria;Prodotto;Marca;Nome;Quantità;Unità;Pezzi;Prezzo;Prezzo per unità;Scorta della marca;Livello;Qualità/risparmio;Note';
/** «Aceto» viene prima per nome, ma la sua categoria (Bagno) dopo quella di «Sale». */
const CSV_PRODUCTS = [
  { name: 'Aceto', sectionId: BAGNO, tracking: 'level' as const, level: 1 },
  { name: 'Sale', sectionId: CUCINA, tracking: 'level' as const, level: 2 },
  {
    ...piatti,
    brand: 'Dexal',
    packageQty: 1.5,
    unit: 'Litro',
    packagePrice: 1234.5,
    note: 'Più caro; "raro"',
  },
  {
    ...piatti,
    brand: 'Svelto',
    packageQty: 2,
    unit: 'Litro',
    packs: [
      { pieces: 1, price: 1.5 },
      { pieces: 4, price: 5.2 },
    ],
    choice: 'quality' as const,
    currentStock: 5,
  },
  { name: 'Candele', brand: 'Lumè', packagePrice: 0, currentStock: 2 },
];
const DETERGENTE_LINES = [
  'Cucina;Detergente piatti;Svelto;;2;Litro;1;1,50;0,75;5;;Qualità;',
  'Cucina;Detergente piatti;Svelto;;2;Litro;4;5,20;0,65;5;;Qualità;',
  'Cucina;Detergente piatti;Dexal;;1,5;Litro;1;1234,50;823,00;0;;;"Più caro; ""raro"""',
];
const SALE_LINE = 'Cucina;Sale;;;;;1;;;;Medio;;';
const ACETO_LINE = 'Bagno;Aceto;;;;;1;;;;Poco;;';

const openCsv = async (page: Page, opts: MockOptions = {}) => {
  await mockDispensaApi(page, CSV_PRODUCTS, [], {
    sections: SECTIONS,
    groups: [{ name: 'Guanti', sectionId: LAVATRICE }],
    ...opts,
  });
  await page.goto('/dispensa');
};
const csvButton = (page: Page) => page.getByRole('button', { name: 'Scarica CSV' });
const nothing = (page: Page) => page.getByText('Niente da scaricare', { exact: true });
/** Preme «Scarica CSV»: il nome del file e il suo testo. */
const downloadCsv = async (page: Page) => {
  const waiting = page.waitForEvent('download');
  await csvButton(page).click();
  const file = await waiting;
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
};
const csvText = (lines: string[]) =>
  `\uFEFF${[CSV_HEADER, ...lines].map((line) => `${line}\r\n`).join('')}`;

test.describe('Dispensa: «Scarica CSV»', () => {
  test.use({ timezoneId: 'Europe/Rome' });

  test('sul telefono si legge per intero; dopo mezzanotte il file ha tutto, nell’ordine della pagina, col giorno nuovo', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install({ time: new Date('2026-12-31T00:30:00+01:00') });
    await openCsv(page);
    await expect(csvButton(page)).toBeEnabled();
    await expect(csvButton(page)).toBeInViewport({ ratio: 1 });
    // Le marche sono chiuse: nel file ci sono lo stesso.
    await expect(page.getByTestId('product-row')).toHaveCount(0);
    const file = await downloadCsv(page);
    expect(file.name).toBe('dispensa-2026-12-31.csv');
    expect(file.text).toBe(
      csvText([
        ...DETERGENTE_LINES,
        SALE_LINE,
        ACETO_LINE,
        'Lavatrice;Guanti;;;;;;;;;Terminato;;',
        'Senza categoria;Candele;Lumè;;;;1;0,00;;2;;;',
      ]),
    );
    await expect(page.getByText('Scaricati 5 prodotti', { exact: true })).toBeVisible();
  });

  test('solo i prodotti mostrati: ricerca, «Da comprare» e «Da controllare»; senza, è spento', async ({
    page,
  }) => {
    await openCsv(page);
    const search = page.getByRole('searchbox', { name: 'Cerca un prodotto' });
    await search.fill('dexal');
    await expect.poll(() => groupNames(page)).toEqual(['Detergente piatti']);
    // Tutte e due le marche, ma il prodotto è uno.
    expect((await downloadCsv(page)).text).toBe(csvText(DETERGENTE_LINES));
    await expect(page.getByText('Scaricato 1 prodotto', { exact: true })).toBeVisible();

    await search.fill('non c’è');
    await expect(nothing(page)).toBeVisible();
    await expect(csvButton(page)).toBeDisabled();
    await search.fill('');
    await expect(nothing(page)).toHaveCount(0);
    await expect(csvButton(page)).toBeEnabled();

    await page.getByRole('button', { name: 'Da comprare 2' }).click();
    expect((await downloadCsv(page)).text).toBe(
      csvText([ACETO_LINE, 'Lavatrice;Guanti;;;;;;;;;Terminato;;']),
    );
    // A schermo è per nome (Aceto, Sale), nel file per categoria.
    await page.getByRole('button', { name: 'Da controllare 2' }).click();
    expect((await downloadCsv(page)).text).toBe(csvText([SALE_LINE, ACETO_LINE]));
  });

  test('spento, senza scritta, finché la dispensa non è letta e se la lettura fallisce', async ({
    page,
  }) => {
    await openCsv(page, { readDelays: [1500] });
    await expect(page.getByText('Caricamento…')).toBeVisible();
    await expect(csvButton(page)).toBeDisabled();
    await expect(nothing(page)).toHaveCount(0);
    await expect(csvButton(page)).toBeEnabled();

    await page.unrouteAll();
    await openCsv(page, { failReads: true });
    await expect(page.getByText(/La dispensa non si è letta/)).toBeVisible();
    await expect(csvButton(page)).toBeDisabled();
    await expect(nothing(page)).toHaveCount(0);
  });

  test('se il file non si crea lo dice, e si può riprovare', async ({ page }) => {
    await openCsv(page);
    await expect(csvButton(page)).toBeEnabled();
    // Solo la prima volta il browser non crea il file.
    await page.evaluate(() => {
      const real = URL.createObjectURL;
      URL.createObjectURL = () => {
        URL.createObjectURL = real;
        throw new Error('niente spazio');
      };
    });
    await csvButton(page).click();
    await expect(page.getByText('Il file non si è creato: riprova', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Scaricat[io] /)).toHaveCount(0);
    await expect(csvButton(page)).toBeEnabled();
    await downloadCsv(page);
    await expect(page.getByText('Scaricati 5 prodotti', { exact: true })).toBeVisible();
  });
});
