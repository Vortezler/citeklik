import type { PageData } from '../extract/fromMeta';
import type { Paper } from '../types';
import { crossref } from './crossref';
import { doiOrg } from './doiOrg';
import type { Fetched } from './fetchJson';
import { merge } from './merge';

// Lives only as long as the popup.
const cache = new Map<string, Promise<Fetched>>();

/** Crossref first; doi.org only when Crossref says 404. */
export function lookupDoi(doi: string, email: string): Promise<Fetched> {
  const key = doi.toLowerCase();
  let hit = cache.get(key);
  if (!hit) {
    hit = crossref(doi, email).then((res) => (res.kind === 'not-found' ? doiOrg(doi) : res));
    cache.set(key, hit);
    void hit.then((res) => res.kind === 'error' && cache.delete(key));
  }
  return hit;
}

export type Resolved = { paper: Paper; offline: boolean };

export async function resolvePaper(page: PageData, email: string): Promise<Resolved> {
  if (!page.found) return { paper: merge(page), offline: false };
  const res = await lookupDoi(page.found.doi, email);
  return {
    paper: merge(page, res.kind === 'ok' ? res.data : undefined),
    offline: res.kind === 'error',
  };
}
