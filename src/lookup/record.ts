import type { Author, PaperType } from '../types';
import { cleanText } from '../extract/text';

/** The fields a registry lookup can supply. */
export type LookupRecord = {
  type: PaperType;
  title: string;
  authors: Author[];
  journal?: string;
  year?: number;
  month?: number;
  day?: number;
  volume?: string;
  issue?: string;
  pages?: string;
  articleNumber?: string;
  doi?: string;
};

export function first(value: unknown): string | undefined {
  return cleanText(Array.isArray(value) ? value[0] : value) || undefined;
}

export function toAuthors(list: unknown): Author[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((a): Author[] => {
    const family = cleanText(a?.family);
    const given = cleanText(a?.given);
    if (family) return [given ? { family, given } : { family }];
    const literal = cleanText(a?.literal ?? a?.name ?? given);
    return literal ? [{ literal }] : [];
  });
}

export function toDate(...candidates: any[]): { year?: number; month?: number; day?: number } {
  for (const c of candidates) {
    const [year, month, day] = c?.['date-parts']?.[0] ?? [];
    if (Number(year)) {
      return {
        year: Number(year),
        ...(Number(month) ? { month: Number(month) } : {}),
        ...(Number(month) && Number(day) ? { day: Number(day) } : {}),
      };
    }
  }
  return {};
}

export function toType(type: unknown): PaperType {
  if (type === 'posted-content' || type === 'article' || type === 'preprint') return 'article';
  if (type === 'proceedings-article' || type === 'paper-conference') return 'paper-conference';
  return 'article-journal';
}
