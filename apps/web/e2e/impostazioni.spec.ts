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

/**
 * The resource level route of the API, mocked: GET answers `level`, PUT bodies are kept.
 * `answers` says how the PUTs answer, in order (later ones: at once, 204).
 */
async function mockLevel(
  page: Page,
  level: 'low' | 'medium' | 'high',
  answers: { afterMs: number; status: number }[] = [],
) {
  const puts: unknown[] = [];
  await page.route('**/api/volantini/queue/level', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === 'PUT') {
      const answer = answers[puts.length] ?? { afterMs: 0, status: 204 };
      puts.push(request.postDataJSON());
      await new Promise((resolve) => setTimeout(resolve, answer.afterMs));
      return route.fulfill({ status: answer.status, headers: CORS });
    }
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ level }),
    });
  });
  return puts;
}

test.describe('Impostazioni', () => {
  test('due clic di fila: un salvataggio andato male non toglie quello dopo', async ({ page }) => {
    await mockGroceries(page);
    // Alto si salva male e tardi; Medio, scelto subito dopo, si salva.
    const puts = await mockLevel(page, 'low', [{ afterMs: 800, status: 500 }]);
    await page.goto('/impostazioni');
    const levels = page.getByRole('group', { name: 'Risorse per leggere i volantini' });
    const button = (name: RegExp) => levels.getByRole('button', { name });
    await expect(button(/^Basso/)).toHaveAttribute('aria-pressed', 'true');
    await button(/^Alto/).click();
    await button(/^Medio/).click();
    await expect.poll(() => puts).toEqual([{ level: 'high' }, { level: 'medium' }]);
    await page.waitForTimeout(1_000);
    await expect(button(/^Medio/)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Non riesco a leggere le impostazioni dal server')).toHaveCount(0);
  });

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

  test('il livello di risorse si legge e si salva', async ({ page }) => {
    await mockGroceries(page);
    const puts = await mockLevel(page, 'low');
    await page.goto('/impostazioni');
    const levels = page.getByRole('group', { name: 'Risorse per leggere i volantini' });
    await expect(levels.getByRole('button', { name: /^Basso/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(levels.getByRole('button', { name: /^Alto/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await levels.getByRole('button', { name: /^Alto/ }).click();
    await expect.poll(() => puts).toEqual([{ level: 'high' }]);
    await expect(levels.getByRole('button', { name: /^Alto/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('ogni livello di risorse è una scelta che dice a parole cosa cambia', async ({ page }) => {
    await mockGroceries(page);
    await mockLevel(page, 'medium');
    await page.goto('/impostazioni');
    const levels = page.getByRole('group', { name: 'Risorse per leggere i volantini' });
    await expect(levels.getByRole('button', { name: 'Basso', exact: true })).toContainText(
      'Il computer resta libero',
    );
    await expect(levels.getByRole('button', { name: 'Medio', exact: true })).toContainText(
      'Una via di mezzo',
    );
    await expect(levels.getByRole('button', { name: 'Alto', exact: true })).toContainText(
      'Il più veloce',
    );
  });

  test('porta a importare i dati di dove-conviene', async ({ page }) => {
    await mockGroceries(page);
    await mockLevel(page, 'medium');
    await page.goto('/impostazioni');
    await expect(
      page.getByRole('link', { name: 'Importa i dati di dove-conviene' }),
    ).toHaveAttribute('href', '/volantini/importa');
  });
});
