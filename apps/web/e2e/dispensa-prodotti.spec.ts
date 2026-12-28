import { expect, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi } from './dispensa-mock.ts';

// La Dispensa come il foglio «Prodotti casa»: per sezione le voci, ognuna con le sue
// varianti (una riga per prodotto) sotto.
const CUCINA = '00000000-0000-4000-8000-0000000000c1';
const LAVATRICE = '00000000-0000-4000-8000-0000000000c2';
const BAGNO = '00000000-0000-4000-8000-0000000000c3';
const RISPARMIO = '00000000-0000-4000-8000-0000000000d1';
const EUROSPIN = '00000000-0000-4000-8000-0000000000d2';

const SECTIONS = [
  { id: LAVATRICE, name: 'Lavatrice' },
  { id: CUCINA, name: 'Cucina' },
  { id: BAGNO, name: 'Bagno' },
];
const STORES = [
  { id: RISPARMIO, name: 'Risparmio Casa' },
  { id: EUROSPIN, name: 'Eurospin' },
];

const SHEET = [
  {
    name: 'Detergente piatti',
    brand: 'Svelto',
    choice: 'quality' as const,
    currentStock: 6,
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 2.97,
    note: 'Pacco da 3',
    storeId: RISPARMIO,
    sectionId: CUCINA,
  },
  {
    name: 'Detergente piatti',
    brand: 'Dexal',
    choice: 'saving' as const,
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 1.79,
    storeId: EUROSPIN,
    sectionId: CUCINA,
  },
  { name: 'Scottex', sectionId: CUCINA },
  { name: 'Sapone mani', brand: 'Felce Azzurra' },
];

const open = (page: Page) =>
  mockDispensaApi(page, SHEET, [], { sections: SECTIONS, stores: STORES });

/** La riga di un prodotto, per titolo (marca e nome). */
const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);

/** La riga di una voce: il totale, «ti serve!» e, a occhio, il livello. */
const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);

const section = (page: Page, name: string) =>
  page.locator('[data-testid="dispensa-section"]').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });

/** «Aggiungi una variante» dal menu ⋯ della voce. */
const newVariant = async (page: Page, group: string) => {
  await page.getByRole('button', { name: `Azioni per la voce ${group}` }).click();
  await page.getByRole('menuitem', { name: 'Aggiungi una variante' }).click();
};

const groupIdOf = (mock: { groups: { id: string; name: string }[] }, name: string) =>
  mock.groups.find((g) => g.name === name)?.id;

test.describe('Dispensa: un prodotto per riga, come il foglio', () => {
  test('la tabella divide le voci per sezione, come il foglio', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Bagno',
      'Cucina',
      'Lavatrice',
      'Senza sezione',
    ]);
    await expect(section(page, 'Bagno')).toContainText('Nessuna voce in questa sezione.');
    await expect(section(page, 'Cucina')).toContainText('2 voci');
    expect(
      await section(page, 'Cucina')
        .getByTestId('group-row')
        .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-group-name'))),
    ).toEqual(['Detergente piatti', 'Scottex']);
    const cucina = section(page, 'Cucina').getByTestId('product-row');
    await expect(cucina).toHaveCount(3);
    expect(
      await cucina.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-product-name'))),
    ).toEqual(['Svelto Detergente piatti', 'Dexal Detergente piatti', 'Scottex']);
    await expect(
      section(page, 'Senza sezione').locator('[data-product-name="Felce Azzurra Sapone mani"]'),
    ).toHaveCount(1);
  });

  test('una riga dice marca, confezione, prezzo, prezzo unitario e negozio', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    const table = section(page, 'Cucina').getByRole('table');
    for (const name of ['Foto', 'Prodotto', 'Qualità', 'Confezione', 'Prezzo', 'Negozio', 'Scorta'])
      await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible();

    const svelto = row(page, 'Svelto Detergente piatti');
    for (const text of ['3 Litro', '2,97 €', '0,99 €/Litro', 'Risparmio Casa', 'Pacco da 3'])
      await expect(svelto).toContainText(text);
    await expect(svelto.getByRole('img', { name: 'Qualità' })).toBeVisible();
    await expect(svelto.getByText('più conveniente')).toHaveCount(0);
    await expect(svelto.getByTestId('current-stock')).toHaveText('6');

    const dexal = row(page, 'Dexal Detergente piatti');
    await expect(dexal.getByRole('img', { name: 'Risparmio' })).toBeVisible();
    await expect(dexal.getByText('più conveniente')).toBeVisible();
    await expect(dexal).toContainText('0,60 €/Litro');
  });

  test('«ti serve!» sta sulla voce e somma le sue varianti', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    // Scottex non ha altre varianti ed è a 0: serve. (Aspettarlo dice anche che le righe ci sono.)
    await expect(groupRow(page, 'Scottex').getByText('ti serve!', { exact: true })).toBeVisible();
    // Dexal è a 0, ma lo Svelto della stessa voce ne ha 6: la voce non serve.
    const piatti = groupRow(page, 'Detergente piatti');
    await expect(piatti).toContainText('6 pezzi');
    await expect(piatti.getByText('ti serve!')).toHaveCount(0);
    // Lo Svelto scende a 1: in tutto 1 pezzo, e ora la voce serve.
    const svelto = row(page, 'Svelto Detergente piatti');
    for (let i = 0; i < 5; i += 1) {
      await svelto.getByRole('button', { name: /^Togli un pezzo di/ }).click();
      await expect(svelto.getByTestId('current-stock')).toHaveText(String(5 - i));
    }
    await expect(piatti.getByText('ti serve!', { exact: true })).toBeVisible();
    await expect(piatti).toContainText('1 pezzo');
  });

  test('sul telefono le righe compatte', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.goto('/dispensa');
    const svelto = row(page, 'Svelto Detergente piatti');
    await expect(svelto).toContainText('3 Litro · Risparmio Casa');
    await expect(svelto).toContainText('2,97 € · 0,99 €/Litro');
    await expect(page.locator('table')).toHaveCount(0);
  });

  test('Elimina chiede conferma', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    const actions = page.getByRole('button', { name: 'Azioni per Scottex' });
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
    await expect(page.getByRole('link', { name: 'Nuova voce' })).toBeFocused();
    // La voce resta, senza varianti.
    await expect(page.getByRole('link', { name: 'Aggiungi una variante a Scottex' })).toBeVisible();
  });

  test('Sezioni: aggiungi, rinomina, elimina', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Sezioni' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sezioni' });
    await dialog.getByRole('textbox', { name: 'Nuova sezione' }).fill('Igiene corpo');
    await dialog.getByRole('button', { name: 'Aggiungi' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Igiene corpo»' })).toBeVisible();

    const bagno = dialog.getByRole('textbox', { name: 'Nome di «Bagno»' });
    await bagno.fill('Bagno e sanitari');
    await bagno.press('Enter');
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Bagno e sanitari»' })).toBeVisible();

    // Eliminare una sezione chiede conferma e dice che fine fanno i suoi prodotti.
    const dropCucina = dialog.getByRole('button', { name: 'Elimina «Cucina»' });
    await dropCucina.click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Cucina»?' });
    await expect(confirm).toContainText('Le sue 2 voci restano, senza sezione.');
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(confirm).toBeHidden();
    await expect(dropCucina).toBeFocused();

    await dialog.getByRole('button', { name: 'Elimina «Lavatrice»' }).click();
    const confirmLavatrice = page.getByRole('alertdialog', { name: 'Eliminare «Lavatrice»?' });
    await expect(confirmLavatrice).toContainText('Non ci sono voci in questa sezione.');
    await confirmLavatrice.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Lavatrice»' })).toHaveCount(0);
    await expect(dialog.getByRole('textbox', { name: 'Nuova sezione' })).toBeFocused();
    expect(mock.sectionWrites).toEqual([
      { method: 'POST', body: { name: 'Igiene corpo' } },
      { method: 'PATCH', id: BAGNO, body: { name: 'Bagno e sanitari' } },
      { method: 'DELETE', id: LAVATRICE },
    ]);

    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Bagno e sanitari',
      'Cucina',
      'Igiene corpo',
      'Senza sezione',
    ]);
  });

  test('a occhio: il livello si sceglie dal menu della voce', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Detersivo', tracking: 'level', level: 2, levelCheckedAt: daysAgo(1) },
    ]);
    await page.goto('/dispensa');
    const detersivo = groupRow(page, 'Detersivo');
    const level = detersivo.getByRole('combobox', { name: 'Quanto Detersivo c’è' });
    await expect(level).toContainText('Medio');
    await expect(row(page, 'Detersivo').getByTestId('current-stock')).toHaveCount(0);
    await level.click();
    await page.getByRole('option', { name: 'Poco' }).click();
    await expect(level).toContainText('Poco');
    await expect(detersivo.getByText('ti serve!', { exact: true })).toBeVisible();
    await expect(level).toBeFocused();
    expect(mock.groupWrites.map((w) => w.body)).toEqual([{ level: 1 }]);
  });

  test('una variante nuova con tutti i campi', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await newVariant(page, 'Detergente piatti');
    const dialog = page.getByRole('region', { name: 'Nuova variante' });
    await expect(dialog.getByRole('combobox', { name: 'Voce' })).toContainText('Detergente piatti');
    await dialog.getByLabel('Marca').fill('Finish');
    await dialog.getByLabel('Quantità per confezione').fill('0,94');
    await dialog.getByLabel('Unità', { exact: true }).fill('Litro');
    await dialog.getByLabel('Prezzo (€)').fill('4,07 €');
    await dialog.getByRole('combobox', { name: 'Negozio' }).click();
    await page.getByRole('option', { name: 'Eurospin' }).click();
    const choice = dialog.getByRole('group', { name: 'Qualità o risparmio' });
    await expect(choice.getByRole('button', { name: 'Nessuna' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await choice.getByRole('button', { name: '⭐ Qualità' }).click();
    await dialog.getByLabel('Extra').fill('42 lavaggi');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.created).toEqual([
      {
        groupId: groupIdOf(mock, 'Detergente piatti'),
        brand: 'Finish',
        packageQty: 0.94,
        unit: 'Litro',
        packagePrice: 4.07,
        storeId: EUROSPIN,
        choice: 'quality',
        note: '42 lavaggi',
      },
    ]);
    await expect(row(page, 'Finish Detergente piatti')).toContainText('4,33 €/Litro');
  });

  test('in modifica i campi partono dal prodotto, e svuotare la marca manda null', async ({
    page,
  }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('button', { name: 'Azioni per Svelto Detergente piatti' })
      .click();
    await page.getByRole('menuitem', { name: 'Modifica' }).click();
    const dialog = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await expect(dialog.getByLabel('Quantità per confezione')).toHaveValue('3');
    await expect(dialog.getByLabel('Prezzo (€)')).toHaveValue('2,97');
    await expect(dialog.getByRole('combobox', { name: 'Negozio' })).toContainText('Risparmio Casa');
    await expect(dialog.getByRole('combobox', { name: 'Voce' })).toContainText('Detergente piatti');
    await expect(
      dialog.getByRole('group', { name: 'Qualità o risparmio' }).getByRole('button', {
        name: '⭐ Qualità',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    await dialog.getByLabel('Marca').fill('');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches[0]?.body).toMatchObject({
      groupId: groupIdOf(mock, 'Detergente piatti'),
      brand: null,
      packageQty: 3,
      packagePrice: 2.97,
      storeId: RISPARMIO,
      choice: 'quality',
      note: 'Pacco da 3',
    });
  });

  test('quantità o prezzo sbagliati lo dicono e Salva resta spento', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await newVariant(page, 'Scottex');
    const dialog = page.getByRole('region', { name: 'Nuova variante' });
    const qty = dialog.getByLabel('Quantità per confezione');
    await qty.fill('abc');
    // L'errore compare uscendo dal campo: mentre si scrive «0,» non è ancora un numero.
    await qty.blur();
    await expect(qty).toHaveAttribute('aria-invalid', 'true');
    await expect(qty).toHaveAccessibleDescription('Scrivi un numero più grande di zero, es. 0,75');
    const save = dialog.getByRole('button', { name: 'Salva' });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await qty.fill('1');
    await dialog.getByLabel('Prezzo (€)').fill('-2');
    await dialog.getByLabel('Prezzo (€)').blur();
    await expect(dialog.getByLabel('Prezzo (€)')).toHaveAccessibleDescription(
      'Scrivi un prezzo, es. 2,97',
    );
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await save.focus();
    await expect(save).toBeFocused();
    await save.click({ force: true });
    await expect(page).toHaveURL(/\/dispensa\/nuovo\?voce=/);
    expect(mock.created).toEqual([]);
  });

  test('il carico parte dal negozio del prodotto', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await row(page, 'Dexal Detergente piatti')
      .getByRole('button', { name: 'Azioni per Dexal Detergente piatti' })
      .click();
    await page.getByRole('menuitem', { name: 'Carico…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Carico di Dexal Detergente piatti' });
    await expect(dialog.getByRole('combobox', { name: 'Negozio' })).toContainText('Eurospin');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.movements[0]?.body).toMatchObject({ type: 'add', quantity: 1, storeId: EUROSPIN });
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
    const dialog = page.getByRole('region', { name: 'Nuova variante' });
    await dialog.getByLabel('Marca').fill('Scottex');
    await dialog.getByLabel('Extra').fill('Rotoli da 4');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Prodotto non salvato');
    await expect(page).toHaveURL(/\/dispensa\/nuovo\?voce=/);
    await expect(dialog.getByLabel('Marca')).toHaveValue('Scottex');
    await expect(dialog.getByLabel('Extra')).toHaveValue('Rotoli da 4');
    expect(mock.created).toEqual([]);
  });

  test('due prodotti uguali di misura diversa si distinguono anche a parole', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Latte', brand: 'Granarolo', packageQty: 1, unit: 'Litro', currentStock: 2 },
      { name: 'Latte', brand: 'Granarolo', packageQty: 0.5, unit: 'Litro', currentStock: 1 },
    ]);
    await page.goto('/dispensa');
    const big = 'Granarolo Latte · 1 Litro';
    const small = 'Granarolo Latte · 0,5 Litro';
    await expect(page.getByRole('button', { name: `Azioni per ${big}`, exact: true })).toHaveCount(
      1,
    );
    await expect(
      page.getByRole('button', { name: `Azioni per ${small}`, exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: `Togli un pezzo di ${small}`, exact: true }),
    ).toHaveCount(1);

    await page.getByRole('button', { name: `Azioni per ${small}`, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Carico…' }).click();
    const load = page.getByRole('dialog', { name: `Carico di ${small}` });
    await expect(load).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(load).toBeHidden();

    // Il menu di prima può essere ancora nella sua animazione d'uscita: «Elimina» va
    // cercato nel menu di questa voce.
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
