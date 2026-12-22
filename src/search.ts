const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** True if the words differ by at most one insert, delete, swap or substitution. */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: number, y: number) => a.slice(x) === b.slice(y);
  return rest(i + 1, i + 1) || rest(i + 1, i) || rest(i, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(i + 2, i + 2));
}

/** Every term must appear; longer terms forgive one typo. */
export function matches(haystack: string, query: string): boolean {
  const text = plain(haystack);
  const words = text.split(/[^\p{L}\p{N}]+/u);
  return plain(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => text.includes(term) || (term.length >= 5 && words.some((w) => nearly(term, w) || nearly(term, w.slice(0, term.length)))));
}
