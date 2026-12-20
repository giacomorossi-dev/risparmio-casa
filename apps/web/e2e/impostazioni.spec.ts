import { expect, type Page, test } from '@playwright/test';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PUT, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

/** The settings route of the API, mocked: GET answers `onlyGroceries`, PUT bodies are kept. */
async function mockGroceries(page: Page, opts: { down?: boolean } = {}) {
  const puts: unknown[] = [];
  await page.route('**/api/volantini/queue/groceries', (route) => {
    const request = route.request();
    if (opts.down) return route.abort('connectionrefused');
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === 'PUT') {
      puts.push(request.postDataJSON());
      return route.fulfill({ status: 204, headers: CORS });
    }
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ onlyGroceries: true }),
    });
  });
  return puts;
}

test.describe('Impostazioni', () => {
  test('la spunta si legge dal server e si salva', async ({ page }) => {
    const puts = await mockGroceries(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Impostazioni' }).click();
    await expect(page).toHaveURL(/\/impostazioni$/);

    const box = page.getByRole('checkbox', { name: 'Leggi solo i volantini della spesa' });
    await expect(box).toBeChecked();
    await box.click();
    await expect.poll(() => puts).toEqual([{ onlyGroceries: false }]);
    await expect(box).not.toBeChecked();
  });

  test('server spento: messaggio e spunta disabilitata', async ({ page }) => {
    await mockGroceries(page, { down: true });
    await page.goto('/impostazioni');
    await expect(
      page.getByText('Non riesco a leggere le impostazioni dal server: è acceso?'),
    ).toBeVisible();
    await expect(
      page.getByRole('checkbox', { name: 'Leggi solo i volantini della spesa' }),
    ).toBeDisabled();
  });
});
