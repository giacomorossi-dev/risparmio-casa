import { expect, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi, openGroup } from './dispensa-mock.ts';

// I prodotti della Dispensa a pezzi o a occhio, con l'API finta nel browser.
/** La riga di una marca: c'è solo col prodotto aperto (`openGroup`). */
const card = (page: Page, name: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${name}"]`);

/** La riga del prodotto: la pillola del livello e il totale o, a occhio, il menu del livello. */
const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);

/** «Mostra: Da controllare N»: l'elenco da controllare al posto delle categorie. */
const showToCheck = async (page: Page) => {
  await page.getByRole('button', { name: /^Da controllare \d+$/ }).click();
  return page.getByRole('region', { name: 'Da controllare' });
};

/**
 * «Carico…» dal ⋯ della marca (il prodotto dev'essere aperto). `label` è il nome coi pezzi
 * («Latte · 1 Litro»), quello di menu e finestra; senza quantità è il titolo della riga.
 */
const openLoad = async (page: Page, title: string, label = title) => {
  await card(page, title)
    .getByRole('button', { name: `Azioni per ${label}` })
    .click();
  await page.getByRole('menuitem', { name: 'Carico…' }).click();
  return page.getByRole('dialog', { name: `Carico di ${label}` });
};

const RECENT_STORES = 'rc:dispensa:negozi';

/** Le insegne dei Volantini per il negozio del carico: le marche (Barilla) non sono negozi. */
const RETAILERS = [
  { slug: 'pet-store-conad', name: 'Pet Store Conad' },
  { slug: 'conad', name: 'Conad' },
  { slug: 'coop', name: 'Coop' },
  { slug: 'barilla', name: 'Barilla', kind: 'brand' as const },
];

test.describe('Dispensa: a pezzi o a occhio', () => {
  test('le schede delle sezioni hanno il bordo sottile e, sotto, l’ombra morbida', async ({
    page,
  }) => {
    await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    const shadow = await page
      .getByTestId('dispensa-section')
      .first()
      .evaluate((el) => getComputedStyle(el).boxShadow);
    // Il bordo è un ring di 1 px (primitivo Card), l'ombra morbida viene dal wrapper.
    expect(shadow).toContain('0px 0px 0px 1px');
    expect(shadow).toContain('18px 36px -26px');
  });

  test('a pezzi: −1 e +1 subito sulla marca, e «Poco» quando ne resta uno', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    const voce = groupRow(page, 'Latte');
    // −1 e +1 stanno sulla marca, anche se è una sola: la riga del prodotto non li ha.
    await expect(voce.getByRole('button', { name: /pezzo di/ })).toHaveCount(0);
    await expect(voce).toContainText('2 pezzi');
    await expect(voce.getByText('Poco', { exact: true })).toHaveCount(0);
    await openGroup(page, 'Latte');
    const latte = card(page, 'Latte');
    await expect(latte.getByTestId('current-stock')).toHaveText('2');

    const minus = latte.getByRole('button', { name: 'Togli un pezzo di Latte' });
    await minus.click();
    await expect(latte.getByTestId('current-stock')).toHaveText('1');
    await expect(voce).toContainText('1 pezzo');
    await expect(voce.getByText('Poco', { exact: true })).toBeVisible();
    // La scheda resta: il fuoco non cade sulla pagina.
    await expect(minus).toBeFocused();

    await latte.getByRole('button', { name: 'Aggiungi un pezzo di Latte' }).click();
    await expect(latte.getByTestId('current-stock')).toHaveText('2');
    await expect(voce.getByText('Poco', { exact: true })).toHaveCount(0);
    expect(mock.movements.map((m) => m.body)).toEqual([
      { type: 'remove', quantity: 1 },
      { type: 'add', quantity: 1 },
    ]);
  });

  test('da controllare: i prodotti a occhio non guardati da 3 settimane', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Sale', tracking: 'level', level: 3, levelCheckedAt: daysAgo(30) },
      { name: 'Olio', tracking: 'level', level: 2, levelCheckedAt: daysAgo(2) },
      { name: 'Pasta', currentStock: 0 },
    ]);
    await page.goto('/dispensa');
    await expect(page.getByRole('button', { name: 'Da controllare 1' })).toBeVisible();
    const due = await showToCheck(page);
    await expect(due.getByText('Sale')).toBeVisible();
    await expect(due.getByText('Olio')).toHaveCount(0);
    await expect(due.getByText('Pasta')).toHaveCount(0);

    await due.getByRole('button', { name: 'Va bene così: Sale' }).click();
    await expect(due.getByText('Tutto a posto: niente da controllare.')).toBeVisible();
    await expect(due.getByRole('heading', { name: 'Da controllare' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Da controllare 0' })).toBeVisible();
    expect(mock.groupWrites).toEqual([
      { method: 'PATCH', id: mock.groups[0]?.id, body: { level: 3 } },
    ]);
  });

  test('−1 premuto due volte di fila toglie un pezzo solo', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Uova', currentStock: 1 }], [], {
      slowMovesMs: 400,
    });
    await page.goto('/dispensa');
    await openGroup(page, 'Uova');
    const uova = card(page, 'Uova');
    await uova.getByRole('button', { name: 'Togli un pezzo di Uova' }).dblclick();
    await expect(uova.getByTestId('current-stock')).toHaveText('0');
    expect(mock.movements).toHaveLength(1);
  });

  test('una rilettura che arriva tardi non rimette i numeri vecchi', async ({ page }) => {
    // La rilettura dopo il +1 sul latte arriva dopo quella del +1 sul pane.
    const mock = await mockDispensaApi(
      page,
      [
        { name: 'Latte', currentStock: 2 },
        { name: 'Pane', currentStock: 1 },
      ],
      [],
      { readDelays: [0, 800] },
    );
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    await openGroup(page, 'Pane');
    await card(page, 'Latte').getByRole('button', { name: 'Aggiungi un pezzo di Latte' }).click();
    await expect.poll(() => mock.reads).toBe(2);
    await card(page, 'Pane').getByRole('button', { name: 'Aggiungi un pezzo di Pane' }).click();
    await expect.poll(() => mock.served).toBe(3);
    await page.waitForTimeout(300);
    await expect(card(page, 'Pane').getByTestId('current-stock')).toHaveText('2');
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('3');
  });

  test('due prodotti controllati di fila: il fuoco va su quello dopo', async ({ page }) => {
    const old = { tracking: 'level' as const, level: 2, levelCheckedAt: daysAgo(30) };
    const mock = await mockDispensaApi(
      page,
      ['Aceto', 'Burro', 'Caffè', 'Dado'].map((name) => ({ name, ...old })),
      [],
      // La rilettura del primo controllo arriva per ultima.
      { readDelays: [0, 600] },
    );
    await page.goto('/dispensa');
    const due = await showToCheck(page);
    await due.getByRole('button', { name: 'Va bene così: Aceto' }).click();
    await expect.poll(() => mock.reads).toBe(2);
    await due.getByRole('button', { name: 'Va bene così: Burro' }).click();
    await expect(due.getByText('Burro')).toHaveCount(0);
    await expect(
      due
        .getByRole('group', { name: 'Quanto Caffè c’è' })
        .getByRole('button', { name: 'Terminato' }),
    ).toBeFocused();
  });

  test('un controllo non salvato lascia il prodotto da controllare, col fuoco', async ({
    page,
  }) => {
    const old = { tracking: 'level' as const, level: 2, levelCheckedAt: daysAgo(30) };
    await mockDispensaApi(
      page,
      [
        { name: 'Aceto', ...old },
        { name: 'Burro', ...old },
      ],
      [],
      { failPatches: 1 },
    );
    await page.goto('/dispensa');
    const due = await showToCheck(page);
    const fine = due.getByRole('button', { name: 'Va bene così: Aceto' });
    await fine.click();
    await expect(page.getByRole('alert')).toContainText('Modifica non salvata.');
    // Non salvato: l'aceto resta da controllare, e il fuoco resta su di lui.
    await expect(due.getByText('Aceto')).toBeVisible();
    await expect(fine).toBeFocused();
    // Poi il burro si controlla dalla sua riga: il fuoco resta lì.
    await page.getByRole('button', { name: 'Tutti', exact: true }).click();
    const level = groupRow(page, 'Burro').getByRole('combobox', { name: 'Quanto Burro c’è' });
    await level.click();
    await page.getByRole('option', { name: 'Poco' }).click();
    await expect(level).toContainText('Poco');
    await expect(level).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
    // Da controllare resta solo l'aceto.
    await showToCheck(page);
    await expect(due.getByText('Aceto')).toBeVisible();
    await expect(due.getByText('Burro')).toHaveCount(0);
  });

  test('se la dispensa non risponde, «Da controllare» non dice che è tutto a posto', async ({
    page,
  }) => {
    await mockDispensaApi(page, [], [], { failReads: true });
    await page.goto('/dispensa');
    await expect(page.getByRole('alert')).toContainText('La dispensa non risponde.');
    await page.getByRole('button', { name: /^Da controllare \d+$/ }).click();
    await expect(
      page.getByText('La dispensa non si è letta: ricarica la pagina per riprovare.'),
    ).toBeVisible();
    await expect(page.getByText(/Tutto a posto/)).toHaveCount(0);
  });

  test('«Da controllare» si aggiorna da solo quando passano i giorni', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await mockDispensaApi(page, [
      { name: 'Sale', tracking: 'level', level: 3, levelCheckedAt: daysAgo(20) },
    ]);
    await page.goto('/dispensa');
    const due = await showToCheck(page);
    await expect(due.getByText('Tutto a posto: niente da controllare.')).toBeVisible();
    // Due giorni dopo, con la pagina aperta, sono più di 3 settimane.
    await page.clock.fastForward(2 * 24 * 60 * 60 * 1000);
    await expect(due.getByRole('button', { name: 'Va bene così: Sale' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Da controllare 1' })).toBeVisible();
  });

  test('«Carico…» apre il carico della marca', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }]);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte');
    await dialog.getByLabel('Quante').fill('3');
    await expect(dialog.getByText('= 3 pezzi')).toBeVisible();
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('4');
    expect(mock.movements[0]?.body).toMatchObject({ type: 'add', quantity: 3 });
    // Nessun negozio usato prima, nessuno scelto: il carico non ne ha.
    expect(mock.movements[0]?.body).not.toHaveProperty('store');
  });

  test('un carico rifiutato lascia la finestra aperta coi dati, e non ricorda il negozio', async ({
    page,
  }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }], [], {
      failMoves: true,
    });
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte');
    await dialog.getByLabel('Quante').fill('3');
    const store = dialog.getByRole('combobox', { name: 'Negozio' });
    await store.fill('Mercato rionale');
    await page.getByRole('option', { name: 'Usa «Mercato rionale»' }).click();
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();

    // La finestra resta, con quello che si era scritto, e si può riprovare.
    await expect(dialog.getByRole('alert')).toHaveText('Il carico non si è salvato: riprova.');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Quante')).toHaveValue('3');
    await expect(store).toHaveValue('Mercato rionale');
    await expect(dialog.getByRole('button', { name: 'Registra il carico' })).toBeEnabled();
    expect(mock.movements).toEqual([]);
    expect(await page.evaluate((k) => localStorage.getItem(k), RECENT_STORES)).toBeNull();
  });

  test('data svuotata: il carico vale oggi, e la finestra non si blocca', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }]);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte');
    await dialog.getByLabel('Data').fill('');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.movements[0]?.body).toMatchObject({ type: 'add', quantity: 1 });
    expect(mock.movements[0]?.body).not.toHaveProperty('occurredAt');
  });

  test('la data di partenza è quella di casa, anche dopo mezzanotte', async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: 'Europe/Rome' });
    const page = await context.newPage();
    // Le 00:30 del 30 dicembre a Roma sono ancora il 29 in UTC.
    await page.clock.setFixedTime(new Date('2026-12-29T23:30:00Z'));
    await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }]);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte');
    await expect(dialog.getByLabel('Data')).toHaveValue('2026-12-30');
    await context.close();
  });

  test('«Carico…» con la confezione: 2 pacchi da 6 sono 12 pezzi', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      {
        name: 'Latte',
        packageQty: 1,
        unit: 'Litro',
        currentStock: 1,
        packs: [
          { pieces: 1, price: 1.2 },
          { pieces: 6, price: 6 },
        ],
      },
    ]);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte', 'Latte · 1 Litro');
    const pack = dialog.getByRole('combobox', { name: 'Confezione' });
    // Di partenza la prima confezione.
    await expect(pack).toContainText('Singola · 1,20 €');
    await expect(dialog.getByText('= 1 pezzo')).toBeVisible();
    await pack.click();
    await page.getByRole('option', { name: 'Pacco da 6 · 6,00 €' }).click();
    await expect(pack).toContainText('Pacco da 6 · 6,00 €');
    await expect(dialog.getByText('= 6 pezzi')).toBeVisible();
    const quante = dialog.getByLabel('Quante');
    await quante.fill('2');
    await expect(dialog.getByText('= 12 pezzi')).toBeVisible();
    await expect(quante).toHaveAccessibleDescription('= 12 pezzi');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('13');
    expect(mock.movements.map((m) => m.body)).toEqual([
      expect.objectContaining({ type: 'add', quantity: 12 }),
    ]);
  });

  test('il negozio del carico: un’insegna dei Volantini, poi quella di partenza; svuotato, nessuno', async ({
    page,
  }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }], [], {
      retailers: RETAILERS,
    });
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');

    let dialog = await openLoad(page, 'Latte');
    let store = dialog.getByRole('combobox', { name: 'Negozio' });
    await expect(store).toHaveValue('');
    await store.fill('con');
    // Prima il nome che comincia così, poi chi lo contiene; in fondo il nome scritto.
    const options = page.getByRole('option');
    await expect(options.first()).toHaveAccessibleName('Conad');
    await expect(options.nth(1)).toHaveAccessibleName('Pet Store Conad');
    await expect(options.last()).toHaveAccessibleName('Usa «con»');
    await store.press('Enter');
    await expect(store).toHaveValue('Conad');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.movements.length).toBe(1);
    expect(mock.movements[0]?.body).toMatchObject({
      type: 'add',
      quantity: 1,
      store: { name: 'Conad', retailerSlug: 'conad' },
    });
    expect(await page.evaluate((key) => localStorage.getItem(key), RECENT_STORES)).toBe(
      JSON.stringify([{ name: 'Conad', retailerSlug: 'conad' }]),
    );

    // Il carico dopo parte dall'ultimo negozio usato.
    dialog = await openLoad(page, 'Latte');
    store = dialog.getByRole('combobox', { name: 'Negozio' });
    await expect(store).toHaveValue('Conad');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.movements.length).toBe(2);
    expect(mock.movements[1]?.body).toMatchObject({
      store: { name: 'Conad', retailerSlug: 'conad' },
    });

    // Svuotato il campo, il carico non ha negozio.
    dialog = await openLoad(page, 'Latte');
    store = dialog.getByRole('combobox', { name: 'Negozio' });
    await expect(store).toHaveValue('Conad');
    await store.fill('');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.movements.length).toBe(3);
    expect(mock.movements[2]?.body).toMatchObject({ type: 'add', quantity: 1 });
    expect(mock.movements[2]?.body).not.toHaveProperty('store');
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('4');
  });

  test('il negozio del carico scritto a mano: «Usa «Amazon»»', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }], [], {
      retailers: RETAILERS,
    });
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const dialog = await openLoad(page, 'Latte');
    const store = dialog.getByRole('combobox', { name: 'Negozio' });
    await store.fill('Amazon');
    // Nessuna insegna si chiama così: resta solo il nome scritto.
    await expect(page.getByRole('option')).toHaveCount(1);
    await page.getByRole('option', { name: 'Usa «Amazon»' }).click();
    await expect(store).toHaveValue('Amazon');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.movements.length).toBe(1);
    const body = mock.movements[0]?.body as { store?: unknown } | undefined;
    expect(body?.store).toEqual({ name: 'Amazon' });
    expect(await page.evaluate((key) => localStorage.getItem(key), RECENT_STORES)).toBe(
      JSON.stringify([{ name: 'Amazon' }]),
    );
  });

  test('il numero dei pezzi si annuncia quando cambia', async ({ page }) => {
    await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    const latte = card(page, 'Latte');
    await latte.getByRole('button', { name: 'Togli un pezzo di Latte' }).click();
    await expect(latte.locator('[aria-live="polite"]')).toHaveText('1 pezzo');
  });

  test('la pagina del prodotto sceglie a pezzi o a occhio', async ({ page }) => {
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    await page.getByRole('link', { name: 'Nuovo prodotto' }).click();
    const dialog = page.getByRole('region', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('Caffè');
    const tracking = dialog.getByRole('group', { name: 'Come la conti' });
    await expect(tracking.getByRole('button', { name: 'A pezzi' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await tracking.getByRole('button', { name: 'A occhio' }).click();
    await expect(dialog.getByText('Basta dire se è terminato, poco, medio o tanto')).toBeVisible();
    // A occhio non ci sono soglie: si dice il livello.
    await expect(dialog.getByLabel(/^Poco sotto/)).toBeHidden();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.groupWrites[0]?.body).toMatchObject({ name: 'Caffè', tracking: 'level' });
    // Mai controllato: sta tra quelli da controllare, col livello da scegliere.
    const due = await showToCheck(page);
    await expect(due.getByRole('group', { name: 'Quanto Caffè c’è' })).toBeVisible();
    const fine = due.getByRole('button', { name: 'Va bene così: Caffè' });
    await expect(fine).toBeDisabled();
    // Spento anche a vederlo, pur restando raggiungibile con la tastiera.
    await expect(fine).toHaveCSS('opacity', '0.5');
  });
});
