import { encodeDoi, fetchJson, type Fetched } from './fetchJson';
import { first, toAuthors, toDate, toType, type LookupRecord } from './record';

export function parseCrossref(m: any): LookupRecord {
  let title = first(m.title) ?? '';
  const subtitle = first(m.subtitle);
  if (title && subtitle && !title.toLowerCase().includes(subtitle.toLowerCase())) {
    title = `${title.replace(/[:\s]+$/, '')}: ${subtitle}`;
  }
  const type = toType(m.type);
  const journal = first(m['container-title']) ?? (type === 'article' ? (first(m.institution?.[0]?.name) ?? first(m.publisher)) : undefined);
  return {
    type,
    title,
    authors: toAuthors(m.author),
    journal,
    // The issue's print year is the citable one; `issued` is often the earlier online date.
    ...toDate(m['published-print'], m['journal-issue']?.['published-print'], m.issued, m.published, m.posted),
    volume: first(m.volume),
    issue: first(m.issue) ?? first(m['journal-issue']?.issue),
    pages: first(m.page),
    articleNumber: first(m['article-number']),
    doi: first(m.DOI),
  };
}

export async function crossref(doi: string, email: string): Promise<Fetched> {
  const mailto = email ? `?mailto=${encodeURIComponent(email)}` : '';
  const res = await fetchJson(`https://api.crossref.org/works/${encodeDoi(doi)}${mailto}`);
  if (res.kind !== 'ok') return res;
  return res.data?.message ? { kind: 'ok', data: parseCrossref(res.data.message) } : { kind: 'error' };
}
