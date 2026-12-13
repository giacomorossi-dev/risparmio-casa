// dc's flyer viewer: the page list of a publication and the page images.
import { fetchWithRetry, HttpError } from './http.ts';

export const VIEWER_API = 'https://api-viewer-zmags.shopfully.cloud/publication_pages';

export interface PageImage {
  page: number;
  imageUrl: string;
}

export type GetJson = (url: string, signal?: AbortSignal) => Promise<unknown>;

const MIN_LONG_SIDE = 1024;

const defaultGetJson: GetJson = async (url, signal) => {
  const res = await fetchWithRetry(url, {
    headers: { accept: 'application/json' },
    signal: signal ?? null,
  });
  if (!res.ok) throw new HttpError(url, res.status);
  return res.json();
};

interface Candidate {
  url: string;
  longSide: number;
  jpeg: boolean;
}

const asRecord = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null;

// Smallest image reaching MIN_LONG_SIDE, else the biggest one.
function bestOf(images: Candidate[]): Candidate | null {
  if (images.length === 0) return null;
  const big = images.filter((i) => i.longSide >= MIN_LONG_SIDE);
  const pool = big.length > 0 ? big : images;
  return pool.reduce((a, b) => {
    const better = big.length > 0 ? b.longSide < a.longSide : b.longSide > a.longSide;
    return better ? b : a;
  });
}

export function pickImage(descriptors: unknown): string | null {
  if (!Array.isArray(descriptors)) return null;
  const images: Candidate[] = [];
  for (const d of descriptors) {
    const rec = asRecord(d);
    if (rec?.type !== 'image') continue;
    const resourcePath = asRecord(rec.pageRepresentation)?.resourcePath;
    if (typeof resourcePath !== 'string' || !resourcePath) continue;
    const width = Number(rec.width) || 0;
    const height = Number(rec.height) || 0;
    images.push({
      url: `https://${resourcePath}`,
      longSide: Math.max(width, height),
      jpeg: /\.jpe?g(\?|$)/i.test(resourcePath),
    });
  }
  const jpegs = images.filter((i) => i.jpeg);
  return (bestOf(jpegs) ?? bestOf(images))?.url ?? null;
}

// Distinct bundle paths of the publication descriptor, in order.
function bundleGroups(head: unknown): string[] {
  const pageDescriptors = asRecord(asRecord(head)?.publicationDescriptor)?.pageDescriptors;
  if (!Array.isArray(pageDescriptors)) return [];
  const paths = pageDescriptors.map((d) => asRecord(d)?.bundlePath);
  return [...new Set(paths.filter((p): p is string => typeof p === 'string' && p !== ''))];
}

// Page number -> image of a bundle; skips non-page entries such as publicationDescriptor.
function* bundlePages(bundle: unknown): Generator<[number, string]> {
  for (const entry of Object.values(asRecord(bundle) ?? {})) {
    const rec = asRecord(entry);
    if (typeof rec?.pageNumber !== 'number') continue;
    const imageUrl = pickImage(rec.pageRepresentationDescriptors);
    if (imageUrl) yield [rec.pageNumber, imageUrl];
  }
}

export async function listPages(
  publicationId: string,
  signal?: AbortSignal,
  getJson: GetJson = defaultGetJson,
): Promise<PageImage[]> {
  const m = /^([a-z]{2})_([a-z]{2})_(\d+)$/.exec(publicationId);
  if (!m) throw new Error(`Codice della pubblicazione non valido: ${publicationId}`);
  const [, lang, country, number] = m;

  const head = await getJson(`${VIEWER_API}/${lang}_${country}/${number}/1`, signal);
  const pages = new Map<number, string>();
  for (const path of bundleGroups(head)) {
    const bundle = await getJson(`https://${path}?format=all`, signal);
    for (const [page, imageUrl] of bundlePages(bundle)) {
      if (!pages.has(page)) pages.set(page, imageUrl);
    }
  }
  return [...pages].sort((x, y) => x[0] - y[0]).map(([page, imageUrl]) => ({ page, imageUrl }));
}

export async function fetchImage(url: string, signal?: AbortSignal): Promise<Uint8Array> {
  const res = await fetchWithRetry(url, { signal: signal ?? null });
  if (!res.ok) throw new HttpError(url, res.status);
  return new Uint8Array(await res.arrayBuffer());
}
