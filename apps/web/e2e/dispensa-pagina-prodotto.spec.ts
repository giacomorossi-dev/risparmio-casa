// La pagina del prodotto della Dispensa, con l'API finta nel browser (dispensa-mock.ts).
import { expect, type Page, test } from '@playwright/test';

import { mockDispensaApi } from './dispensa-mock.ts';

const SVELTO = '00000000-0000-4000-8000-000000000001';
const LATTE = '00000000-0000-4000-8000-000000000002';

const PRODUCTS = [
  { name: 'Detergente piatti', brand: 'Svelto', packageQty: 3, unit: 'Litro', packagePrice: 2.97 },
  {
    name: 'Latte',
    packageQty: 0.94,
    unit: 'Litro',
    imageUrl: `/api/dispensa/products/${LATTE}/image?v=1`,
  },
];

const open = (page: Page) => mockDispensaApi(page, PRODUCTS);

const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);

const productUrl = (id: string) => new RegExp(`/dispensa/marca/${id}$`);

test.describe('Dispensa: la pagina del prodotto', () => {
  test('il nome nella riga apre la pagina del prodotto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Svelto Detergente piatti' }),
    ).toBeVisible();
    for (const name of ['La marca', 'Confezione e prezzo', 'Qualità e note']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page).toHaveTitle('Modifica marca · Dispensa · Risparmio Casa');
    await expect(page.getByRole('link', { name: 'Torna alla Dispensa' })).toBeVisible();
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await expect(form.getByLabel('Prezzo (€)')).toHaveValue('2,97');
  });

  test('Modifica nel menu apre la stessa pagina', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('button', { name: 'Azioni per Svelto Detergente piatti · 3 Litro' })
      .click();
    await page.getByRole('menuitem', { name: 'Modifica' }).click();
    await expect(page).toHaveURL(productUrl(SVELTO));
  });

  test('aperta direttamente, Salva e Annulla portano alla Dispensa', async ({ page }) => {
    const mock = await open(page);
    await page.goto(`/dispensa/marca/${LATTE}`);
    const form = page.getByRole('region', { name: 'Latte' });
    await expect(form.getByLabel('Quantità per confezione')).toHaveValue('0,94');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toHaveLength(1);
    await page.goto(`/dispensa/marca/${LATTE}`);
    await form.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toHaveLength(1);
  });

  test('dopo Salva la pagina del prodotto non resta dietro nella cronologia', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await form.getByLabel('Marca').fill('Svelto Gel');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/dispensa\/marca\//);
  });

  test('un prodotto che non c’è', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa/marca/00000000-0000-4000-8000-00000000dead');
    await expect(page.getByText('Questa marca non c’è più.')).toBeVisible();
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
  });

  test('Aggiungi una marca apre la pagina vuota, col prodotto già scelto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Azioni per il prodotto Latte' }).click();
    await page.getByRole('menuitem', { name: 'Aggiungi una marca' }).click();
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova\?prodotto=/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuova marca' })).toBeVisible();
    await expect(page).toHaveTitle('Nuova marca · Dispensa · Risparmio Casa');
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await expect(form.getByText(/^Una marca e una confezione di un prodotto/)).toBeVisible();
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText('Latte');
    await expect(form.getByLabel('Marca')).toHaveValue('');
    await expect(form.getByRole('button', { name: 'Salva' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('una marca senza prodotto non si salva', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa/marca/nuova');
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText(
      'Scegli il prodotto',
    );
    const save = form.getByRole('button', { name: 'Salva' });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await form.getByLabel('Marca').fill('Granarolo');
    await save.click({ force: true });
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova$/);
    expect(mock.created).toEqual([]);
  });
});

test.describe('Dispensa: tornando dalla pagina del prodotto', () => {
  /** Abbastanza prodotti da far scorrere la tabella: l'ultimo sta in fondo. */
  const MANY = Array.from({ length: 30 }, (_, i) => ({
    name: `Prodotto ${String(i + 1).padStart(2, '0')}`,
  }));
  const LAST = '00000000-0000-4000-8000-000000000030';
  const link = (page: Page, id: string) => page.locator(`[data-product-link="${id}"]`);

  test('dopo Salva il fuoco torna sul prodotto, in vista, con l’avviso', async ({ page }) => {
    await mockDispensaApi(page, MANY);
    await page.goto('/dispensa');
    await link(page, LAST).click();
    const form = page.getByRole('region', { name: 'Prodotto 30' });
    await form.getByLabel('Marca').fill('Nuova');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(page.getByText('Salvata «Nuova Prodotto 30».')).toBeVisible();
    await expect(link(page, LAST)).toBeFocused();
    await expect(link(page, LAST)).toBeInViewport();
  });

  test('una marca nuova: Aggiunta e fuoco sulla sua riga', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Azioni per il prodotto Latte' }).click();
    await page.getByRole('menuitem', { name: 'Aggiungi una marca' }).click();
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await form.getByLabel('Marca').fill('Granarolo');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Aggiunta «Granarolo Latte».')).toBeVisible();
    await expect(row(page, 'Granarolo Latte').locator('[data-product-link]')).toBeFocused();
  });

  test('Annulla torna col fuoco sulla marca, o su Nuovo prodotto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await link(page, SVELTO).click();
    await page
      .getByRole('region', { name: 'Svelto Detergente piatti' })
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect(link(page, SVELTO)).toBeFocused();
    await expect(page.getByText(/^Salvat/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Nuovo prodotto' }).click();
    await page
      .getByRole('region', { name: 'Nuovo prodotto' })
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect(page.getByRole('link', { name: 'Nuovo prodotto' })).toBeFocused();
  });

  test('aperta direttamente, dopo Salva il fuoco va sul prodotto', async ({ page }) => {
    await mockDispensaApi(page, MANY);
    await page.goto(`/dispensa/marca/${LAST}`);
    await page
      .getByRole('region', { name: 'Prodotto 30' })
      .getByRole('button', { name: 'Salva' })
      .click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(link(page, LAST)).toBeFocused();
    await expect(link(page, LAST)).toBeInViewport();
  });
});

test.describe('Dispensa: uscire dalla pagina del prodotto senza salvare', () => {
  const leaveDialog = (page: Page) =>
    page.getByRole('alertdialog', { name: 'Uscire senza salvare?' });
  const openSvelto = async (page: Page) => {
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    return page.getByRole('region', { name: 'Svelto Detergente piatti' });
  };

  test('con modifiche, Torna alla Dispensa chiede', async ({ page }) => {
    const mock = await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Marca').fill('Svelto Gel');
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await expect(leaveDialog(page)).toContainText('Le modifiche a questa marca si perdono.');
    await leaveDialog(page).getByRole('button', { name: 'Resta' }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(form.getByLabel('Marca')).toHaveValue('Svelto Gel');
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await leaveDialog(page).getByRole('button', { name: 'Esci senza salvare' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toEqual([]);
  });

  test('indietro del browser con modifiche chiede, e Resta lascia tutto com’era', async ({
    page,
  }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Extra').fill('in offerta');
    await page.goBack();
    await expect(leaveDialog(page)).toBeVisible();
    await leaveDialog(page).getByRole('button', { name: 'Resta' }).click();
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(form.getByLabel('Extra')).toHaveValue('in offerta');
  });

  test('senza modifiche si esce senza chiedere', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await row(page, 'Latte').getByRole('link', { name: 'Latte' }).click();
    const form = page.getByRole('region', { name: 'Latte' });
    await expect(form.getByLabel('Quantità per confezione')).toHaveValue('0,94');
    await expect(form.getByRole('img', { name: 'Anteprima della foto' })).toBeVisible();
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
  });

  test('Salva e Annulla non chiedono', async ({ page }) => {
    await open(page);
    let form = await openSvelto(page);
    await form.getByLabel('Marca').fill('Svelto Gel');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
    await row(page, 'Svelto Gel Detergente piatti')
      .getByRole('link', { name: 'Svelto Gel Detergente piatti' })
      .click();
    form = page.getByRole('region', { name: 'Svelto Gel Detergente piatti' });
    await form.getByLabel('Marca').fill('Svelto');
    await form.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
  });

  test('anche cambiare solo la foto conta come modifica', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await row(page, 'Latte').getByRole('link', { name: 'Latte' }).click();
    const form = page.getByRole('region', { name: 'Latte' });
    await form.getByRole('button', { name: 'Togli foto' }).click();
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await expect(leaveDialog(page)).toBeVisible();
  });

  test('chiudendo la scheda con modifiche avvisa il browser', async ({ page }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Marca').fill('Svelto Gel');
    const asked = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const dialog = await asked;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
  });
});

test.describe('Dispensa: lasciare la pagina mentre si salva', () => {
  /** Il salvataggio di un prodotto risponde dopo 800 ms. */
  const slowPatch = (page: Page) =>
    page.route('**/api/dispensa/products/*', async (route) => {
      if (route.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 800));
      await route.fallback();
    });

  test('tornare indietro mentre si salva non fa uscire dall’app', async ({ page }) => {
    const mock = await open(page);
    await slowPatch(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    await page
      .getByRole('region', { name: 'Svelto Detergente piatti' })
      .getByRole('button', { name: 'Salva' })
      .click();
    await page.goBack();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect.poll(() => mock.patches.length).toBe(1);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/dispensa$/);
  });

  test('un link dell’intestazione mentre si salva: si resta dove si è andati', async ({ page }) => {
    const mock = await open(page);
    await slowPatch(page);
    await page.goto('/dispensa');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    await page
      .getByRole('region', { name: 'Svelto Detergente piatti' })
      .getByRole('button', { name: 'Salva' })
      .click();
    await page.locator('header a[href="/impostazioni"]').click();
    await expect(page).toHaveURL(/\/impostazioni$/);
    await expect.poll(() => mock.patches.length).toBe(1);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/impostazioni$/);
  });
});

test('due prodotti con lo stesso titolo hanno link diversi anche a parole', async ({ page }) => {
  await mockDispensaApi(page, [
    { name: 'Latte', brand: 'Granarolo', packageQty: 1, unit: 'Litro' },
    { name: 'Latte', brand: 'Granarolo', packageQty: 0.5, unit: 'Litro' },
  ]);
  await page.goto('/dispensa');
  for (const name of ['Granarolo Latte · 1 Litro', 'Granarolo Latte · 0,5 Litro']) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(1);
  }
});
