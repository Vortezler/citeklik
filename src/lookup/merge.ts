import type { Paper } from '../types';
import type { PageData } from '../extract/fromMeta';
import { cleanText, isAllCaps, sentenceCase } from '../extract/text';
import type { LookupRecord } from './record';

function words(s: string): Set<string> {
  return new Set(
    cleanText(s)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .split(' ')
      .filter(Boolean),
  );
}

/** At least 60% word overlap. A page without a title cannot disagree. */
export function titlesMatch(pageTitle: string, lookupTitle: string): boolean {
  const a = words(pageTitle);
  if (!a.size) return true;
  const b = words(lookupTitle);
  const shared = [...a].filter((w) => b.has(w)).length;
  return shared / Math.max(a.size, b.size) >= 0.6;
}

export function missingFields(p: Pick<Paper, 'type' | 'title' | 'authors' | 'year' | 'journal'>): string[] {
  return [
    !p.title && 'title',
    !p.authors.length && 'authors',
    !p.year && 'year',
    !p.journal && p.type !== 'article' && 'journal',
  ].filter((v): v is string => !!v);
}

export function paperId(p: Pick<Paper, 'doi' | 'title' | 'year' | 'authors'>): string {
  if (p.doi) return p.doi.toLowerCase();
  const key = `${p.title}|${p.year ?? ''}|${p.authors[0]?.family ?? p.authors[0]?.literal ?? ''}`.toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return `h${(h >>> 0).toString(36)}`;
}

/** Recompute everything derived from the fields. Used after merging and after edits. */
export function finalize(p: Paper, verified: boolean): Paper {
  const missing = missingFields(p);
  return { ...p, missing, status: missing.length ? 'incomplete' : verified ? 'verified' : 'page-only' };
}

/** A matching lookup wins field by field and page data fills the gaps; a mismatch is thrown away. */
export function merge(page: PageData, lookup?: LookupRecord): Paper {
  const accepted = lookup && lookup.title && titlesMatch(page.matchTitle, lookup.title) ? lookup : undefined;

  const pick = <K extends keyof PageData & keyof LookupRecord>(key: K) => (accepted?.[key] || page[key]) as LookupRecord[K];
  // Take the date as one unit so a page's month is never glued to a registry's year.
  const date = accepted?.year ? accepted : page;

  let title = pick('title') ?? '';
  const review: string[] = [];
  if (isAllCaps(title)) {
    title = sentenceCase(title);
    review.push('title capitalization');
  }

  // DataCite upper-cases DOIs; keep the page's spelling of the same DOI.
  const registered = accepted?.doi;
  const seen = page.found?.doi;
  const doi = registered && seen && registered === registered.toUpperCase() && registered === seen.toUpperCase() ? seen : (registered ?? seen);

  const paper: Paper = {
    id: '',
    type: accepted?.type ?? 'article-journal',
    title,
    authors: accepted?.authors.length ? accepted.authors : page.authors,
    journal: pick('journal'),
    year: date.year,
    month: date.month,
    day: date.day,
    volume: pick('volume'),
    issue: pick('issue'),
    pages: pick('pages'),
    articleNumber: accepted?.articleNumber,
    // A rejected lookup means the DOI itself is suspect, so it is not printed.
    doi: lookup && !accepted ? undefined : doi,
    url: page.url,
    status: 'page-only',
    missing: [],
    review,
    edited: false,
  };
  paper.id = paperId(paper);
  return finalize(paper, !!accepted);
}
