import { expect, type Page, test } from '@playwright/test';

// La finestra Utilità: si apre dall'intestazione su ogni pagina, galleggia sopra la
// pagina (che resta usabile), si sposta trascinandola e tiene i numeri scritti.

const panel = (page: Page) => page.getByRole('region', { name: 'Utilità' });
const toggle = (page: Page) => page.getByRole('button', { name: 'Utilità', exact: true });

async function openTool(page: Page, search: string, name: string) {
  await panel(page).getByRole('searchbox').fill(search);
  await panel(page).getByRole('button', { name, exact: true }).click();
  await expect(panel(page).getByRole('heading', { name })).toBeVisible();
}

test.describe('finestra Utilità', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/quale-conviene');
    await expect(toggle(page)).toBeVisible();
  });

  test('si apre da ogni pagina e fa i conti lì, senza cambiare pagina', async ({ page }) => {
    await toggle(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page).getByRole('searchbox')).toBeFocused();
    await openTool(page, 'sconto', 'Sconto');
    await panel(page).getByLabel('Prezzo (€)').fill('10');
    await panel(page).getByLabel('Sconto (%)').fill('20');
    await expect(panel(page).getByText('8,00 €')).toBeVisible();
    await expect(page).toHaveURL(/\/quale-conviene$/);
  });

  test('i numeri restano chiudendo la finestra e cambiando pagina', async ({ page }) => {
    await toggle(page).click();
    await openTool(page, 'sconto', 'Sconto');
    await panel(page).getByLabel('Prezzo (€)').fill('10');
    await panel(page).getByRole('button', { name: 'Chiudi le utilità' }).click();
    await expect(panel(page)).toBeHidden();
    await expect(toggle(page)).toBeFocused();
    await page.getByRole('link', { name: 'Risparmio Casa' }).click();
    await expect(page).toHaveURL(/\/$/);
    await toggle(page).click();
    await expect(panel(page).getByLabel('Prezzo (€)')).toHaveValue('10');
  });

  test('nella finestra la spiegazione si apre con «Come funziona»', async ({ page }) => {
    await toggle(page).click();
    await openTool(page, 'sconto', 'Sconto');
    const example = panel(page).getByText(/Esempio: 100 € scontati del 30%/);
    await expect(example).toBeHidden();
    await panel(page).getByText('Come funziona').click();
    await expect(example).toBeVisible();
  });

  test('Esc la chiude e il fuoco torna sul pulsante', async ({ page }) => {
    await toggle(page).click();
    await panel(page).getByRole('searchbox').press('Escape');
    await expect(panel(page)).toBeHidden();
    await expect(toggle(page)).toBeFocused();
  });

  test('le utilità aperte tengono i loro numeri; «Ricomincia» li cancella', async ({ page }) => {
    await toggle(page).click();
    await openTool(page, 'sconto', 'Sconto');
    await panel(page).getByLabel('Prezzo (€)').fill('10');
    await panel(page).getByRole('button', { name: 'Tutte le utilità' }).click();
    await openTool(page, 'iva', 'IVA');
    await panel(page).getByLabel('Importo (€)').fill('100');
    await panel(page).getByRole('button', { name: 'Tutte le utilità' }).click();
    await openTool(page, 'sconto', 'Sconto');
    await expect(panel(page).getByLabel('Prezzo (€)')).toHaveValue('10');
    await panel(page).getByRole('button', { name: 'Ricomincia' }).click();
    await expect(panel(page).getByLabel('Prezzo (€)')).toHaveValue('');
  });

  test('si sposta trascinando la barra del titolo e resta dentro lo schermo', async ({ page }) => {
    await toggle(page).click();
    const handle = panel(page).getByRole('button', { name: 'Sposta la finestra' });
    const before = await panel(page).boundingBox();
    const grip = await handle.boundingBox();
    if (!before || !grip) throw new Error('finestra non visibile');
    const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 300, y + 120, { steps: 5 });
    await page.mouse.up();
    const after = await panel(page).boundingBox();
    expect(after?.x).toBeCloseTo(before.x - 300, -1);
    expect(after?.y).toBeCloseTo(before.y + 120, -1);
    // Trascinata fuori dallo schermo, resta dentro.
    await page.mouse.move(x - 300, y + 120);
    await page.mouse.down();
    await page.mouse.move(-500, -500, { steps: 5 });
    await page.mouse.up();
    const inside = await panel(page).boundingBox();
    expect(inside?.x).toBeGreaterThanOrEqual(0);
    expect(inside?.y).toBeGreaterThanOrEqual(0);
    // Da tastiera, con le frecce.
    await handle.focus();
    await handle.press('ArrowRight');
    await expect.poll(async () => (await panel(page).boundingBox())?.x).toBe((inside?.x ?? 0) + 16);
    // La posizione si ricorda.
    const kept = await panel(page).boundingBox();
    await page.reload();
    await toggle(page).click();
    await expect.poll(async () => (await panel(page).boundingBox())?.x).toBe(kept?.x);
  });

  test('la pagina sotto resta usabile', async ({ page }) => {
    await toggle(page).click();
    await page.getByRole('link', { name: 'Risparmio Casa' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(panel(page)).toBeVisible();
  });

  test('«Riduci» lascia solo la barra del titolo', async ({ page }) => {
    await toggle(page).click();
    await panel(page).getByRole('button', { name: 'Riduci' }).click();
    await expect(panel(page).getByRole('searchbox')).toBeHidden();
    await panel(page).getByRole('button', { name: 'Espandi' }).click();
    await expect(panel(page).getByRole('searchbox')).toBeVisible();
  });

  test('«Apri come pagina» porta alla pagina e chiude la finestra', async ({ page }) => {
    await toggle(page).click();
    await openTool(page, 'sconto', 'Sconto');
    await panel(page).getByRole('link', { name: 'Apri come pagina' }).click();
    await expect(page).toHaveURL(/\/utilita\/sconto$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sconto' })).toBeVisible();
    await expect(panel(page)).toBeHidden();
  });

  test('le preferite valgono nella finestra e nella pagina Utilità', async ({ page }) => {
    await toggle(page).click();
    const preferite = panel(page).getByRole('list', { name: 'Preferite' });
    await expect(panel(page).getByText('Nessuna ancora')).toBeVisible();
    await openTool(page, 'sconto', 'Sconto');
    await panel(page).getByRole('button', { name: 'Aggiungi ai preferiti' }).click();
    await panel(page).getByRole('button', { name: 'Tutte le utilità' }).click();
    await panel(page).getByRole('searchbox').fill('');
    await expect(preferite.getByRole('button', { name: 'Sconto', exact: true })).toBeVisible();
    await panel(page).getByRole('button', { name: 'Chiudi le utilità' }).click();
    await page.getByRole('button', { name: 'App' }).click();
    await page
      .getByRole('link', { name: /Utilità/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/utilita$/);
    await expect(page.getByRole('heading', { name: 'Preferite' })).toBeVisible();
    await expect(page.locator('a[href="/utilita/sconto"]')).toBeVisible();
  });

  test('Ctrl+clic su «Apri come pagina» apre un’altra scheda e lascia la finestra', async ({
    page,
    context,
  }) => {
    await toggle(page).click();
    await openTool(page, 'sconto', 'Sconto');
    const tab = context.waitForEvent('page');
    await panel(page)
      .getByRole('link', { name: 'Apri come pagina' })
      .click({ modifiers: ['ControlOrMeta'] });
    await (await tab).close();
    await expect(panel(page)).toBeVisible();
  });

  test('la maniglia dice come spostarla; il pulsante punta alla finestra solo quando c’è', async ({
    page,
  }) => {
    await expect(toggle(page)).not.toHaveAttribute('aria-controls');
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-controls', 'utilita-finestra');
    await expect(
      panel(page).getByRole('button', { name: 'Sposta la finestra' }),
    ).toHaveAccessibleDescription(/frecce/);
  });

  test('se il codice della finestra non arriva, la pagina resta e lo dice', async ({ page }) => {
    await page.route(/ToolsWindow-[^/]*\.js$/, (route) => route.abort());
    await toggle(page).click();
    await expect(page.getByRole('alert')).toContainText('ricarica la pagina');
    await expect(page.getByRole('link', { name: 'Risparmio Casa' })).toBeVisible();
  });

  test('nell’elenco ogni utilità ha la sua riga di descrizione', async ({ page }) => {
    await toggle(page).click();
    await expect(
      panel(page).getByRole('button', { name: 'Sconto', exact: true }),
    ).toHaveAccessibleDescription(/prezzo finale dopo uno sconto/);
    await expect(panel(page).getByText('Calcola il prezzo finale dopo uno sconto')).toBeVisible();
  });

  test('le preferite si fissano dall’elenco e salgono in cima', async ({ page }) => {
    await toggle(page).click();
    await panel(page).getByRole('button', { name: 'Aggiungi «Sconto» ai preferiti' }).click();
    const first = panel(page).getByRole('list').first();
    await expect(first).toHaveAccessibleName('Preferite');
    await expect(first.getByRole('button', { name: 'Sconto', exact: true })).toBeVisible();
    // Il fuoco segue la puntina, che ora sta tra le preferite.
    const unpin = panel(page).getByRole('button', { name: 'Togli «Sconto» dai preferiti' });
    await expect(unpin).toBeFocused();
    await unpin.click();
    await expect(panel(page).getByText('Nessuna ancora')).toBeVisible();
    await expect(
      panel(page).getByRole('button', { name: 'Aggiungi «Sconto» ai preferiti' }),
    ).toBeFocused();
  });

  test('sul telefono sta dentro lo schermo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await toggle(page).click();
    const box = await panel(page).boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);
  });
});
