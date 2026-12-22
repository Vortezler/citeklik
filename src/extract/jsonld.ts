export type LdNode = Record<string, unknown> & { '@type'?: string | string[] };

/** ScholarlyArticle / Article nodes, including ones nested in @graph or mainEntity. */
export function jsonLdArticles(blocks: unknown[]): LdNode[] {
  const out: LdNode[] = [];
  const walk = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || depth > 4) return;
    if (Array.isArray(value)) {
      value.forEach((v) => walk(v, depth + 1));
      return;
    }
    const node = value as LdNode;
    if (types(node).some((t) => t === 'ScholarlyArticle' || t === 'Article')) out.push(node);
    walk(node['@graph'], depth + 1);
    walk(node.mainEntity, depth + 1);
  };
  walk(blocks, 0);
  // ScholarlyArticle is the stronger signal, so it goes first.
  return out.sort((a, b) => Number(isScholarly(b)) - Number(isScholarly(a)));
}

function types(node: LdNode): string[] {
  return [node['@type']].flat().filter((t): t is string => typeof t === 'string');
}

export function isScholarly(node: LdNode): boolean {
  return types(node).includes('ScholarlyArticle');
}
