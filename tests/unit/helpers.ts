import type { Paper } from '../../src/types';

export const nature: Paper = {
  id: '10.1038/nature12373', type: 'article-journal',
  title: 'Nanometre-scale thermometry in a living cell',
  authors: [['Kucsko', 'G.'], ['Maurer', 'P. C.'], ['Yao', 'N. Y.'], ['Kubo', 'M.'], ['Noh', 'H. J.'], ['Lo', 'P. K.'], ['Park', 'H.'], ['Lukin', 'M. D.']].map(([family, given]) => ({ family, given })),
  journal: 'Nature', year: 2013, month: 8, day: 1, volume: '500', issue: '7460', pages: '54-58',
  doi: '10.1038/nature12373', url: 'https://www.nature.com/articles/nature12373',
  status: 'verified', missing: [], edited: false,
};

export const withAuthors = (n: number): Paper => ({
  ...nature,
  authors: Array.from({ length: n }, (_, i) => ({ family: `Author${String.fromCharCode(65 + i)}`, given: 'Kim' })),
});
