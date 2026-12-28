import { expect, type Page, test } from '@playwright/test';

// Lo storico delle utilità: si riempie da solo appena c'è un risultato, aggiorna la stessa voce
// finché si cambia lo stesso conto, resta ricaricando, e una voce si riapre o si toglie.

const EMPTY = 'Ancora nessuno: i calcoli che fai restano qui.';
const history = (page: Page, name = 'Calcoli fatti') =>
  page.getByRole('main').getByRole('list', { name });

/** Una voce già nello storico di un'utilità, scritta prima di aprire la pagina. */
async function seed(page: Page, slug: string, values: Record<string, unknown>, result: string) {
  await page.addInitScript(
    ([s, v, r]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const entry = { id: 'seme', at: Date.now() - 60_000, values: v, result: r, detail: '' };
      localStorage.setItem('utilita:storico', JSON.stringify({ [s as string]: [entry] }));
    },
    [slug, values, result] as const,
  );
}

async function openTool(page: Page, slug: string) {
  await page.goto('/utilita');
  await page.locator(`a[href="/utilita/${slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/utilita/${slug}$`));
}

test.describe('storico delle utilità', () => {
  test('una voce da sola, aggiornata finché si cambia lo stesso conto, che resta', async ({
    page,
  }) => {
    await openTool(page, 'che-sconto');
    await expect(page.getByRole('main').getByText(EMPTY)).toBeVisible();
    await page.getByLabel('Prezzo prima (€)').fill('2,49');
    await page.getByLabel('Prezzo ora (€)').fill('1,79');
    const items = history(page).getByRole('listitem');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('28,1%');
    await expect(items.first()).toContainText('Prezzo prima 2,49 · Prezzo ora 1,79');
    await page.getByLabel('Prezzo ora (€)').fill('1,69');
    await expect(items.first()).toContainText('32,1%');
    await expect(items).toHaveCount(1);
    await page.reload();
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await expect(history(page)).toContainText('32,1%');
  });

  test('riaprire una voce e toglierla', async ({ page }) => {
    await openTool(page, 'che-sconto');
    await page.getByLabel('Prezzo prima (€)').fill('2,49');
    await page.getByLabel('Prezzo ora (€)').fill('1,69');
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Ricomincia' }).click();
    await expect(page.getByLabel('Prezzo ora (€)')).toHaveValue('');
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    const reopen = history(page).getByRole('button', { name: /^Rimetti i numeri: Sconto/ });
    await reopen.click();
    await expect(page.getByLabel('Prezzo prima (€)')).toHaveValue('2,49');
    await expect(page.getByLabel('Prezzo ora (€)')).toHaveValue('1,69');
    await expect(reopen).toBeFocused();
    // Riaperta e non cambiata: nessuna voce in più.
    await page.waitForTimeout(1500);
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await history(page)
      .getByRole('button', { name: /^Togli dallo storico/ })
      .click();
    await expect(page.getByRole('main').getByText(EMPTY)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Calcoli fatti' })).toBeFocused();
  });

  test('dopo 10 secondi fermi parte una voce nuova', async ({ page }) => {
    await page.clock.install();
    await openTool(page, 'che-sconto');
    await page.getByLabel('Prezzo prima (€)').fill('2,49');
    await page.getByLabel('Prezzo ora (€)').fill('1,79');
    await page.clock.runFor(1500);
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await page.clock.runFor(10_000);
    await page.getByLabel('Prezzo ora (€)').fill('1,59');
    await page.clock.runFor(1500);
    await expect(history(page).getByRole('listitem')).toHaveCount(2);
    await expect(history(page).getByRole('listitem').first()).toContainText('36,1%');
  });

  test('si salva anche uscendo subito', async ({ page }) => {
    await openTool(page, 'sconto');
    await page.getByLabel('Prezzo (€)').fill('10');
    await page.getByLabel('Sconto (%)').fill('20');
    await page.getByRole('button', { name: 'Ricomincia' }).click();
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await expect(history(page)).toContainText(/8,00\s*€/);
  });

  test('pagina e finestra scrivono voci diverse', async ({ page }) => {
    await openTool(page, 'sconto');
    await page.getByRole('main').getByLabel('Prezzo (€)').fill('10');
    await page.getByRole('main').getByLabel('Sconto (%)').fill('20');
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Utilità', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Utilità' });
    await panel.getByRole('searchbox').fill('sconto');
    await panel.getByRole('button', { name: 'Sconto', exact: true }).click();
    await panel.getByLabel('Prezzo (€)').fill('50');
    await panel.getByLabel('Sconto (%)').fill('10');
    await expect(history(page).getByRole('listitem')).toHaveCount(2);
    await expect(
      panel.getByRole('list', { name: 'Calcoli fatti' }).getByRole('listitem'),
    ).toHaveCount(2);
  });

  test('«Quale conviene?» nello storico', async ({ page }) => {
    await openTool(page, 'confronta-prezzi');
    const g = (n: number) => page.getByRole('group', { name: `Prodotto ${n}` });
    await g(1).getByLabel('Prezzo (€)').fill('1,29');
    await g(1).getByLabel('Quantità').fill('1 l');
    await g(2).getByLabel('Prezzo (€)').fill('0,75');
    await g(2).getByLabel('Quantità').fill('500 ml');
    const item = history(page, 'Confronti fatti').getByRole('listitem');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(/Conviene il 1°: 1,29\s*€ al litro/);
    await expect(item).toContainText(/1 l a 1,29\s*€ · 500 ml a 0,75\s*€/);
  });

  test('una voce di una versione vecchia riparte dai numeri di partenza', async ({ page }) => {
    // Un'unità che non c'è più (rinominata o tolta): riaprirla non deve rompere l'utilità.
    await page.addInitScript(() => {
      const old = {
        id: 'vecchia',
        at: Date.now() - 60_000,
        values: { cat: 'sparita', from: 'x', to: 'y', val: '3' },
        result: '3 x = 3 y',
        detail: '',
      };
      localStorage.setItem('utilita:storico', JSON.stringify({ 'convertitore-unita': [old] }));
    });
    await openTool(page, 'convertitore-unita');
    await history(page)
      .getByRole('button', { name: /^Rimetti i numeri: 3 x = 3 y/ })
      .click();
    await expect(page.getByLabel('Valore')).toHaveValue('1');
    await expect(page.getByRole('heading', { level: 1, name: 'Convertitore unità' })).toBeVisible();
  });

  test('una voce riaperta non torna dopo aver cambiato utilità (pagina)', async ({ page }) => {
    await seed(page, 'sconto', { price: '10', pct: '20' }, 'Prezzo finale: 8,00 €');
    await openTool(page, 'sconto');
    await history(page)
      .getByRole('button', { name: /^Rimetti i numeri: Prezzo finale/ })
      .click();
    await expect(page.getByRole('main').getByLabel('Prezzo (€)')).toHaveValue('10');
    await page.getByRole('button', { name: 'Utilità', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Utilità' });
    await panel.getByRole('searchbox').fill('iva');
    await panel.getByRole('button', { name: 'IVA', exact: true }).click();
    await panel.getByRole('link', { name: 'Apri come pagina' }).click();
    await expect(page).toHaveURL(/\/utilita\/iva$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/utilita\/sconto$/);
    await expect(page.getByRole('main').getByLabel('Prezzo (€)')).toHaveValue('');
  });

  test('una voce riaperta non torna riaprendo l’utilità chiusa (finestra)', async ({ page }) => {
    await seed(page, 'sconto', { price: '10', pct: '20' }, 'Prezzo finale: 8,00 €');
    await page.goto('/depuratore');
    await page.getByRole('button', { name: 'Utilità', exact: true }).click();
    const panel = page.getByRole('region', { name: 'Utilità' });
    const open = async (search: string, name: string) => {
      await panel.getByRole('searchbox').fill(search);
      await panel.getByRole('button', { name, exact: true }).click();
      await expect(panel.getByRole('heading', { name })).toBeVisible();
    };
    await open('sconto', 'Sconto');
    await panel.getByRole('button', { name: /^Rimetti i numeri: Prezzo finale/ }).click();
    await expect(panel.getByLabel('Prezzo (€)')).toHaveValue('10');
    // Altre 6 utilità: la finestra ne tiene aperte 6, Sconto si chiude.
    for (const [search, name] of [
      ['iva', 'IVA'],
      ['forno', 'Forno'],
      ['lievito', 'Lievito'],
      ['gas', 'Gas m³ → kWh'],
      ['vernice', 'Vernice per m²'],
      ['buono', 'Buono spesa'],
    ] as const) {
      await panel.getByRole('button', { name: 'Tutte le utilità' }).click();
      await open(search, name);
    }
    await panel.getByRole('button', { name: 'Tutte le utilità' }).click();
    await open('sconto', 'Sconto');
    await expect(panel.getByLabel('Prezzo (€)')).toHaveValue('');
  });

  test('in una voce riaperta, svuotare i campi comincia una voce nuova', async ({ page }) => {
    await seed(page, 'che-sconto', { before: '2,49', now: '1,79' }, 'Sconto: 28,1%');
    await openTool(page, 'che-sconto');
    await history(page)
      .getByRole('button', { name: /^Rimetti i numeri: Sconto: 28,1%/ })
      .click();
    const items = history(page).getByRole('listitem');
    await page.getByLabel('Prezzo ora (€)').fill('1,69');
    await expect(items).toHaveCount(2);
    await page.getByLabel('Prezzo prima (€)').fill('');
    await page.getByLabel('Prezzo ora (€)').fill('');
    await page.waitForTimeout(1200);
    await page.getByLabel('Prezzo prima (€)').fill('3,99');
    await page.getByLabel('Prezzo ora (€)').fill('2,99');
    await expect(items).toHaveCount(3);
    await expect(items.first()).toContainText('25,1%');
    await expect(items.nth(1)).toContainText('32,1%');
  });

  test('ricaricando subito il conto resta', async ({ page }) => {
    await openTool(page, 'che-sconto');
    await page.getByLabel('Prezzo prima (€)').fill('2,49');
    await page.getByLabel('Prezzo ora (€)').fill('1,79');
    await page.waitForTimeout(200);
    await page.reload();
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
    await expect(history(page)).toContainText('28,1%');
  });

  test('lo storico è un titolo di secondo livello nella pagina, le voci dicono cosa fanno', async ({
    page,
  }) => {
    await seed(page, 'che-sconto', { before: '2,49', now: '1,79' }, 'Sconto: 28,1%');
    await openTool(page, 'che-sconto');
    await expect(page.getByRole('heading', { level: 2, name: 'Calcoli fatti' })).toBeVisible();
    await expect(
      history(page).getByRole('button', { name: /^Rimetti i numeri: Sconto: 28,1%/ }),
    ).toBeVisible();
  });

  test('uno storico rovinato non rompe l’utilità', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('utilita:storico', '{rotto'));
    await openTool(page, 'sconto');
    await expect(page.getByRole('main').getByText(EMPTY)).toBeVisible();
    await page.getByLabel('Prezzo (€)').fill('10');
    await page.getByLabel('Sconto (%)').fill('20');
    await expect(history(page).getByRole('listitem')).toHaveCount(1);
  });
});
