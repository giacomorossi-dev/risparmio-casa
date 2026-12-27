// L'API della Dispensa finta, nel browser: niente database. Le voci stanno in memoria
// e il test legge cosa la pagina ha mandato (`patches`, `movements`, `created`).
import type { Page } from '@playwright/test';

export interface MockProduct {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  imageUrl: string | null;
  tagIds: string[];
  options: unknown[];
  currentStock: number;
  tracking: 'pieces' | 'level';
  level: number | null;
  levelCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const STAMP = '2026-12-01T10:00:00.000Z';

export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const product = (over: Partial<MockProduct> & { name: string }, i: number): MockProduct => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  description: null,
  unit: 'Unità',
  imageUrl: null,
  tagIds: [],
  options: [],
  currentStock: 0,
  tracking: 'pieces',
  level: null,
  levelCheckedAt: null,
  createdAt: STAMP,
  updatedAt: STAMP,
  ...over,
});

export async function mockDispensaApi(
  page: Page,
  products: (Partial<MockProduct> & { name: string })[] = [],
) {
  const state = {
    products: products.map(product),
    created: [] as Record<string, unknown>[],
    patches: [] as { id: string; body: Record<string, unknown> }[],
    movements: [] as { id: string; body: { type: 'add' | 'remove'; quantity: number } }[],
  };
  const json = (body: unknown, status = 200) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  await page.route('**/api/dispensa/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/dispensa/, '');
    const method = request.method();
    const body = (request.postData() ? request.postDataJSON() : {}) as Record<string, unknown>;
    const [, collection, id, sub] = path.split('/');
    if (method === 'GET' && path === '/products') return route.fulfill(json(state.products));
    if (method === 'GET' && (path === '/stores' || path === '/tags'))
      return route.fulfill(json([]));
    if (collection !== 'products') return route.fulfill(json({ message: 'non c’è' }, 404));
    if (method === 'POST' && !id) {
      state.created.push(body);
      const made = product(
        {
          ...(body as Partial<MockProduct> & { name: string }),
          ...(body.level !== undefined && { levelCheckedAt: new Date().toISOString() }),
        },
        state.products.length + 100,
      );
      state.products.push(made);
      return route.fulfill(json(made, 201));
    }
    const found = state.products.find((p) => p.id === id);
    if (!found) return route.fulfill(json({ message: 'non c’è' }, 404));
    if (method === 'PATCH' && !sub) {
      state.patches.push({ id: found.id, body });
      Object.assign(
        found,
        body,
        body.level !== undefined && { levelCheckedAt: new Date().toISOString() },
      );
      return route.fulfill(json(found));
    }
    if (method === 'POST' && sub === 'movements') {
      const move = body as { type: 'add' | 'remove'; quantity: number };
      state.movements.push({ id: found.id, body: move });
      found.currentStock += move.type === 'add' ? move.quantity : -move.quantity;
      return route.fulfill(json({ id: 'm', productId: found.id, ...move }, 201));
    }
    if (method === 'DELETE' && !sub) {
      state.products = state.products.filter((p) => p !== found);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill(json({ message: 'non c’è' }, 404));
  });
  return state;
}
