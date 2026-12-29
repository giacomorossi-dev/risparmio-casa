import { expect, type Locator, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi, openGroup } from './dispensa-mock.ts';

// La Dispensa come il foglio «Prodotti casa»: per categoria i prodotti, ognuno con le sue
// marche (una riga per marca, con le sue confezioni) sotto, a richiesta.
const CUCINA = '00000000-0000-4000-8000-0000000000c1';
const LAVATRICE = '00000000-0000-4000-8000-0000000000c2';
const BAGNO = '00000000-0000-4000-8000-0000000000c3';
const SVELTO_SINGOLA = '00000000-0000-4000-8000-0000000000e1';
const SVELTO_PACCO = '00000000-0000-4000-8000-0000000000e2';

const SECTIONS = [
  { id: LAVATRICE, name: 'Lavatrice' },
  { id: CUCINA, name: 'Cucina' },
  { id: BAGNO, name: 'Bagno' },
];

const SHEET = [
  {
    name: 'Detergente piatti',
    brand: 'Svelto',
    choice: 'quality' as const,
    currentStock: 6,
    packageQty: 3,
    unit: 'Litro',
    packs: [
      { id: SVELTO_SINGOLA, pieces: 1, price: 2.97 },
      { id: SVELTO_PACCO, pieces: 2, price: 5 },
    ],
    note: 'Profumo limone',
    sectionId: CUCINA,
  },
  {
    name: 'Detergente piatti',
    brand: 'Dexal',
    choice: 'saving' as const,
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 1.79,
    sectionId: CUCINA,
  },
  { name: 'Scottex', sectionId: CUCINA },
  { name: 'Sapone mani', brand: 'Felce Azzurra' },
];

/** Le insegne dei Volantini, per il negozio dei carichi. */
const RETAILERS = [
  { slug: 'eurospin', name: 'Eurospin' },
  { slug: 'lidl', name: 'Lidl' },
  { slug: 'conad', name: 'Conad' },
];

const open = (page: Page) =>
  mockDispensaApi(page, SHEET, [], { sections: SECTIONS, retailers: RETAILERS });

/** La riga di una marca, per titolo (marca, nome e prodotto): c'è solo a prodotto aperto. */
const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);

/** La riga di un prodotto: il nome, le marche, il livello e il totale (a occhio il menu). */
const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);

const section = (page: Page, name: string) =>
  page.locator('[data-testid="dispensa-section"]').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });

/** La pillola del livello di un prodotto a pezzi. */
const levelPill = (where: Locator) => where.getByText(/^(Terminato|Poco|Medio|Tanto)$/);

/** «Aggiungi una marca» dal menu ⋯ del prodotto. */
const newVariant = async (page: Page, group: string) => {
  await page.getByRole('button', { name: `Azioni per il prodotto ${group}` }).click();
  await page.getByRole('menuitem', { name: 'Aggiungi una marca' }).click();
};

/** «Carico…» dal menu ⋯ di una marca (il suo nome intero, con un pezzo). */
const openLoad = async (page: Page, label: string) => {
  await page.getByRole('button', { name: `Azioni per ${label}`, exact: true }).click();
  await page
    .getByRole('menu', { name: `Azioni per ${label}` })
    .getByRole('menuitem', { name: 'Carico…' })
    .click();
  const dialog = page.getByRole('dialog', { name: `Carico di ${label}` });
  await expect(dialog).toBeVisible();
  return dialog;
};

const groupIdOf = (mock: { groups: { id: string; name: string }[] }, name: string) =>
  mock.groups.find((g) => g.name === name)?.id;

/** Gli elementi visibili di una scheda che escono dai suoi lati: il testo o il nome. */
const outside = (card: Locator) =>
  card.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLElement>('a, button, input, li, p, span')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.width > 1 && r.height > 1 && (r.left < box.left - 0.5 || r.right > box.right + 0.5)
        );
      })
      .map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim() ?? e.tagName);
  });

const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  if (!found) throw new Error(`Non si vede: ${locator.toString()}`);
  return found;
};

test.describe('Dispensa: un prodotto per riga, le marche sotto', () => {
  test('la pagina divide i prodotti per categoria, nell’ordine scelto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Lavatrice',
      'Cucina',
      'Bagno',
      'Senza categoria',
    ]);
    await expect(section(page, 'Bagno')).toContainText('Nessun prodotto in questa categoria.');
    await expect(section(page, 'Cucina')).toContainText('2 prodotti');
    expect(
      await section(page, 'Cucina')
        .getByTestId('group-row')
        .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-group-name'))),
    ).toEqual(['Detergente piatti', 'Scottex']);
    // Le marche ci sono solo a prodotto aperto: ⭐ prima di 💸.
    const cucina = section(page, 'Cucina').getByTestId('product-row');
    await expect(cucina).toHaveCount(0);
    await openGroup(page, 'Detergente piatti');
    await openGroup(page, 'Scottex');
    await expect(cucina).toHaveCount(3);
    expect(
      await cucina.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-product-name'))),
    ).toEqual(['Svelto Detergente piatti', 'Dexal Detergente piatti', 'Scottex']);
    await openGroup(page, 'Sapone mani');
    await expect(
      section(page, 'Senza categoria').locator('[data-product-name="Felce Azzurra Sapone mani"]'),
    ).toHaveCount(1);
  });

  test('una marca dice ⭐ o 💸, un pezzo e le sue confezioni coi prezzi', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await expect(groupRow(page, 'Detergente piatti')).toContainText('2 marche: Svelto, Dexal');
    await openGroup(page, 'Detergente piatti');

    const svelto = row(page, 'Svelto Detergente piatti');
    await expect(svelto.getByRole('img', { name: 'Qualità' })).toBeVisible();
    await expect(
      svelto.getByRole('link', { name: 'Svelto Detergente piatti · 3 Litro', exact: true }),
    ).toHaveText('Svelto');
    await expect(svelto).toContainText('3 Litro');
    // Una riga per confezione: il prezzo, quello al pezzo (nel pacco) e quello al litro.
    await expect(
      svelto
        .getByRole('list', { name: 'Confezioni di Svelto Detergente piatti' })
        .getByRole('listitem'),
    ).toHaveText([
      'Singola 2,97 € · 0,99 €/Litro',
      'Pacco da 2 5,00 € · 2,50 € al pezzo · 0,83 €/Litro',
    ]);
    await expect(svelto).toContainText('Profumo limone');
    await expect(svelto.getByTestId('current-stock')).toHaveText('6');

    const dexal = row(page, 'Dexal Detergente piatti');
    await expect(dexal.getByRole('img', { name: 'Risparmio' })).toBeVisible();
    await expect(dexal.getByTestId('current-stock')).toHaveText('0');
    // La confezione che costa meno al litro tra tutte quelle del prodotto, e solo quella.
    const dexalPacks = dexal
      .getByRole('list', { name: 'Confezioni di Dexal Detergente piatti' })
      .getByRole('listitem');
    await expect(dexalPacks).toHaveCount(1);
    await expect(dexalPacks).toContainText('Singola 1,79 € · 0,60 €/Litro');
    await expect(dexalPacks.getByText('più conveniente', { exact: true })).toBeVisible();
    await expect(svelto.getByText('più conveniente')).toHaveCount(0);
    await expect(page.getByText('più conveniente', { exact: true })).toHaveCount(1);
  });

  test('la pillola del livello sta sul prodotto e somma le sue marche', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    // Scottex non ha altre marche ed è a 0: terminato. (Aspettarlo dice anche che le righe ci sono.)
    await expect(levelPill(groupRow(page, 'Scottex'))).toHaveText('Terminato');
    await expect(groupRow(page, 'Scottex')).toContainText('0 pezzi');
    // Dexal è a 0, ma lo Svelto dello stesso prodotto ne ha 6: il prodotto non è da comprare.
    const piatti = groupRow(page, 'Detergente piatti');
    await expect(piatti).toContainText('6 pezzi');
    await expect(levelPill(piatti)).toHaveCount(0);
    await expect(section(page, 'Cucina')).toContainText('2 prodotti · 1 da comprare');
    // Lo Svelto scende a 1: in tutto 1 pezzo, e ora il prodotto ne ha poco.
    await openGroup(page, 'Detergente piatti');
    const svelto = row(page, 'Svelto Detergente piatti');
    for (let i = 0; i < 5; i += 1) {
      await svelto.getByRole('button', { name: /^Togli un pezzo di/ }).click();
      await expect(svelto.getByTestId('current-stock')).toHaveText(String(5 - i));
    }
    await expect(levelPill(piatti)).toHaveText('Poco');
    await expect(piatti).toContainText('1 pezzo');
    await expect(section(page, 'Cucina')).toContainText('2 prodotti · 2 da comprare');
    // −1 e +1 stanno sulle marche, mai sul prodotto.
    await expect(piatti.getByRole('button', { name: /pezzo di/ })).toHaveCount(0);
  });

  test('sul telefono livello e totale vanno sotto il nome, e nulla esce dalla scheda', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.goto('/dispensa');
    const piatti = groupRow(page, 'Detergente piatti');
    const name = await box(piatti.getByRole('link', { name: 'Detergente piatti', exact: true }));
    const total = await box(piatti.getByText('6 pezzi', { exact: true }));
    const actions = await box(
      piatti.getByRole('button', { name: 'Azioni per il prodotto Detergente piatti' }),
    );
    expect(total.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    // Il ⋯ resta in alto, accanto al nome.
    expect(actions.y).toBeLessThan(total.y);
    const scottex = groupRow(page, 'Scottex');
    const scottexName = await box(scottex.getByRole('link', { name: 'Scottex', exact: true }));
    const pill = await box(levelPill(scottex));
    expect(pill.y).toBeGreaterThanOrEqual(scottexName.y + scottexName.height - 1);

    // Aperte, le marche: −1/+1 sotto il nome e le confezioni.
    await openGroup(page, 'Detergente piatti');
    const svelto = row(page, 'Svelto Detergente piatti');
    const title = await box(
      svelto.getByRole('link', { name: 'Svelto Detergente piatti · 3 Litro', exact: true }),
    );
    const plus = await box(
      svelto.getByRole('button', {
        name: 'Aggiungi un pezzo di Svelto Detergente piatti · 3 Litro',
      }),
    );
    expect(plus.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
    await expect(svelto).toContainText('Pacco da 2 5,00 € · 2,50 € al pezzo · 0,83 €/Litro');

    expect(await outside(section(page, 'Cucina'))).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });

  test('Elimina chiede conferma', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Scottex');
    const actions = page.getByRole('button', { name: 'Azioni per Scottex', exact: true });
    await actions.click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Scottex»?' });
    await expect(confirm).toContainText('Spariscono anche la scorta e la foto.');
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(actions).toBeFocused();
    expect(mock.deleted).toEqual([]);

    await actions.click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(row(page, 'Scottex')).toHaveCount(0);
    expect(mock.deleted).toHaveLength(1);
    await expect(page.getByRole('link', { name: 'Nuovo prodotto' })).toBeFocused();
    // Il prodotto resta, senza marche.
    await expect(groupRow(page, 'Scottex')).toContainText('Nessuna marca');
    await expect(page.getByRole('link', { name: 'Aggiungi una marca a Scottex' })).toBeVisible();
  });

  test('a occhio: il livello si sceglie dal menu del prodotto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Detersivo', tracking: 'level', level: 2, levelCheckedAt: daysAgo(1) },
    ]);
    await page.goto('/dispensa');
    const detersivo = groupRow(page, 'Detersivo');
    const level = detersivo.getByRole('combobox', { name: 'Quanto Detersivo c’è' });
    await expect(level).toContainText('Medio');
    await expect(page.getByRole('button', { name: /^Da comprare/ })).toHaveText('Da comprare 0');
    // A occhio niente pezzi: né sul prodotto né sulla sua marca.
    await openGroup(page, 'Detersivo');
    await expect(row(page, 'Detersivo')).toHaveCount(1);
    await expect(page.getByTestId('current-stock')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /pezzo di/ })).toHaveCount(0);
    await level.click();
    await page.getByRole('option', { name: 'Poco' }).click();
    await expect(level).toContainText('Poco');
    await expect(level).toBeFocused();
    // Con poco è da comprare: lo dicono la testata e «Mostra».
    await expect(section(page, 'Senza categoria')).toContainText('1 prodotto · 1 da comprare');
    await expect(page.getByRole('button', { name: /^Da comprare/ })).toHaveText('Da comprare 1');
    expect(mock.groupWrites.map((w) => w.body)).toEqual([{ level: 1 }]);
  });

  test('una marca nuova con tutti i campi', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await newVariant(page, 'Detergente piatti');
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText(
      'Detergente piatti',
    );
    await form.getByLabel('Marca', { exact: true }).fill('Finish');
    await form.getByLabel('Nome', { exact: true }).fill('Quantum');
    await form.getByLabel('Quantità', { exact: true }).fill('0,94');
    await form.getByLabel('Unità', { exact: true }).fill('Litro');
    // La singola c'è già; il pacco da 6 si aggiunge, col fuoco sui suoi pezzi.
    await form.getByRole('group', { name: 'Singola' }).getByLabel('Prezzo (€)').fill('4,07 €');
    await form.getByRole('button', { name: 'Aggiungi una confezione' }).click();
    const pieces = form.getByLabel('Pezzi').nth(1);
    await expect(pieces).toBeFocused();
    await pieces.fill('6');
    await form.getByRole('group', { name: 'Pacco da 6' }).getByLabel('Prezzo (€)').fill('21');
    const choice = form.getByRole('group', { name: 'Qualità o risparmio' });
    await expect(choice.getByRole('button', { name: 'Nessuna' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await choice.getByRole('button', { name: '⭐ Qualità' }).click();
    await form.getByLabel('Extra').fill('42 lavaggi');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.created).toEqual([
      {
        groupId: groupIdOf(mock, 'Detergente piatti'),
        brand: 'Finish',
        variantName: 'Quantum',
        packageQty: 0.94,
        unit: 'Litro',
        packs: [
          { pieces: 1, price: 4.07 },
          { pieces: 6, price: 21 },
        ],
        choice: 'quality',
        note: '42 lavaggi',
      },
    ]);
    await openGroup(page, 'Detergente piatti');
    await expect(
      row(page, 'Finish Quantum Detergente piatti')
        .getByRole('list', { name: 'Confezioni di Finish Quantum Detergente piatti' })
        .getByRole('listitem'),
    ).toHaveText([
      'Singola 4,07 € · 4,33 €/Litro',
      'Pacco da 6 21,00 € · 3,50 € al pezzo · 3,72 €/Litro',
    ]);
  });

  test('in modifica i campi partono dalla marca, e svuotare la marca manda null', async ({
    page,
  }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('button', { name: 'Azioni per Svelto Detergente piatti · 3 Litro' })
      .click();
    await page.getByRole('menuitem', { name: 'Modifica' }).click();
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText(
      'Detergente piatti',
    );
    await expect(form.getByLabel('Marca', { exact: true })).toHaveValue('Svelto');
    await expect(form.getByLabel('Nome', { exact: true })).toHaveValue('');
    await expect(form.getByLabel('Quantità', { exact: true })).toHaveValue('3');
    await expect(form.getByLabel('Unità', { exact: true })).toHaveValue('Litro');
    const singola = form.getByRole('group', { name: 'Singola' });
    await expect(singola.getByLabel('Pezzi')).toHaveValue('1');
    await expect(singola.getByLabel('Prezzo (€)')).toHaveValue('2,97');
    const pacco = form.getByRole('group', { name: 'Pacco da 2' });
    await expect(pacco.getByLabel('Pezzi')).toHaveValue('2');
    await expect(pacco.getByLabel('Prezzo (€)')).toHaveValue('5');
    await expect(
      form.getByRole('group', { name: 'Qualità o risparmio' }).getByRole('button', {
        name: '⭐ Qualità',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(form.getByLabel('Extra')).toHaveValue('Profumo limone');

    await form.getByLabel('Marca', { exact: true }).fill('');
    await pacco.getByRole('button', { name: 'Togli la confezione Pacco da 2' }).click();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    // Tutti i campi, quelli vuoti a null; la confezione che resta col suo id.
    expect(mock.patches.map((p) => p.body)).toEqual([
      {
        groupId: groupIdOf(mock, 'Detergente piatti'),
        brand: null,
        variantName: null,
        packageQty: 3,
        unit: 'Litro',
        packs: [{ id: SVELTO_SINGOLA, pieces: 1, price: 2.97 }],
        choice: 'quality',
        note: 'Profumo limone',
      },
    ]);
  });

  test('quantità, pezzi o prezzo sbagliati lo dicono e Salva resta spento', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await newVariant(page, 'Scottex');
    const form = page.getByRole('region', { name: 'Nuova marca' });
    const qty = form.getByLabel('Quantità', { exact: true });
    await qty.fill('abc');
    // L'errore compare uscendo dal campo: mentre si scrive «0,» non è ancora un numero.
    await qty.blur();
    await expect(qty).toHaveAttribute('aria-invalid', 'true');
    await expect(qty).toHaveAccessibleDescription('Scrivi un numero più grande di zero, es. 0,75');
    const save = form.getByRole('button', { name: 'Salva' });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await qty.fill('1');

    const pieces = form.getByLabel('Pezzi');
    await pieces.fill('2,5');
    await pieces.blur();
    await expect(pieces).toHaveAccessibleDescription('Scrivi un numero intero da 1 a 999, es. 6');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await pieces.fill('6');

    const price = form.getByLabel('Prezzo (€)');
    await price.fill('-2');
    await price.blur();
    await expect(price).toHaveAccessibleDescription('Scrivi un prezzo, es. 2,10');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await save.focus();
    await expect(save).toBeFocused();
    await save.click({ force: true });
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova\?prodotto=/);
    expect(mock.created).toEqual([]);
  });

  test('il carico parte dall’ultimo negozio usato', async ({ page }) => {
    await page.addInitScript(() =>
      window.localStorage.setItem(
        'rc:dispensa:negozi',
        JSON.stringify([{ name: 'Eurospin', retailerSlug: 'eurospin' }]),
      ),
    );
    const mock = await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');

    const dexal = 'Dexal Detergente piatti · 3 Litro';
    let dialog = await openLoad(page, dexal);
    await expect(dialog.getByRole('combobox', { name: 'Negozio' })).toHaveValue('Eurospin');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.movements[0]?.body).toMatchObject({
      type: 'add',
      quantity: 1,
      store: { name: 'Eurospin', retailerSlug: 'eurospin' },
    });

    // Un'altra insegna, cercata nella casella: il carico dopo parte da lì.
    dialog = await openLoad(page, 'Svelto Detergente piatti · 3 Litro');
    const store = dialog.getByRole('combobox', { name: 'Negozio' });
    await expect(store).toHaveValue('Eurospin');
    await store.fill('Lid');
    await page.getByRole('option', { name: 'Lidl', exact: true }).click();
    await expect(store).toHaveValue('Lidl');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.movements[1]?.body).toMatchObject({
      type: 'add',
      store: { name: 'Lidl', retailerSlug: 'lidl' },
    });
    expect(
      JSON.parse(
        (await page.evaluate(() => window.localStorage.getItem('rc:dispensa:negozi'))) ?? '[]',
      ),
    ).toEqual([
      { name: 'Lidl', retailerSlug: 'lidl' },
      { name: 'Eurospin', retailerSlug: 'eurospin' },
    ]);

    dialog = await openLoad(page, dexal);
    await expect(dialog.getByRole('combobox', { name: 'Negozio' })).toHaveValue('Lidl');
  });

  test('il negozio del carico si scrive anche a mano, e vuoto non c’è', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');

    const dexal = 'Dexal Detergente piatti · 3 Litro';
    let dialog = await openLoad(page, dexal);
    // Mai usato un negozio: si parte da nessuno.
    const store = dialog.getByRole('combobox', { name: 'Negozio' });
    await expect(store).toHaveValue('');
    await store.fill('Mercato rionale');
    await page.getByRole('option', { name: 'Usa «Mercato rionale»' }).click();
    await expect(store).toHaveValue('Mercato rionale');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    // Un nome scritto non è un'insegna: niente `retailerSlug`.
    expect(mock.movements[0]?.body).toEqual({
      type: 'add',
      quantity: 1,
      occurredAt: expect.any(String),
      store: { name: 'Mercato rionale' },
    });

    // Svuotare la casella vuol dire nessun negozio.
    dialog = await openLoad(page, dexal);
    await expect(dialog.getByRole('combobox', { name: 'Negozio' })).toHaveValue('Mercato rionale');
    await dialog.getByRole('combobox', { name: 'Negozio' }).fill('');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.movements[1]?.body).toMatchObject({ type: 'add', quantity: 1 });
    expect(mock.movements[1]?.body).not.toHaveProperty('store');
  });

  test('se il salvataggio non va, la pagina resta coi dati', async ({ page }) => {
    const mock = await open(page);
    await page.route('**/api/dispensa/products', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { error: 'Database non raggiungibile' } })
        : route.fallback(),
    );
    await page.goto('/dispensa');
    await newVariant(page, 'Scottex');
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await form.getByLabel('Marca', { exact: true }).fill('Scottex');
    await form.getByLabel('Prezzo (€)').fill('3,49');
    await form.getByLabel('Extra').fill('Rotoli da 4');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(form.getByRole('alert')).toContainText('Marca non salvata');
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova\?prodotto=/);
    await expect(form.getByLabel('Marca', { exact: true })).toHaveValue('Scottex');
    await expect(form.getByLabel('Prezzo (€)')).toHaveValue('3,49');
    await expect(form.getByLabel('Extra')).toHaveValue('Rotoli da 4');
    expect(mock.created).toEqual([]);
  });

  test('due marche uguali di misura diversa si distinguono anche a parole', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Latte', brand: 'Granarolo', packageQty: 1, unit: 'Litro', currentStock: 2 },
      { name: 'Latte', brand: 'Granarolo', packageQty: 0.5, unit: 'Litro', currentStock: 1 },
    ]);
    await page.goto('/dispensa');
    await expect(groupRow(page, 'Latte')).toContainText(
      '2 marche: Granarolo 0,5 Litro, Granarolo 1 Litro',
    );
    await openGroup(page, 'Latte');
    const big = 'Granarolo Latte · 1 Litro';
    const small = 'Granarolo Latte · 0,5 Litro';
    await expect(page.getByRole('link', { name: big, exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: small, exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: `Azioni per ${big}`, exact: true })).toHaveCount(
      1,
    );
    await expect(
      page.getByRole('button', { name: `Azioni per ${small}`, exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: `Togli un pezzo di ${small}`, exact: true }),
    ).toHaveCount(1);

    const load = await openLoad(page, small);
    await page.keyboard.press('Escape');
    await expect(load).toBeHidden();

    // Il menu di prima può essere ancora nella sua animazione d'uscita: «Elimina» va
    // cercato nel menu di questa marca.
    await page.getByRole('button', { name: `Azioni per ${big}`, exact: true }).click();
    await page
      .getByRole('menu', { name: `Azioni per ${big}` })
      .getByRole('menuitem', { name: 'Elimina' })
      .click();
    const confirm = page.getByRole('alertdialog', { name: `Eliminare «${big}»?` });
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect.poll(() => mock.deleted.length).toBe(1);
  });
});
