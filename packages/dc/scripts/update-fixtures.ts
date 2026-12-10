/* biome-ignore-all lint/suspicious/noConsole: output di uno strumento da riga di comando */
// Refreshes the HTML fixtures used by the scraper tests with live pages.
// Run `bun run fixtures:update`, then `bun run test`: failing tests mean
// doveconviene.it changed its markup and the parsers need an update.
import { writeFile } from 'node:fs/promises';
import { BASE_URL, CATEGORIES, categorySlug } from '../src/model/categories.ts';
import { fetchHtml, openPlaceSession, parseFlyerCards } from '../src/server/index.ts';

const DIR = new URL('../src/server/__fixtures__/', import.meta.url);
const RIMINI = { name: 'Rimini', zip: '47921', lat: 44.0594, lng: 12.5684 };
const category = CATEGORIES[0];

const save = async (name: string, html: string) => {
  await writeFile(new URL(name, DIR), html);
  console.log(`${name.padEnd(22)} ${(html.length / 1024).toFixed(0)} kB`);
};

await save('retailer.html', await fetchHtml(`${BASE_URL}/volantino/conad`));

const session = await openPlaceSession(RIMINI);
const nearbyPage = await session.fetchHtml(`${BASE_URL}/${categorySlug(category)}`);
await save('nearby-category.html', nearbyPage);

const flyer = parseFlyerCards(nearbyPage, category).find((f) => f.url);
if (!flyer?.url) throw new Error('No flyer card with a URL on the nearby page');
await save('flyer.html', await fetchHtml(flyer.url));
