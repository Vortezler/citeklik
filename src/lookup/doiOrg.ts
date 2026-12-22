import { encodeDoi, fetchJson, type Fetched } from './fetchJson';
import { first, toAuthors, toDate, toType, type LookupRecord } from './record';

export function parseCsl(c: any, doi: string): LookupRecord {
  const type = toType(c.type);
  return {
    type,
    title: first(c.title) ?? '',
    authors: toAuthors(c.author),
    // For preprints the repository (e.g. arXiv) is what gets cited.
    journal: first(c['container-title']) ?? (type === 'article' ? first(c.publisher) : undefined),
    ...toDate(c['published-print'], c.issued, c.published),
    volume: first(c.volume),
    issue: first(c.issue),
    pages: first(c.page),
    articleNumber: first(c['article-number']),
    doi: first(c.DOI) ?? doi,
  };
}

/** DOI content negotiation: covers DataCite DOIs such as arXiv. */
export async function doiOrg(doi: string): Promise<Fetched> {
  const res = await fetchJson(`https://doi.org/${encodeDoi(doi)}`, {
    Accept: 'application/vnd.citationstyles.csl+json',
  });
  return res.kind === 'ok' ? { kind: 'ok', data: parseCsl(res.data, doi) } : res;
}
