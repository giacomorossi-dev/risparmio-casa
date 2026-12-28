// La foto dei prodotti della Dispensa, con l'API finta nel browser (dispensa-mock.ts).
import { expect, type Locator, type Page, test } from '@playwright/test';

import { mockDispensaApi } from './dispensa-mock.ts';

const card = (page: Page, name: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${name}"]`);

/** L'id della prima voce del mock. */
const FIRST_ID = '00000000-0000-4000-8000-000000000001';
const SAVED_PHOTO = `/api/dispensa/products/${FIRST_ID}/image?v=1`;

/** Un PNG vero, fatto nel browser: quadretti di colori a caso, come una foto. */
const png = async (page: Page, width: number, height: number) => {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('niente canvas');
      for (let x = 0; x < w; x += 16) {
        for (let y = 0; y < h; y += 16) {
          context.fillStyle = `hsl(${(x * 7 + y * 13) % 360} 70% ${30 + ((x + y) % 50)}%)`;
          context.fillRect(x, y, 16, 16);
        }
      }
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    [width, height] as const,
  );
  return Buffer.from(base64, 'base64');
};

const photoFile = async (page: Page) => ({
  name: 'foto.png',
  mimeType: 'image/png',
  buffer: await png(page, 1600, 1200),
});

/** La prima lettura di una foto arriva dopo 1,5 s: come una foto grande su un telefono lento. */
const slowFirstRead = (page: Page) =>
  page.addInitScript(() => {
    const original = window.createImageBitmap.bind(window);
    let calls = 0;
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) => {
      calls += 1;
      const result = original(...args);
      return calls === 1
        ? new Promise((resolve) => setTimeout(() => resolve(result), 1500))
        : result;
    }) as typeof createImageBitmap;
  });

const openNew = async (page: Page) => {
  await page.getByRole('button', { name: 'Nuovo prodotto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
  await dialog.getByLabel('Nome').fill('Caffè');
  await dialog.getByLabel('Unità di misura').fill('Pezzo');
  return dialog;
};

const openEdit = async (page: Page, name: string) => {
  await card(page, name)
    .getByRole('button', { name: `Azioni per ${name}` })
    .click();
  await page.getByRole('menuitem', { name: 'Modifica' }).click();
  return page.getByRole('dialog', { name: 'Modifica prodotto' });
};

const preview = (dialog: Locator) => dialog.getByRole('img', { name: 'Anteprima della foto' });
const fileInput = (dialog: Locator) => dialog.locator('input[type=file]');

test.describe('Dispensa: la foto del prodotto', () => {
  test('nuovo prodotto con una foto scelta: arriva rimpicciolita e si vede sulla scheda', async ({
    page,
  }) => {
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    const group = dialog.getByRole('group', { name: 'Foto' });
    await expect(group.getByText('Trascina qui una foto')).toBeVisible();
    const file = await photoFile(page);
    const chooser = page.waitForEvent('filechooser');
    await group.getByRole('button', { name: 'Scegli una foto' }).click();
    await (await chooser).setFiles(file);
    await expect(preview(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();

    await expect.poll(() => mock.photos.length).toBe(1);
    expect(mock.photos[0]).toMatchObject({ method: 'PUT', type: 'image/webp' });
    expect(mock.photos[0]?.size).toBeLessThan(file.buffer.length);
    expect(mock.photos[0]?.size).toBeLessThan(1_048_576);
    await expect(card(page, 'Caffè').getByTestId('product-photo').locator('img')).toHaveAttribute(
      'src',
      /\/image\?v=\d+$/,
    );
  });

  test('nuovo prodotto con una foto trascinata', async ({ page }) => {
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    const base64 = (await png(page, 400, 300)).toString('base64');
    const dataTransfer = await page.evaluateHandle((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'trascinata.png', { type: 'image/png' }));
      return transfer;
    }, base64);
    const group = dialog.getByRole('group', { name: 'Foto' });
    await group.dispatchEvent('dragenter', { dataTransfer });
    await group.dispatchEvent('drop', { dataTransfer });
    await expect(preview(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('in modifica: aggiungere la foto a un prodotto che non l’aveva', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte' }]);
    await page.goto('/dispensa');
    const dialog = await openEdit(page, 'Latte');
    await fileInput(dialog).setInputFiles(await photoFile(page));
    await expect(preview(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ id: FIRST_ID, method: 'PUT' })]);
    expect(mock.patches.map((p) => p.id)).toEqual([FIRST_ID]);
    await expect(card(page, 'Latte').getByTestId('product-photo').locator('img')).toBeVisible();
  });

  test('in modifica: la foto salvata è nell’anteprima e si cambia', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const dialog = await openEdit(page, 'Latte');
    await expect(preview(dialog)).toHaveAttribute('src', /\/image\?v=1$/);
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Cambia foto' }).click();
    await (await chooser).setFiles(await photoFile(page));
    await expect(preview(dialog)).toHaveAttribute('src', /^blob:/);
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('in modifica: togliere la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const dialog = await openEdit(page, 'Latte');
    await dialog.getByRole('button', { name: 'Togli foto' }).click();
    await expect(dialog.getByText('Trascina qui una foto')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos).toEqual([{ id: FIRST_ID, method: 'DELETE' }]);
    await expect(dialog).toBeHidden();
    await expect(card(page, 'Latte').getByTestId('product-photo').locator('img')).toHaveCount(0);
  });

  test('in modifica senza toccare la foto: nessuna richiesta per la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const dialog = await openEdit(page, 'Latte');
    await dialog.getByLabel('Nome').fill('Latte intero');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(card(page, 'Latte intero')).toBeVisible();
    expect(mock.patches).toHaveLength(1);
    expect(mock.photos).toEqual([]);
  });

  test('Annulla e riapri: la foto scelta non c’è più', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte' }]);
    await page.goto('/dispensa');
    let dialog = await openEdit(page, 'Latte');
    await fileInput(dialog).setInputFiles(await photoFile(page));
    await expect(preview(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    dialog = await openEdit(page, 'Latte');
    await expect(dialog.getByText('Trascina qui una foto')).toBeVisible();
    await expect(preview(dialog)).toHaveCount(0);
    expect(mock.photos).toEqual([]);
    expect(mock.patches).toEqual([]);
  });

  test('un file che non è un’immagine o non si legge dice perché', async ({ page }) => {
    await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    await fileInput(dialog).setInputFiles({
      name: 'nota.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('ciao'),
    });
    await expect(dialog.getByRole('alert')).toHaveText("Questo file non è un'immagine.");
    await fileInput(dialog).setInputFiles({
      name: 'rotta.png',
      mimeType: 'image/png',
      buffer: Buffer.from('non sono un png'),
    });
    await expect(dialog.getByRole('alert')).toHaveText('Non riesco a leggere questa immagine.');
    await expect(preview(dialog)).toHaveCount(0);
  });

  test('Salva aspetta la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    await fileInput(dialog).setInputFiles(await photoFile(page));
    // Subito, senza aspettare l'anteprima: la foto non si perde.
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ method: 'PUT', type: 'image/webp' })]);
  });

  test('se la foto non va, il prodotto resta salvato e un avviso lo dice', async ({ page }) => {
    const mock = await mockDispensaApi(page, [], [], { failPhotos: true });
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    await fileInput(dialog).setInputFiles(await photoFile(page));
    await expect(preview(dialog)).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByText('Prodotto salvato, ma la foto non è stata caricata.'),
    ).toBeVisible();
    expect(mock.created).toHaveLength(1);
    await expect(card(page, 'Caffè')).toBeVisible();
  });

  test('senza foto, o se la foto non si carica, la scheda mostra il segnaposto', async ({
    page,
  }) => {
    await mockDispensaApi(
      page,
      [{ name: 'Sale' }, { name: 'Zucchero', imageUrl: SAVED_PHOTO }],
      [],
      {
        brokenPhotoFiles: true,
      },
    );
    await page.goto('/dispensa');
    await expect(card(page, 'Sale').getByTestId('product-photo')).toBeVisible();
    await expect(card(page, 'Sale').getByTestId('product-photo').locator('img')).toHaveCount(0);
    await expect(card(page, 'Zucchero').getByTestId('product-photo')).toBeVisible();
    await expect(card(page, 'Zucchero').getByTestId('product-photo').locator('img')).toHaveCount(0);
  });
  test('scegliere e poi togliere la foto: Salva non la manda', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const created = await openNew(page);
    await fileInput(created).setInputFiles(await photoFile(page));
    await expect(preview(created)).toBeVisible();
    await created.getByRole('button', { name: 'Togli foto' }).click();
    await created.getByRole('button', { name: 'Salva' }).click();
    await expect(card(page, 'Caffè')).toBeVisible();
    expect(mock.photos).toEqual([]);

    const edited = await openEdit(page, 'Latte');
    await fileInput(edited).setInputFiles(await photoFile(page));
    await expect(preview(edited)).toHaveAttribute('src', /^blob:/);
    await edited.getByRole('button', { name: 'Togli foto' }).click();
    await edited.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos).toEqual([{ id: FIRST_ID, method: 'DELETE' }]);
  });

  test('una lettura lenta non sostituisce la scelta fatta dopo', async ({ page }) => {
    await slowFirstRead(page);
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    const input = fileInput(dialog);
    await input.setInputFiles({
      name: 'a.png',
      mimeType: 'image/png',
      buffer: await png(page, 300, 200),
    });
    await input.setInputFiles({
      name: 'b.png',
      mimeType: 'image/png',
      buffer: await png(page, 200, 300),
    });
    await page.waitForTimeout(2000);
    // L'anteprima è la seconda foto (più alta che larga), e Salva manda quella.
    const size = await preview(dialog).evaluate((img: HTMLImageElement) => [
      img.naturalWidth,
      img.naturalHeight,
    ]);
    expect(size).toEqual([200, 300]);
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('una lettura lenta e poi «Togli foto»: la foto non torna', async ({ page }) => {
    await slowFirstRead(page);
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const dialog = await openEdit(page, 'Latte');
    await fileInput(dialog).setInputFiles(await photoFile(page));
    await dialog.getByRole('button', { name: 'Togli foto' }).click();
    await page.waitForTimeout(2000);
    await expect(dialog.getByText('Trascina qui una foto')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos).toEqual([{ id: FIRST_ID, method: 'DELETE' }]);
  });

  test('dove il browser non sa scrivere WebP (Safari), la foto va in JPEG', async ({ page }) => {
    // Come Safari: chiesto WebP, il canvas restituisce PNG, che per una foto pesa troppo.
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        original.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality);
      };
    });
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    await fileInput(dialog).setInputFiles(await photoFile(page));
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ method: 'PUT', type: 'image/jpeg' })]);
  });

  test('il fuoco segue la foto: su «Cambia foto» dopo averla scelta, su «Scegli una foto» dopo averla tolta', async ({
    page,
  }) => {
    await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Scegli una foto' }).click();
    await (await chooser).setFiles(await photoFile(page));
    await expect(dialog.getByRole('button', { name: 'Cambia foto' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Togli foto' }).click();
    await expect(dialog.getByRole('button', { name: 'Scegli una foto' })).toBeFocused();
  });

  test('una foto che non si riesce a disegnare non blocca la finestra', async ({ page }) => {
    // Come una foto enorme su un telefono senza memoria: il canvas non si crea.
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => {
        throw new Error('memoria finita');
      };
    });
    const mock = await mockDispensaApi(page);
    await page.goto('/dispensa');
    const dialog = await openNew(page);
    await fileInput(dialog).setInputFiles({
      name: 'enorme.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(dialog.getByRole('alert')).toHaveText('Non riesco a leggere questa immagine.');
    await dialog.getByRole('button', { name: 'Salva' }).click();
    await expect(dialog).toBeHidden();
    expect(mock.created).toHaveLength(1);
    expect(mock.photos).toEqual([]);
  });
});
