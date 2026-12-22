import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageData } from '../../src/extract/fromMeta';
import { parseCrossref } from '../../src/lookup/crossref';
import { merge } from '../../src/lookup/merge';
import { resolvePaper } from '../../src/lookup/resolve';
import { parseUnpaywall, unpaywall } from '../../src/lookup/unpaywall';

const message = {
  type: 'journal-article', title: ['Nanometre-scale thermometry in a living cell'], 'container-title': ['Nature'],
  author: [{ family: 'Kucsko', given: 'G.' }], issued: { 'date-parts': [[2013, 7, 31]] }, 'published-print': { 'date-parts': [[2013, 8, 1]] },
  volume: '500', issue: '7460', page: '54-58', DOI: '10.1038/nature12373',
};
const page = (doi: string, patch: Partial<PageData> = {}): PageData => ({
  isArticle: true, found: { doi, source: 'meta' }, url: 'https://x.example/', title: 'Nanometre-scale thermometry in a living cell',
  matchTitle: 'Nanometre-scale thermometry in a living cell', authors: [{ family: 'Page', given: 'P.' }], journal: 'Page Journal', year: 2012, ...patch,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('merge', () => {
  it('lookup wins on a matching title', () => {
    expect(merge(page('10.1038/nature12373'), parseCrossref(message))).toMatchObject({ status: 'verified', journal: 'Nature', year: 2013, month: 8, authors: [{ family: 'Kucsko' }] });
  });
  it('discards a mismatched lookup and its DOI', () => {
    const p = merge(page('10.1038/wrong', { matchTitle: 'Something entirely different here', title: 'Something entirely different here' }), parseCrossref(message));
    expect(p).toMatchObject({ status: 'page-only', journal: 'Page Journal', doi: undefined });
  });
  it('accepts when the page has no title', () => {
    expect(merge(page('10.1038/nature12373', { title: '', matchTitle: '' }), parseCrossref(message)).status).toBe('verified');
  });
  it('marks missing fields incomplete', () => {
    expect(merge(page('10.5555/a', { authors: [], year: undefined }))).toMatchObject({ status: 'incomplete', missing: ['authors', 'year'] });
  });
  it('strips markup and appends subtitles', () => {
    expect(parseCrossref({ ...message, title: ['H<sub>2</sub>O &amp; <i>E. coli</i>'], subtitle: ['A review'] }).title).toBe('H2O & E. coli: A review');
  });
});

describe('network', () => {
  it('falls back to doi.org only on a Crossref 404', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.includes('crossref') ? json({}, 404) : json({ type: 'article', title: 'Nanometre-scale thermometry in a living cell', publisher: 'arXiv', author: [{ family: 'K' }], issued: { 'date-parts': [[2020]] } }));
    vi.stubGlobal('fetch', fetch);
    const { paper } = await resolvePaper(page('10.48550/arXiv.404', { journal: undefined }), '');
    expect(fetch.mock.calls.map((c) => new URL(c[0]).host)).toEqual(['api.crossref.org', 'doi.org']);
    expect(paper).toMatchObject({ type: 'article', journal: 'arXiv', status: 'verified' });
  });
  it('retries once on 503', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({ message }));
    vi.stubGlobal('fetch', fetch);
    expect((await resolvePaper(page('10.5555/retry'), 'a@b.example')).paper.status).toBe('verified');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]![0]).toContain('mailto=a%40b.example');
    expect(fetch.mock.calls[0]![1].credentials).toBe('omit');
  });
  it('uses page data after a 5 s timeout', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_u, init: RequestInit) => new Promise((_r, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))))));
    const pending = resolvePaper(page('10.5555/slow'), '');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await pending).toMatchObject({ offline: true, paper: { status: 'page-only', journal: 'Page Journal' } });
  });
  it('skips Unpaywall without an email', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await unpaywall('10.5555/a', '')).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('only returns web links from Unpaywall', () => {
    expect(parseUnpaywall({ best_oa_location: { url: 'javascript:alert(1)', version: 'publishedVersion' } })).toBeUndefined();
    expect(parseUnpaywall({ best_oa_location: { url: 'https://oa.example/p', version: 'acceptedVersion' } })).toEqual({ url: 'https://oa.example/p', version: 'accepted' });
  });
});
