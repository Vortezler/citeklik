import type { Author } from '../types';

const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'da', 'di', 'la', 'le', 'du', 'dos', 'das', 'ten', 'ter', 'el', 'al']);
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
const ORGANIZATION =
  /\b(consortium|collaboration|group|committee|commission|organi[sz]ation|association|society|institute|institutes|university|college|centre|center|council|agency|ministry|department|foundation|network|team|initiative|investigators|administration|academy)\b/i;

/** "Last, First" splits on the comma; otherwise the last word (plus particles) is the family name. */
export function parseName(raw: string): Author | undefined {
  const name = raw.replace(/\s+/g, ' ').trim().replace(/;$/, '');
  if (!name) return;
  if (ORGANIZATION.test(name)) return { literal: name };

  if (name.includes(',')) {
    const [family, ...rest] = name.split(',').map((p) => p.trim()).filter(Boolean);
    if (!family) return;
    return rest.length ? { family, given: rest.join(', ') } : { family };
  }

  const words = name.split(' ');
  let suffix = '';
  if (words.length > 2 && SUFFIX.test(words[words.length - 1]!)) suffix = words.pop()!;
  if (words.length === 1) return { literal: name };

  let start = words.length - 1;
  while (start > 1 && PARTICLES.has(words[start - 1]!.toLowerCase())) start--;
  const given = words.slice(0, start).join(' ') + (suffix ? `, ${suffix}` : '');
  return { family: words.slice(start).join(' '), given };
}

/** PubMed-style "Kucsko G;Maurer PC;" lists. */
export function parseAuthorList(raw: string): Author[] {
  return raw
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const initials = part.match(/^([^,]+) ([A-Z]{1,3})$/);
      if (initials) return { family: initials[1]!, given: initials[2]!.split('').join('. ') + '.' };
      return parseName(part);
    })
    .filter((a): a is Author => !!a);
}

export function authorToLine(a: Author): string {
  if (a.literal) return a.literal;
  return a.given ? `${a.family ?? ''}, ${a.given}` : (a.family ?? '');
}

export function authorDisplay(a: Author): string {
  return a.literal ?? [a.given, a.family].filter(Boolean).join(' ');
}

/** Text typed into the authors box: one author per line. */
export function linesToAuthors(text: string): Author[] {
  return text.split('\n').map(parseName).filter((a): a is Author => !!a);
}
