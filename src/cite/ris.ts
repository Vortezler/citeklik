import type { Paper } from '../types';

const line = (tag: string, value: string | number | undefined) =>
  value === undefined || value === '' ? [] : [`${tag}  - ${String(value).replace(/\s+/g, ' ').trim()}`];

const pad = (n: number) => String(n).padStart(2, '0');

export function toRis(papers: Paper[]): string {
  return papers
    .map((p) => {
      const [start, end] = (p.pages ?? p.articleNumber ?? '').split(/\s*[-–]+\s*/);
      return [
        ...line('TY', p.type === 'paper-conference' ? 'CPAPER' : p.type === 'article' ? 'UNPB' : 'JOUR'),
        ...p.authors.flatMap((a) => line('AU', a.literal ?? [a.family, a.given].filter(Boolean).join(', '))),
        ...line('TI', p.title),
        ...line('T2', p.journal),
        ...line('PY', p.year),
        ...line('DA', p.year && p.month ? `${p.year}/${pad(p.month)}/${p.day ? pad(p.day) : ''}` : undefined),
        ...line('VL', p.volume),
        ...line('IS', p.issue),
        ...line('SP', start),
        ...line('EP', end),
        ...line('DO', p.doi),
        ...line('UR', p.doi ? `https://doi.org/${p.doi}` : p.url),
        'ER  - ',
      ].join('\r\n');
    })
    .join('\r\n\r\n') + '\r\n';
}
