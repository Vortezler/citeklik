import type { RawPage } from '../types';
import { jsonLdArticles } from './jsonld';

const DOI = /10\.\d{4,9}\/[^\s"<>]+/i;
// Old Wiley SICI DOIs legitimately contain <, > and #.
const SICI = /10\.\d{4,9}\/\(SICI\)[^\s"]+/i;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Trailing punctuation goes; brackets stay only while they are balanced. */
function trimTail(doi: string): string {
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let d = doi;
  for (;;) {
    const last = d.slice(-1);
    if ('.,;:\'"'.includes(last) && last) {
      d = d.slice(0, -1);
    } else if (pairs[last] && d.split(last).length > d.split(pairs[last]!).length) {
      d = d.slice(0, -1);
    } else {
      return d;
    }
  }
}

export function cleanDoi(input: string | undefined | null, fromUrl = false): string | undefined {
  if (!input) return;
  const text = safeDecode(input.trim());
  const sici = text.match(SICI)?.[0];
  let doi = sici ?? text.match(DOI)?.[0];
  if (!doi) return;
  if (!sici) doi = doi.split(fromUrl ? /[?#&]/ : /[?#]/)[0]!;
  if (fromUrl) {
    let before;
    do {
      before = doi;
      doi = doi.replace(/(\/(full|pdf|abstract|epdf|meta|html)|\.pdf|\/)$/i, '');
    } while (doi !== before);
  }
  doi = trimTail(doi);
  return /^10\.\d{4,9}\/.+/.test(doi) ? doi : undefined;
}

const META_KEYS = [
  'citation_doi',
  'dc.identifier',
  'dc.identifier.doi',
  'prism.doi',
  'bepress_citation_doi',
];

/** arXiv pages carry no DOI tag, but every arXiv ID has a registered DataCite DOI. */
export function arxivDoi(url: string): string | undefined {
  const m = url.match(/^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/([a-z-]+(?:\.[A-Z]{2})?\/\d{7}|\d{4}\.\d{4,5})/i);
  return m ? `10.48550/arXiv.${m[1]}` : undefined;
}

export function doiFromUrl(url: string): string | undefined {
  // Only http(s); the DOI may sit in the path or in a query value (PLOS: ?id=10.1371/...).
  if (!/^https?:/i.test(url)) return;
  return cleanDoi(url, true) ?? arxivDoi(url);
}

export type FoundDoi = { doi: string; source: 'meta' | 'jsonld' | 'url' | 'canonical' | 'link' };

export function findDoi(page: RawPage): FoundDoi | undefined {
  for (const key of META_KEYS) {
    for (const value of page.meta[key] ?? []) {
      const doi = cleanDoi(value);
      if (doi) return { doi, source: 'meta' };
    }
  }
  for (const node of jsonLdArticles(page.jsonld)) {
    for (const candidate of [node.identifier, node.sameAs, node['@id']].flat()) {
      const value =
        typeof candidate === 'string'
          ? candidate
          : (candidate as { value?: unknown } | undefined)?.value;
      if (typeof value === 'string') {
        const doi = cleanDoi(value, /^https?:/i.test(value));
        if (doi) return { doi, source: 'jsonld' };
      }
    }
  }
  const fromTab = doiFromUrl(page.url);
  if (fromTab) return { doi: fromTab, source: 'url' };
  const fromCanonical = doiFromUrl(page.canonical);
  if (fromCanonical) return { doi: fromCanonical, source: 'canonical' };

  const linked = new Map<string, string>();
  for (const href of page.headingDoiLinks) {
    const doi = cleanDoi(href, true);
    if (doi) linked.set(doi.toLowerCase(), doi);
  }
  if (linked.size === 1) return { doi: [...linked.values()][0]!, source: 'link' };
}
