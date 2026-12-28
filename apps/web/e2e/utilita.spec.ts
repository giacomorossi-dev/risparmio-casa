import { expect, type Locator, type Page, test } from '@playwright/test';

// Smoke e2e dell'app Utilità (gira key-less contro il build SSR): landing,
// ricerca, pin con persistenza e pagina di un tool (componente lazy che calcola).

/** Dalla landing, col clic sulla card (navigazione nel browser, niente corse con l'SSR). */
async function openTool(page: Page, slug: string) {
  await page.goto('/utilita');
  await page.locator(`a[href="/utilita/${slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/utilita/${slug}$`));
}

async function chooseUnit(page: Page, group: Locator, unit: string) {
  await group.getByRole('combobox', { name: 'Unità' }).click();
  await page.getByRole('option', { name: unit, exact: true }).click();
}

test.describe('utilità', () => {
  test('landing: card e ricerca per keyword', async ({ page }) => {
    await page.goto('/utilita');
    await expect(page).toHaveTitle(/Utilità/);
    await expect(page.locator('a[href="/utilita/convertitore-unita"]')).toBeVisible();

    await page.getByRole('searchbox').fill('forno');
    await expect(page.locator('a[href="/utilita/forno"]')).toBeVisible();
    await expect(page.locator('a[href="/utilita/convertitore-unita"]')).toHaveCount(0);
  });

  test('pin: aggiunge ai preferiti e persiste in localStorage', async ({ page }) => {
    await page.goto('/utilita');
    await page.getByRole('button', { name: 'Aggiungi «Sconto» ai preferiti' }).click();
    await expect(page.getByRole('button', { name: 'Togli «Sconto» dai preferiti' })).toBeFocused();
    const stored = await page.evaluate(() => localStorage.getItem('utilita:pinned'));
    expect(stored).toContain('sconto');
  });

  test('tutte in una griglia sola, scelte coi filtri Gruppo e Mostra', async ({ page }) => {
    await page.goto('/utilita');
    const cards = page.locator('a[href^="/utilita/"]');
    await expect(cards).toHaveCount(29);
    await expect(page.getByText('29 utilità')).toBeVisible();
    // Niente titoli dei gruppi: il gruppo si sceglie dal menu.
    await expect(page.getByRole('heading', { name: 'Cucina', exact: true })).toHaveCount(0);

    await page.getByRole('combobox', { name: 'Gruppo' }).click();
    await page.getByRole('option', { name: 'Cucina' }).click();
    await expect(cards).toHaveCount(7);
    await expect(page.getByText('7 utilità')).toBeVisible();
    await expect(page.locator('a[href="/utilita/forno"]')).toBeVisible();
    await expect(page.locator('a[href="/utilita/sconto"]')).toHaveCount(0);

    // Il filtro si ricorda.
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Gruppo' })).toContainText('Cucina');
    await expect(cards).toHaveCount(7);
  });

  test('«Mostra: Preferite» tiene solo le fissate; senza, lo dice', async ({ page }) => {
    await page.goto('/utilita');
    await page.getByRole('button', { name: 'Aggiungi «Sconto» ai preferiti' }).click();
    await page.getByRole('button', { name: 'Aggiungi «Forno» ai preferiti' }).click();
    await page.getByRole('combobox', { name: 'Mostra' }).click();
    await page.getByRole('option', { name: 'Preferite' }).click();
    const cards = page.locator('a[href^="/utilita/"]');
    await expect(cards).toHaveCount(2);

    // Tolta una preferita, il fuoco va sulla puntina di quella che resta.
    await page.getByRole('button', { name: 'Togli «Forno» dai preferiti' }).click();
    await expect(cards).toHaveCount(1);
    const last = page.getByRole('button', { name: 'Togli «Sconto» dai preferiti' });
    await expect(last).toBeFocused();
    await last.click();
    await expect(page.getByText('Nessuna preferita')).toBeVisible();
    const showAll = page.getByRole('button', { name: 'Mostra tutte' });
    await expect(showAll).toBeFocused();
    await showAll.click();
    await expect(cards).toHaveCount(29);
  });

  test('nessun risultato: «Togli i filtri» rimette tutto', async ({ page }) => {
    await page.goto('/utilita');
    await page.getByRole('searchbox').fill('zzz');
    await expect(page.getByText('Nessuna utilità con questi filtri')).toBeVisible();
    await page.getByRole('button', { name: 'Togli i filtri' }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.locator('a[href^="/utilita/"]')).toHaveCount(29);
  });

  test('pagina tool: il componente lazy si carica e calcola', async ({ page }) => {
    // flusso reale: dalla landing si clicca la card (client-nav, niente race SSR)
    await page.goto('/utilita');
    await page.locator('a[href="/utilita/sconto"]').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sconto' })).toBeVisible();

    await page.getByLabel('Prezzo (€)').fill('100');
    await page.getByLabel('Sconto (%)').fill('30');
    await expect(page.getByText(/70,00\s*€/)).toBeVisible();
  });

  test('i campi accettano euro, percentuale e migliaia; i risultati ci sono sempre', async ({
    page,
  }) => {
    await openTool(page, 'sconto');
    await expect(page.getByRole('status').filter({ hasText: 'Risparmi' })).toContainText('—');
    await page.getByLabel('Prezzo (€)').fill('1.234,50 €');
    await page.getByLabel('Sconto (%)').fill('20 %');
    await expect(page.getByText(/987,60\s*€/)).toBeVisible();
    await expect(page.getByText(/246,90\s*€/)).toBeVisible();
  });

  test('la pagina di un’utilità la spiega in qualche riga, con un esempio', async ({ page }) => {
    await openTool(page, 'confronta-prezzi');
    await expect(page.getByText(/Esempio: latte da 1 l a 1,29 €/)).toBeVisible();
  });

  test('«Ricomincia» cancella i numeri della pagina', async ({ page }) => {
    await openTool(page, 'sconto');
    await page.getByLabel('Prezzo (€)').fill('10');
    await page.getByRole('button', { name: 'Ricomincia' }).click();
    await expect(page.getByLabel('Prezzo (€)')).toHaveValue('');
  });

  test('Quale conviene?: l’unità segue, si scrive nella quantità, il verdetto è in cima', async ({
    page,
  }) => {
    await openTool(page, 'confronta-prezzi');
    await expect(page.getByRole('heading', { level: 1, name: 'Quale conviene?' })).toBeVisible();
    const verdict = page
      .getByRole('status')
      .filter({ hasText: /Conviene|Convengono|Costano|confrontano|Scrivi prezzo/ });
    await expect(verdict).toContainText('Scrivi prezzo e quantità di almeno due prodotti.');
    const first = page.getByRole('group', { name: 'Prodotto 1' });
    const second = page.getByRole('group', { name: 'Prodotto 2' });
    await first.getByLabel('Prezzo (€)').fill('1,29');
    await first.getByLabel('Quantità').fill('1');
    await chooseUnit(page, first, 'l');
    // Il secondo prende l’unità del primo senza toccarla.
    await expect(second.getByRole('combobox', { name: 'Unità' })).toHaveText(/^\s*l(?![a-z])/);
    await second.getByLabel('Prezzo (€)').fill('0,75');
    // L’unità scritta nella quantità va nel menu.
    await second.getByLabel('Quantità').fill('500 ml');
    await expect(second.getByRole('combobox', { name: 'Unità' })).toHaveText(/^\s*ml(?![a-z])/);
    await expect(verdict).toHaveText(
      /^Conviene il 1°: 1,29\s*€ al litro\. Il 2° costa il 16,3% in più\.$/,
    );
    await expect(first).toContainText('Il più conveniente');
    await expect(second).toContainText(/1,50\s*€ al litro/);
    await expect(second).toContainText('16,3% in più');
    // Un terzo prodotto, a confezioni e in grammi: non si confronta coi litri.
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const third = page.getByRole('group', { name: 'Prodotto 3' });
    await expect(third.getByLabel('Prezzo (€)')).toBeFocused();
    await third.getByLabel('Prezzo (€)').fill('2');
    await third.getByLabel('Quantità').fill('4x125 g');
    await expect(third).toContainText(/4,00\s*€ al kg/);
    await expect(verdict).toContainText('Non si confrontano');
    await third.getByRole('button', { name: 'Togli il prodotto 3' }).click();
    await expect(page.getByRole('group', { name: 'Prodotto 3' })).toHaveCount(0);
    // Per uso: al lavaggio.
    await first.getByLabel('Prezzo (€)').fill('9,99');
    await first.getByLabel('Quantità').fill('44 lavaggi');
    await second.getByLabel('Prezzo (€)').fill('6');
    await second.getByLabel('Quantità').fill('24 lavaggi');
    await expect(verdict).toContainText('Conviene il 1°');
    await expect(verdict).toContainText('al lavaggio');
  });

  test('Quale conviene?: a pari prezzo e tutti uguali', async ({ page }) => {
    await openTool(page, 'confronta-prezzi');
    const verdict = page
      .getByRole('status')
      .filter({ hasText: /Conviene|Convengono|Costano|confrontano|Scrivi prezzo/ });
    const first = page.getByRole('group', { name: 'Prodotto 1' });
    const second = page.getByRole('group', { name: 'Prodotto 2' });
    await first.getByLabel('Prezzo (€)').fill('1,29');
    await first.getByLabel('Quantità').fill('1 l');
    await second.getByLabel('Prezzo (€)').fill('1,29');
    await second.getByLabel('Quantità').fill('1000 ml');
    await expect(verdict).toHaveText(/^Costano uguale: 1,29\s*€ al litro\.$/);
    await expect(page.getByText('Il più conveniente')).toHaveCount(0);
    await page.getByRole('button', { name: 'Aggiungi un prodotto' }).click();
    const third = page.getByRole('group', { name: 'Prodotto 3' });
    await third.getByLabel('Prezzo (€)').fill('2');
    await third.getByLabel('Quantità').fill('1');
    await expect(verdict).toHaveText(/^Convengono il 1° e il 2°: 1,29\s*€ al litro\.$/);
    await expect(page.getByText('Il più conveniente')).toHaveCount(2);
  });

  test('il vecchio indirizzo di Quale conviene porta all’utilità', async ({ page }) => {
    for (const path of ['/quale-conviene', '/quale-conviene/detersivo-lavatrice']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/utilita\/confronta-prezzi$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Quale conviene?' })).toBeVisible();
    }
  });

  test('Calcolatrice: conti con la virgola, percentuali da cassa, conti fatti', async ({
    page,
  }) => {
    await openTool(page, 'calcolatrice');
    const input = page.getByLabel('Conto', { exact: true });
    await input.fill('2x1,29 + 3,50');
    await expect(page.getByRole('status')).toContainText('6,08');
    await input.press('Enter');
    await expect(input).toHaveValue('6,08');
    const done = page.getByRole('list', { name: 'Conti fatti' });
    await expect(done.getByRole('listitem')).toHaveCount(1);
    await expect(done).toContainText('6,08');
    await expect(done).toContainText('2x1,29 + 3,50');
    await input.fill('50 - 20%');
    await expect(page.getByRole('status')).toContainText('40');
    await done.getByRole('button', { name: /^Rimetti i numeri: 6,08/ }).click();
    await expect(input).toHaveValue('6,08');
    await expect(input).toBeFocused();
  });

  test('Calcolatrice: un risultato rimesso nel campo non perde precisione; mai «-0»', async ({
    page,
  }) => {
    await openTool(page, 'calcolatrice');
    const input = page.getByLabel('Conto', { exact: true });
    const result = page.getByRole('status');
    await input.fill('10/3');
    await input.press('Enter');
    await input.press('End');
    await input.pressSequentially('*3');
    await expect(result).toHaveText(/Risultato:\s*10$/);
    await input.fill('-1/30000');
    await expect(result).toHaveText(/Risultato:\s*0$/);
  });

  test('Che sconto è?', async ({ page }) => {
    await openTool(page, 'che-sconto');
    await page.getByLabel('Prezzo prima (€)').fill('2,49');
    await page.getByLabel('Prezzo ora (€)').fill('1,79');
    const results = page.getByRole('status');
    await expect(results.filter({ hasText: 'Sconto' })).toContainText('28,1%');
    await expect(results.filter({ hasText: 'Risparmi' })).toContainText(/0,70\s*€/);
    await page.getByLabel('Prezzo ora (€)').fill('2,50');
    await expect(results.filter({ hasText: 'Aumento' })).toContainText('0,4%');
  });

  test('Buono spesa: quanto manca e sconto reale', async ({ page }) => {
    await openTool(page, 'buono-spesa');
    await page.getByLabel('Spesa minima (€)').fill('30');
    await page.getByLabel('Valore del buono (€)').fill('5');
    await page.getByLabel('La tua spesa (€)').fill('25,50');
    const results = page.getByRole('status');
    await expect(results.filter({ hasText: 'Ti mancano' })).toContainText(/4,50\s*€/);
    await expect(results.filter({ hasText: 'Sconto reale' })).toContainText('16,7%');
  });

  test('slug sconosciuto → 404', async ({ page }) => {
    const res = await page.goto('/utilita/non-esiste');
    expect(res?.status()).toBe(404);
  });
});
