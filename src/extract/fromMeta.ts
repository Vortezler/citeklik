import type { Author, RawPage } from '../types';
import { findDoi, type FoundDoi } from './doi';
import { isScholarly, jsonLdArticles, type LdNode } from './jsonld';
import { parseAuthorList, parseName } from './names';
import { cleanText } from './text';

export type PageData = {
  isArticle: boolean;
  found?: FoundDoi;
  url: string;
  /** Title used to check that a DOI lookup describes this page. */
  matchTitle: string;
  title: string;
  authors: Author[];
  journal?: string;
  year?: number;
  month?: number;
  day?: number;
  volume?: string;
  issue?: string;
  pages?: string;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseDate(raw: string | undefined): { year?: number; month?: number; day?: number } {
  if (!raw) return {};
  const s = raw.trim();
  const valid = (y: string, m?: string | number, d?: string) => {
    const month = Number(m);
    const day = Number(d);
    return {
      year: Number(y),
      ...(month >= 1 && month <= 12 ? { month, ...(day >= 1 && day <= 31 ? { day } : {}) } : {}),
    };
  };
  let m = s.match(/^((?:1[5-9]|20)\d\d)(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?/);
  if (m) return valid(m[1]!, m[2], m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/((?:1[5-9]|20)\d\d)$/); // US month/day/year
  if (m) return valid(m[3]!, m[1], m[2]);
  const year = s.match(/\b((?:1[5-9]|20)\d\d)\b/)?.[1];
  if (!year) return {};
  const word = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i)?.[1];
  const day = s.match(/\b([0-3]?\d)(?:st|nd|rd|th)?\b/)?.[1];
  return word ? valid(year, MONTHS.indexOf(word.toLowerCase()) + 1, day) : { year: Number(year) };
}

function ldName(value: unknown): Author[] {
  return [value].flat().flatMap((v): Author[] => {
    if (typeof v === 'string') {
      const parsed = parseName(cleanText(v));
      return parsed ? [parsed] : [];
    }
    const p = v as LdNode | undefined;
    if (!p) return [];
    const family = cleanText(p.familyName);
    if (family) return [{ family, given: cleanText(p.givenName) || undefined }];
    const name = cleanText(p.name);
    if (!name) return [];
    if (String(p['@type']) === 'Organization') return [{ literal: name }];
    const parsed = parseName(name);
    return parsed ? [parsed] : [];
  });
}

/** Journal, volume and issue sit at varying depths of the isPartOf chain. */
function ldContainer(node: LdNode): { journal?: string; volume?: string; issue?: string } {
  const out: { journal?: string; volume?: string; issue?: string } = {};
  let part = node.isPartOf as LdNode | undefined;
  for (let i = 0; part && i < 4; i++) {
    if (/Periodical|Journal/.test(String(part['@type']))) out.journal ??= cleanText(part.name) || undefined;
    out.volume ??= ldString(part.volumeNumber);
    out.issue ??= ldString(part.issueNumber);
    part = part.isPartOf as LdNode | undefined;
  }
  return out;
}

function ldString(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number' ? cleanText(String(value)) || undefined : undefined;
}

export function fromMeta(page: RawPage): PageData {
  const first = (...keys: string[]) => {
    for (const key of keys) {
      const v = cleanText(page.meta[key]?.[0]);
      if (v) return v;
    }
  };
  const all = (...keys: string[]) => {
    for (const key of keys) {
      const list = (page.meta[key] ?? []).map(cleanText).filter(Boolean);
      if (list.length) return list;
    }
    return [];
  };

  const lds = jsonLdArticles(page.jsonld);
  const ld: LdNode = lds[0] ?? {};

  const tagTitle = first('citation_title', 'bepress_citation_title', 'dc.title', 'prism.title');
  const ldTitle = ldString(ld.headline) ?? ldString(ld.name);
  const title = tagTitle ?? ldTitle ?? '';

  let authors = all('citation_author', 'bepress_citation_author').flatMap((n) => parseName(n) ?? []);
  if (!authors.length) authors = all('citation_authors').flatMap(parseAuthorList);
  if (!authors.length) authors = all('dc.creator', 'dc.contributor').flatMap((n) => parseName(n) ?? []);
  if (!authors.length) authors = ldName(ld.author);

  const container = ldContainer(ld);
  const journal =
    first('citation_journal_title', 'bepress_citation_journal_title', 'prism.publicationname', 'citation_conference_title', 'dc.source') ??
    container.journal;

  const date = parseDate(
    first('citation_publication_date', 'citation_date', 'bepress_citation_date', 'citation_online_date', 'prism.publicationdate', 'dc.date', 'dc.date.issued') ??
      ldString(ld.datePublished),
  );

  const start = first('citation_firstpage', 'prism.startingpage', 'bepress_citation_firstpage') ?? ldString(ld.pageStart);
  const end = first('citation_lastpage', 'prism.endingpage', 'bepress_citation_lastpage') ?? ldString(ld.pageEnd);

  const found = findDoi(page);
  const isArticle = Boolean(
    found ||
      first('citation_title', 'citation_journal_title', 'bepress_citation_title') ||
      lds.some(isScholarly) ||
      (first('dc.title') && first('prism.publicationname', 'dc.source')),
  );

  // A DOI taken from a link is the weakest source, so check it against the heading too.
  const matchTitle = title || first('og:title') || (found?.source === 'link' ? page.heading : '');

  return {
    isArticle,
    found,
    url: page.canonical && /^https?:/.test(page.canonical) ? page.canonical : page.url,
    matchTitle,
    title,
    authors,
    journal,
    ...date,
    volume: first('citation_volume', 'prism.volume', 'bepress_citation_volume') ?? container.volume,
    issue: first('citation_issue', 'prism.number', 'bepress_citation_issue') ?? container.issue,
    pages: start ? (end && end !== start ? `${start}-${end}` : start) : undefined,
  };
}
