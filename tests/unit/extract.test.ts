import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { extractPage } from '../../src/extract/extractPage';
import { fromMeta } from '../../src/extract/fromMeta';
import { merge } from '../../src/lookup/merge';
import type { RawPage } from '../../src/types';

function read(name: string, url = 'https://journal.example/article/1') {
  const html = readFileSync(`tests/fixtures/${name}.html`, 'utf8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  // Evaluating the source proves the function is self-contained, as injection requires.
  const raw = dom.window.eval(`(${extractPage.toString()})()`) as RawPage;
  return fromMeta(JSON.parse(JSON.stringify(raw)));
}

describe('page extraction', () => {
  it('reads full citation tags', () => {
    const p = read('full-tags');
    expect(p).toMatchObject({
      isArticle: true,
      title: 'Invented study of paper lanterns in still air',
      journal: 'Journal of Imaginary Results',
      year: 2021, month: 3, day: 15, volume: '12', issue: '4', pages: '101-119',
      authors: [{ family: 'Quill', given: 'Marta R.' }, { family: 'von Arlen', given: 'Benedikt' }],
      found: { doi: '10.5555/lantern.2021.101', source: 'meta' },
    });
    expect(merge(p)).toMatchObject({ status: 'page-only', missing: [] });
  });
  it('falls back to Dublin Core', () => {
    expect(read('dublin-core')).toMatchObject({ isArticle: true, journal: 'Annals of Pretend Science', year: 2019, month: 7, found: { doi: '10.5555/tide-7' } });
  });
  it('falls back to JSON-LD', () => {
    expect(read('jsonld')).toMatchObject({
      journal: 'Quiet Botany', volume: '3', issue: '2', pages: '5-9',
      authors: [{ family: 'Pell', given: 'Ansel' }, { literal: 'Moss Listening Consortium' }],
      found: { doi: '10.5555/moss.3.5', source: 'jsonld' },
    });
  });
  it('takes the DOI from the URL', () => {
    expect(read('doi-in-url', 'https://journal.example/doi/10.5555/glass.9/full').found).toEqual({ doi: '10.5555/glass.9', source: 'url' });
  });
  it('handles a page with no DOI', () => {
    const p = read('no-doi');
    expect(p.found).toBeUndefined();
    expect(merge(p)).toMatchObject({ status: 'page-only', doi: undefined });
  });
  it('never takes DOIs from the body or reference list', () => {
    const p = read('reference-dois');
    expect(p.found?.doi).not.toMatch(/ref|footer/);
  });
  it('accepts one doi.org link beside the heading', () => {
    expect(read('heading-link').found).toEqual({ doi: '10.5555/heading.1', source: 'link' });
  });
  it('re-cases an all-caps title and flags it', () => {
    const paper = merge(read('all-caps'));
    expect(paper.title).toBe('The secret life of invented pebbles');
    expect(paper.review).toEqual(['title capitalization']);
    expect(paper).toMatchObject({ year: 2017, month: 3 });
  });
  it('keeps name particles with the family name', () => {
    expect(read('particles').authors).toEqual([
      { family: 'van der Meer', given: 'Ludwig' },
      { family: 'de la Cruz', given: 'Carmen' },
      { family: 'Porter', given: 'Sam, Jr.' },
    ]);
  });
  it('rejects a news page', () => {
    expect(read('not-article').isArticle).toBe(false);
  });
});

describe('heading-link search', () => {
  const run = (body: string) => {
    const dom = new JSDOM(`<meta property="og:title" content="Invented abstract layout">${body}`, { url: 'https://x.example/d/1', runScripts: 'outside-only' });
    return fromMeta(JSON.parse(JSON.stringify(dom.window.eval(`(${extractPage.toString()})()`))) as RawPage);
  };
  it('finds a sole DOI link in a distant abstract block', () => {
    const p = run('<main><div><div><div><div><h1>Invented abstract layout</h1></div></div></div></div><section><div><a href="https://doi.org/10.5555/far.1">doi</a></div></section></main><footer><a href="https://doi.org/10.5555/foot">f</a></footer>');
    expect(p.found).toEqual({ doi: '10.5555/far.1', source: 'link' });
    expect(p.matchTitle).toBe('Invented abstract layout');
  });
  it('ignores footer and sidebar links', () => {
    expect(run('<div><div><h1>T</h1></div><aside><a href="https://doi.org/10.5555/side">s</a></aside></div><footer><a href="https://doi.org/10.5555/foot">f</a></footer>').found).toBeUndefined();
  });
});
