// La foto delle marche della Dispensa, con l'API finta nel browser (dispensa-mock.ts).
// La foto sta nella pagina della marca; nella Dispensa si vede sulla riga della marca, che
// c'è solo col prodotto aperto, e su quella del prodotto (la prima marca che ne ha una).
import { expect, type Locator, type Page, test } from '@playwright/test';

import { mockDispensaApi, openGroup } from './dispensa-mock.ts';

/** La riga della marca, col suo prodotto aperto: le marche ci sono solo così. */
const card = async (page: Page, group: string, title = group) => {
  await openGroup(page, group);
  return page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);
};

/** La riga del prodotto, sempre in pagina. */
const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);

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

/** Un prodotto senza marche, «Caffè»: le marche nuove nascono lì. */
const CAFFE = { groups: [{ name: 'Caffè' }] };

/** «Aggiungi una marca», in fondo alle marche aperte di Caffè. */
const openNew = async (page: Page) => {
  await openGroup(page, 'Caffè');
  await page.getByRole('link', { name: 'Aggiungi una marca a Caffè' }).click();
  return page.getByRole('region', { name: 'Nuova marca' });
};

/** «Modifica» nel ⋯ della marca (qui senza marca né confezione: il titolo è il prodotto). */
const openEdit = async (page: Page, name: string) => {
  await (await card(page, name)).getByRole('button', { name: `Azioni per ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Modifica' }).click();
  return page.getByRole('region', { name });
};

const preview = (form: Locator) => form.getByRole('img', { name: 'Anteprima della foto' });
const fileInput = (form: Locator) => form.locator('input[type=file]');

test.describe('Dispensa: la foto del prodotto', () => {
  test('marca nuova con una foto scelta: arriva rimpicciolita e si vede sulla riga', async ({
    page,
  }) => {
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    const group = form.getByRole('group', { name: 'Foto' });
    await expect(group.getByText('Trascina qui una foto')).toBeVisible();
    const file = await photoFile(page);
    const chooser = page.waitForEvent('filechooser');
    await group.getByRole('button', { name: 'Scegli una foto' }).click();
    await (await chooser).setFiles(file);
    await expect(preview(form)).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();

    await expect.poll(() => mock.photos.length).toBe(1);
    expect(mock.photos[0]).toMatchObject({ method: 'PUT', type: 'image/webp' });
    expect(mock.photos[0]?.size).toBeLessThan(file.buffer.length);
    expect(mock.photos[0]?.size).toBeLessThan(1_048_576);
    const row = await card(page, 'Caffè');
    await expect(row.getByTestId('product-photo').locator('img')).toHaveAttribute(
      'src',
      /\/image\?v=\d+$/,
    );
    // Anche sulla riga del prodotto: è la foto della sua prima marca che ne ha una.
    await expect(
      groupRow(page, 'Caffè').getByTestId('product-photo').locator('img'),
    ).toHaveAttribute('src', /\/image\?v=\d+$/);
  });

  test('marca nuova con una foto trascinata', async ({ page }) => {
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    const base64 = (await png(page, 400, 300)).toString('base64');
    const dataTransfer = await page.evaluateHandle((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'trascinata.png', { type: 'image/png' }));
      return transfer;
    }, base64);
    const group = form.getByRole('group', { name: 'Foto' });
    await group.dispatchEvent('dragenter', { dataTransfer });
    await group.dispatchEvent('drop', { dataTransfer });
    await expect(preview(form)).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('in modifica: aggiungere la foto a una marca che non l’aveva', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte' }]);
    await page.goto('/dispensa');
    const form = await openEdit(page, 'Latte');
    await fileInput(form).setInputFiles(await photoFile(page));
    await expect(preview(form)).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ id: FIRST_ID, method: 'PUT' })]);
    expect(mock.patches.map((p) => p.id)).toEqual([FIRST_ID]);
    const row = await card(page, 'Latte');
    await expect(row.getByTestId('product-photo').locator('img')).toBeVisible();
  });

  test('in modifica: la foto salvata è nell’anteprima e si cambia', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const form = await openEdit(page, 'Latte');
    await expect(preview(form)).toHaveAttribute('src', /\/image\?v=1$/);
    const chooser = page.waitForEvent('filechooser');
    await form.getByRole('button', { name: 'Cambia foto' }).click();
    await (await chooser).setFiles(await photoFile(page));
    await expect(preview(form)).toHaveAttribute('src', /^blob:/);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('in modifica: togliere la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const form = await openEdit(page, 'Latte');
    await form.getByRole('button', { name: 'Togli foto' }).click();
    await expect(form.getByText('Trascina qui una foto')).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos).toEqual([{ id: FIRST_ID, method: 'DELETE' }]);
    await expect(page).toHaveURL(/\/dispensa$/);
    const row = await card(page, 'Latte');
    await expect(row.getByTestId('product-photo').locator('img')).toHaveCount(0);
    await expect(groupRow(page, 'Latte').getByTestId('product-photo').locator('img')).toHaveCount(
      0,
    );
  });

  test('in modifica senza toccare la foto: nessuna richiesta per la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const form = await openEdit(page, 'Latte');
    await form.getByLabel('Marca').fill('Granarolo');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(await card(page, 'Latte', 'Granarolo Latte')).toBeVisible();
    expect(mock.patches).toHaveLength(1);
    expect(mock.photos).toEqual([]);
  });

  test('Annulla e riapri: la foto scelta non c’è più', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte' }]);
    await page.goto('/dispensa');
    let form = await openEdit(page, 'Latte');
    await fileInput(form).setInputFiles(await photoFile(page));
    await expect(preview(form)).toBeVisible();
    await form.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    form = await openEdit(page, 'Latte');
    await expect(form.getByText('Trascina qui una foto')).toBeVisible();
    await expect(preview(form)).toHaveCount(0);
    expect(mock.photos).toEqual([]);
    expect(mock.patches).toEqual([]);
  });

  test('un file che non è un’immagine o non si legge dice perché', async ({ page }) => {
    await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    await fileInput(form).setInputFiles({
      name: 'nota.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('ciao'),
    });
    await expect(form.getByRole('alert')).toHaveText("Questo file non è un'immagine.");
    await fileInput(form).setInputFiles({
      name: 'rotta.png',
      mimeType: 'image/png',
      buffer: Buffer.from('non sono un png'),
    });
    await expect(form.getByRole('alert')).toHaveText('Non riesco a leggere questa immagine.');
    await expect(preview(form)).toHaveCount(0);
  });

  test('Salva aspetta la foto', async ({ page }) => {
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    await fileInput(form).setInputFiles(await photoFile(page));
    // Subito, senza aspettare l'anteprima: la foto non si perde.
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ method: 'PUT', type: 'image/webp' })]);
  });

  test('se la foto non va, la marca resta salvata e un avviso lo dice', async ({ page }) => {
    const mock = await mockDispensaApi(page, [], [], { ...CAFFE, failPhotos: true });
    await page.goto('/dispensa');
    const form = await openNew(page);
    await fileInput(form).setInputFiles(await photoFile(page));
    await expect(preview(form)).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Marca salvata, ma la foto non è stata caricata.')).toBeVisible();
    expect(mock.created).toHaveLength(1);
    await expect(await card(page, 'Caffè')).toBeVisible();
  });

  test('senza foto, o se la foto non si carica, le righe mostrano il segnaposto', async ({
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
    for (const name of ['Sale', 'Zucchero']) {
      const photo = groupRow(page, name).getByTestId('product-photo');
      await expect(photo).toBeVisible();
      await expect(photo.locator('img')).toHaveCount(0);
      const marca = (await card(page, name)).getByTestId('product-photo');
      await expect(marca).toBeVisible();
      await expect(marca.locator('img')).toHaveCount(0);
    }
  });

  test('la riga del prodotto ha la foto della prima marca che ne ha una', async ({ page }) => {
    const dexalPhoto = '/api/dispensa/products/00000000-0000-4000-8000-000000000002/image?v=3';
    const piatti = { name: 'Detergente piatti' };
    await mockDispensaApi(page, [
      // ⭐ prima: Svelto è la prima marca, ma senza foto.
      { ...piatti, brand: 'Svelto', choice: 'quality' },
      { ...piatti, brand: 'Dexal', imageUrl: dexalPhoto },
    ]);
    await page.goto('/dispensa');
    await expect(
      groupRow(page, 'Detergente piatti').getByTestId('product-photo').locator('img'),
    ).toHaveAttribute('src', /000000000002\/image\?v=3$/);
    const svelto = await card(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await expect(svelto.getByTestId('product-photo').locator('img')).toHaveCount(0);
    const dexal = await card(page, 'Detergente piatti', 'Dexal Detergente piatti');
    await expect(dexal.getByTestId('product-photo').locator('img')).toHaveAttribute(
      'src',
      /000000000002\/image\?v=3$/,
    );
  });

  test('scegliere e poi togliere la foto: Salva non la manda', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }], [], CAFFE);
    await page.goto('/dispensa');
    const created = await openNew(page);
    await fileInput(created).setInputFiles(await photoFile(page));
    await expect(preview(created)).toBeVisible();
    await created.getByRole('button', { name: 'Togli foto' }).click();
    await created.getByRole('button', { name: 'Salva' }).click();
    await expect(await card(page, 'Caffè')).toBeVisible();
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
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    const input = fileInput(form);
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
    const size = await preview(form).evaluate((img: HTMLImageElement) => [
      img.naturalWidth,
      img.naturalHeight,
    ]);
    expect(size).toEqual([200, 300]);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect.poll(() => mock.photos.map((p) => p.method)).toEqual(['PUT']);
  });

  test('una lettura lenta e poi «Togli foto»: la foto non torna', async ({ page }) => {
    await slowFirstRead(page);
    const mock = await mockDispensaApi(page, [{ name: 'Latte', imageUrl: SAVED_PHOTO }]);
    await page.goto('/dispensa');
    const form = await openEdit(page, 'Latte');
    await fileInput(form).setInputFiles(await photoFile(page));
    await form.getByRole('button', { name: 'Togli foto' }).click();
    await page.waitForTimeout(2000);
    await expect(form.getByText('Trascina qui una foto')).toBeVisible();
    await form.getByRole('button', { name: 'Salva' }).click();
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
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    await fileInput(form).setInputFiles(await photoFile(page));
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect
      .poll(() => mock.photos)
      .toEqual([expect.objectContaining({ method: 'PUT', type: 'image/jpeg' })]);
  });

  test('il fuoco segue la foto: su «Cambia foto» dopo averla scelta, su «Scegli una foto» dopo averla tolta', async ({
    page,
  }) => {
    await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    const chooser = page.waitForEvent('filechooser');
    await form.getByRole('button', { name: 'Scegli una foto' }).click();
    await (await chooser).setFiles(await photoFile(page));
    await expect(form.getByRole('button', { name: 'Cambia foto' })).toBeFocused();
    await form.getByRole('button', { name: 'Togli foto' }).click();
    await expect(form.getByRole('button', { name: 'Scegli una foto' })).toBeFocused();
  });

  test('una foto che non si riesce a disegnare non blocca la pagina', async ({ page }) => {
    // Come una foto enorme su un telefono senza memoria: il canvas non si crea.
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => {
        throw new Error('memoria finita');
      };
    });
    const mock = await mockDispensaApi(page, [], [], CAFFE);
    await page.goto('/dispensa');
    const form = await openNew(page);
    await fileInput(form).setInputFiles({
      name: 'enorme.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(form.getByRole('alert')).toHaveText('Non riesco a leggere questa immagine.');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.created).toHaveLength(1);
    expect(mock.photos).toEqual([]);
  });
});
