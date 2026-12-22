import { describe, expect, it } from 'vitest';
import { cleanDoi, doiFromUrl, findDoi } from '../../src/extract/doi';
import type { RawPage } from '../../src/types';

const page = (patch: Partial<RawPage>): RawPage => ({ url: 'https://x.example/', canonical: '', heading: '', contentType: 'text/html', meta: {}, jsonld: [], headingDoiLinks: [], ...patch });

describe('DOI cleaning', () => {
  it.each([
    ['doi:10.1038/nature12373', '10.1038/nature12373'],
    ['https://doi.org/10.1038/nature12373', '10.1038/nature12373'],
    ['10.1038%2Fnature12373', '10.1038/nature12373'],
    ['10.1016/S0140-6736(20)30183-5.', '10.1016/S0140-6736(20)30183-5'],
    ['(see 10.5555/abc(1)2)', '10.5555/abc(1)2'],
    ['10.5555/abc?utm=1#top', '10.5555/abc'],
    ['10.1002/(SICI)1097-0142(19960101)77:1<102::AID-CNCR18>3.0.CO;2-0', '10.1002/(SICI)1097-0142(19960101)77:1<102::AID-CNCR18>3.0.CO;2-0'],
  ])('%s', (input, out) => expect(cleanDoi(input)).toBe(out));

  it.each([
    ['https://www.frontiersin.org/articles/10.3389/fpsyg.2019.00001/full', '10.3389/fpsyg.2019.00001'],
    ['https://a.example/doi/pdf/10.5555/x.1.pdf', '10.5555/x.1'],
    ['https://a.example/doi/10.5555/x.1/abstract', '10.5555/x.1'],
    ['https://a.example/doi/epdf/10.5555%2Fx.1', '10.5555/x.1'],
    ['https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0000001&type=printable', '10.1371/journal.pone.0000001'],
    ['https://arxiv.org/abs/2101.00001v2', '10.48550/arXiv.2101.00001'],
  ])('URL %s', (url, out) => expect(doiFromUrl(url)).toBe(out));

  it('ignores non-DOIs', () => {
    expect(cleanDoi('ISBN 978-3-16-148410-0')).toBeUndefined();
    expect(doiFromUrl('file:///C:/10.5555/x')).toBeUndefined();
  });
  it('treats several heading links as no DOI', () => {
    expect(findDoi(page({ headingDoiLinks: ['https://doi.org/10.5555/a', 'https://doi.org/10.5555/b'] }))).toBeUndefined();
    expect(findDoi(page({ headingDoiLinks: ['https://doi.org/10.5555/a', 'https://doi.org/10.5555/A'] }))?.source).toBe('link');
  });
});
