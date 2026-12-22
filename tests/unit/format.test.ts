// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { format } from '../../src/cite/engine';
import { STYLES } from '../../src/cite/styles';
import type { Paper } from '../../src/types';
import { nature, withAuthors } from './helpers';

describe('formatting', () => {
  it('matches the reference APA result', async () => {
    const f = await format([nature], 'apa');
    expect(f.text).toBe('Kucsko, G., Maurer, P. C., Yao, N. Y., Kubo, M., Noh, H. J., Lo, P. K., Park, H., & Lukin, M. D. (2013). Nanometre-scale thermometry in a living cell. Nature, 500(7460), 54–58. https://doi.org/10.1038/nature12373');
    expect(f.html).toContain('<i>Nature</i>, <i>500</i>(7460)');
    expect(f.short.text).toBe('(Kucsko et al., 2013)');
  });

  for (const style of STYLES) {
    it(`${style.id}: author counts`, async () => {
      for (const n of [1, 2, 3, 8, 25]) {
        const f = await format([withAuthors(n)], style.id);
        expect({ full: f.text, short: f.short.text }).toMatchSnapshot(`${n} authors`);
      }
    });
    it(`${style.id}: missing volume, issue, pages, DOI`, async () => {
      for (const drop of ['volume', 'issue', 'pages', 'doi'] as const) {
        const f = await format([{ ...nature, [drop]: undefined }], style.id);
        expect(f.text).not.toMatch(/undefined|null|NaN/);
        expect(f.text).toMatchSnapshot(`no ${drop}`);
      }
    });
  }

  it('joins IEEE number and reference', async () => {
    const f = await format([nature], 'ieee');
    expect(f.text).toMatch(/^\[1\] G\. Kucsko/);
    expect(f.short.text).toBe('[1]');
  });
  it('lets citeproc sort and number a bibliography', async () => {
    const other: Paper = { ...nature, id: 'z', doi: '10.5555/z', authors: [{ family: 'Aardvark', given: 'A.' }] };
    expect((await format([nature, other], 'apa')).entries[0]!.text).toMatch(/^Aardvark/);
    expect((await format([nature, other], 'ieee')).entries[1]!.text).toMatch(/^\[2\]/);
  });
  it('handles organizations, non-Latin names and preprints', async () => {
    const p: Paper = { ...nature, type: 'article', journal: 'arXiv', volume: undefined, issue: undefined, pages: undefined, authors: [{ literal: 'World Health Organization' }, { family: '王', given: '伟' }], title: 'A'.repeat(400) };
    const f = await format([p], 'apa');
    expect(f.text).toContain('World Health Organization');
    expect(f.text).toContain('arXiv');
    expect(f.text).toContain('Preprint');
  });
});
