import { expect, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi } from './dispensa-mock.ts';

// Le voci della Dispensa a pezzi o a occhio, con l'API finta nel browser.
const card = (page: Page, name: string) =>
  page.locator(`[data-testid="product-card"][data-product-name="${name}"]`);

test.describe('Dispensa: a pezzi o a occhio', () => {
  test('le schede hanno il bordo sottile e, sotto, l’ombra morbida', async ({ page }) => {
    await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    const shadow = await card(page, 'Latte').evaluate((el) => getComputedStyle(el).boxShadow);
    // Il bordo è un ring di 1 px (primitivo Card), l'ombra morbida viene dal wrapper.
    expect(shadow).toContain('0px 0px 0px 1px');
    expect(shadow).toContain('18px 36px -26px');
  });

  test('a pezzi: −1 e +1 subito, e «ti serve» quando ne resta uno', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    const latte = card(page, 'Latte');
    await expect(latte.getByTestId('current-stock')).toHaveText('2');
    await expect(latte.getByText('ti serve')).toHaveCount(0);

    const minus = latte.getByRole('button', { name: 'Togli un pezzo di Latte' });
    await minus.click();
    await expect(latte.getByTestId('current-stock')).toHaveText('1');
    await expect(latte.getByText('ti serve!', { exact: true })).toBeVisible();
    // La scheda resta: il fuoco non cade sulla pagina.
    await expect(minus).toBeFocused();

    await latte.getByRole('button', { name: 'Aggiungi un pezzo di Latte' }).click();
    await expect(latte.getByTestId('current-stock')).toHaveText('2');
    await expect(latte.getByText('ti serve')).toHaveCount(0);
    expect(mock.movements.map((m) => m.body)).toEqual([
      { type: 'remove', quantity: 1 },
      { type: 'add', quantity: 1 },
    ]);
  });

  test('a occhio: il livello si sceglie sulla scheda', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Detersivo', tracking: 'level', level: 2, levelCheckedAt: daysAgo(1) },
    ]);
    await page.goto('/dispensa');
    const levels = card(page, 'Detersivo').getByRole('group', { name: 'Quanto Detersivo c’è' });
    await expect(levels.getByRole('button', { name: 'Medio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card(page, 'Detersivo').getByTestId('current-stock')).toHaveCount(0);
    await levels.getByRole('button', { name: 'Poco' }).click();
    await expect(levels.getByRole('button', { name: 'Poco' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card(page, 'Detersivo').getByText('ti serve')).toBeVisible();
    expect(mock.patches.map((p) => p.body)).toEqual([{ level: 1 }]);
  });

  test('da controllare: le voci a occhio non guardate da 3 settimane', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Sale', tracking: 'level', level: 3, levelCheckedAt: daysAgo(30) },
      { name: 'Olio', tracking: 'level', level: 2, levelCheckedAt: daysAgo(2) },
      { name: 'Pasta', currentStock: 0 },
    ]);
    await page.goto('/dispensa');
    const due = page.getByRole('region', { name: 'Da controllare' });
    await expect(due.getByText('Sale')).toBeVisible();
    await expect(due.getByText('Olio')).toHaveCount(0);
    await expect(due.getByText('Pasta')).toHaveCount(0);

    await due.getByRole('button', { name: 'Va bene così: Sale' }).click();
    await expect(due.getByText('Tutto a posto: niente da controllare.')).toBeVisible();
    await expect(due.getByRole('heading', { name: 'Da controllare' })).toBeFocused();
    expect(mock.patches).toEqual([{ id: mock.products[0]?.id, body: { level: 3 } }]);
  });

  test('−1 premuto due volte di fila toglie un pezzo solo', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Uova', currentStock: 1 }], [], {
      slowMovesMs: 400,
    });
    await page.goto('/dispensa');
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
    await card(page, 'Latte').getByRole('button', { name: 'Aggiungi un pezzo di Latte' }).click();
    await expect.poll(() => mock.reads).toBe(2);
    await card(page, 'Pane').getByRole('button', { name: 'Aggiungi un pezzo di Pane' }).click();
    await expect.poll(() => mock.served).toBe(3);
    await page.waitForTimeout(300);
    await expect(card(page, 'Pane').getByTestId('current-stock')).toHaveText('2');
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('3');
  });

  test('due voci controllate di fila: il fuoco va su quella dopo', async ({ page }) => {
    const old = { tracking: 'level' as const, level: 2, levelCheckedAt: daysAgo(30) };
    const mock = await mockDispensaApi(
      page,
      ['Aceto', 'Burro', 'Caffè', 'Dado'].map((name) => ({ name, ...old })),
      [],
      // La rilettura del primo controllo arriva per ultima.
      { readDelays: [0, 600] },
    );
    await page.goto('/dispensa');
    const due = page.getByRole('region', { name: 'Da controllare' });
    await due.getByRole('button', { name: 'Va bene così: Aceto' }).click();
    await expect.poll(() => mock.reads).toBe(2);
    await due.getByRole('button', { name: 'Va bene così: Burro' }).click();
    await expect(due.getByText('Burro')).toHaveCount(0);
    await expect(
      due.getByRole('group', { name: 'Quanto Caffè c’è' }).getByRole('button', { name: 'Finito' }),
    ).toBeFocused();
  });

  test('un controllo non salvato non sposta il fuoco più tardi', async ({ page }) => {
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
    const due = page.getByRole('region', { name: 'Da controllare' });
    await due.getByRole('button', { name: 'Va bene così: Aceto' }).click();
    await expect(page.getByRole('alert')).toContainText('Modifica non salvata.');
    // Poi il burro si controlla dalla sua scheda: il fuoco resta lì.
    const poco = card(page, 'Burro')
      .getByRole('group', { name: 'Quanto Burro c’è' })
      .getByRole('button', { name: 'Poco' });
    await poco.click();
    await expect(due.getByText('Burro')).toHaveCount(0);
    await expect(poco).toBeFocused();
  });

  test('se la dispensa non risponde, «Da controllare» non dice che è tutto a posto', async ({
    page,
  }) => {
    await mockDispensaApi(page, [], [], { failReads: true });
    await page.goto('/dispensa');
    await expect(page.getByRole('alert')).toContainText('La dispensa non risponde.');
    const due = page.getByRole('region', { name: 'Da controllare' });
    await expect(due).toContainText('Da rileggere: la dispensa non ha risposto.');
    await expect(due.getByText('Tutto a posto: niente da controllare.')).toHaveCount(0);
  });

  test('«Da controllare» si aggiorna da solo quando passano i giorni', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await mockDispensaApi(page, [
      { name: 'Sale', tracking: 'level', level: 3, levelCheckedAt: daysAgo(20) },
    ]);
    await page.goto('/dispensa');
    const due = page.getByRole('region', { name: 'Da controllare' });
    await expect(due.getByText('Tutto a posto: niente da controllare.')).toBeVisible();
    // Due giorni dopo, con la pagina aperta, sono più di 3 settimane.
    await page.clock.fastForward(2 * 24 * 60 * 60 * 1000);
    await expect(due.getByRole('button', { name: 'Va bene così: Sale' })).toBeVisible();
  });

  test('«Carico…» apre il carico della voce', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', currentStock: 1 }]);
    await page.goto('/dispensa');
    await card(page, 'Latte').getByRole('button', { name: 'Carico…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Carico di Latte' });
    await dialog.getByLabel('Quantità (pezzi)').fill('3');
    await dialog.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(dialog).toBeHidden();
    await expect(card(page, 'Latte').getByTestId('current-stock')).toHaveText('4');
    expect(mock.movements[0]?.body).toMatchObject({ type: 'add', quantity: 3 });
  });

  test('il numero dei pezzi si annuncia quando cambia', async ({ page }) => {
    await mockDispensaApi(page, [{ name: 'Latte', currentStock: 2 }]);
    await page.goto('/dispensa');
    const latte = card(page, 'Latte');
    await latte.getByRole('button', { name: 'Togli un pezzo di Latte' }).click();
    await expect(latte.locator('[aria-live="polite"]')).toHaveText('1 pezzo');
  });

  test('la finestra della voce sceglie a pezzi o a occhio', async ({ page }) => {
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Nuovo prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill('Caffè');
    await dialog.getByLabel('Unità di misura').fill('Pezzo');
    const tracking = dialog.getByRole('group', { name: 'Come la conti' });
    await expect(tracking.getByRole('button', { name: 'A pezzi' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await tracking.getByRole('button', { name: 'A occhio' }).click();
    await expect(dialog.getByText('Basta dire se è finito, poco, medio o tanto.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.created[0]).toMatchObject({ name: 'Caffè', tracking: 'level' });
    // Mai controllata: sta tra quelle da controllare, col livello da scegliere.
    const due = page.getByRole('region', { name: 'Da controllare' });
    await expect(due.getByRole('group', { name: 'Quanto Caffè c’è' })).toBeVisible();
    const fine = due.getByRole('button', { name: 'Va bene così: Caffè' });
    await expect(fine).toBeDisabled();
    // Spento anche a vederlo, pur restando raggiungibile con la tastiera.
    await expect(fine).toHaveCSS('opacity', '0.5');
  });
});
