const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? all;
    const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });
}

/** Strips <i>, <sub>, <jats:*>, <mml:*> and friends, decodes entities, squeezes spaces. */
export function cleanText(s: unknown): string {
  if (typeof s !== 'string') return '';
  return decodeEntities(s)
    .replace(/<\/?[a-z][a-z0-9:-]*(\s[^<>]*)?\/?>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAllCaps(s: string): boolean {
  const letters = s.match(/\p{L}/gu) ?? [];
  return letters.length > 8 && s === s.toUpperCase() && s !== s.toLowerCase();
}

export function sentenceCase(s: string): string {
  return s.toLowerCase().replace(/(^|[:.?!]\s+)(\p{L})/gu, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
}
