import type { Author, Paper } from '../types';

const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '&': '\\&', '%': '\\%',
  $: '\\$', '#': '\\#', _: '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};

export function escapeBibtex(s: string): string {
  return s.replace(/[\\{}&%$#_~^]/g, (c) => SPECIAL[c]!).replace(/\s+/g, ' ');
}

const ascii = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const STOP = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'for', 'to', 'and', 'with']);

function baseKey(p: Paper): string {
  const who = ascii(p.authors[0]?.family ?? p.authors[0]?.literal ?? '') || 'anon';
  const word = p.title.split(/[^\p{L}\p{N}]+/u).map(ascii).find((w) => w && !STOP.has(w)) ?? '';
  return `${who}${p.year ?? ''}${word}`;
}

const name = (a: Author) =>
  a.literal
    ? `{${escapeBibtex(a.literal)}}`
    : [a.family, a.given].filter((v): v is string => !!v).map(escapeBibtex).join(', ');

export function toBibtex(papers: Paper[]): string {
  const used = new Set<string>();
  return papers
    .map((p) => {
      const base = baseKey(p);
      let key = base;
      for (let i = 0; used.has(key); i++) key = base + String.fromCharCode(97 + (i % 26)) + (i >= 26 ? i : '');
      used.add(key);

      const type = p.type === 'paper-conference' ? 'inproceedings' : p.type === 'article' ? 'misc' : 'article';
      const venue = p.type === 'paper-conference' ? 'booktitle' : p.type === 'article' ? 'howpublished' : 'journal';
      const fields: [string, string | undefined][] = [
        ['author', p.authors.length ? p.authors.map(name).join(' and ') : undefined],
        ['title', p.title ? `{${escapeBibtex(p.title)}}` : undefined],
        [venue, p.journal && escapeBibtex(p.journal)],
        ['year', p.year?.toString()],
        ['volume', p.volume && escapeBibtex(p.volume)],
        ['number', p.issue && escapeBibtex(p.issue)],
        ['pages', (p.pages ?? p.articleNumber) && escapeBibtex((p.pages ?? p.articleNumber)!).replace(/\s*[-–]+\s*/g, '--')],
        // doi and url are verbatim fields in BibTeX styles; only braces would break the file.
        ['doi', p.doi?.replace(/[{}]/g, '')],
        ['url', p.doi ? undefined : p.url.replace(/[{}\s]/g, '')],
      ];
      const body = fields.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`);
      return `@${type}{${key},\n${body.join(',\n')}\n}`;
    })
    .join('\n\n') + '\n';
}
