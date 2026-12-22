import type { RawPage } from '../types';

/**
 * Injected into the active tab with scripting.executeScript, which serializes the
 * function source. It must not reference anything outside its own body.
 */
export function extractPage(): RawPage {
  const meta: Record<string, string[]> = {};
  document.querySelectorAll('meta').forEach((el) => {
    const key = (el.getAttribute('name') || el.getAttribute('property') || '').toLowerCase();
    const value = (el.getAttribute('content') || '').trim();
    if (!key || !value) return;
    if (!Object.prototype.hasOwnProperty.call(meta, key)) meta[key] = [];
    if (meta[key]!.length < 200) meta[key]!.push(value.slice(0, 2000));
  });

  const jsonld: unknown[] = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
    const text = el.textContent || '';
    if (text.length > 500000) return;
    try {
      jsonld.push(JSON.parse(text));
    } catch {
      /* broken JSON-LD is ignored */
    }
  });

  // doi.org links near the article heading, never from a reference list.
  const headingDoiLinks: string[] = [];
  const h1 = document.querySelector('h1');
  const skip = /(^|[-_\s])(ref|refs|reference|references|bibliography|cited|citations)([-_\s]|$)|reflist|citedby/i;
  // Widen from the heading until a link turns up, stopping short of <body>. Several
  // different DOIs, or a title mismatch, later discard the result.
  let scope: Element | null = h1 ? h1.parentElement : null;
  while (scope && scope !== document.body && scope !== document.documentElement && !headingDoiLinks.length) {
    scope.querySelectorAll('a[href*="doi.org/10."]').forEach((a) => {
      let node: Element | null = a;
      while (node && node !== scope) {
        if (/^(footer|nav|aside)$/i.test(node.tagName)) return;
        const label = `${node.id} ${node.getAttribute('class') || ''} ${node.getAttribute('aria-label') || ''}`;
        if (skip.test(label)) return;
        node = node.parentElement;
      }
      headingDoiLinks.push((a as HTMLAnchorElement).href);
    });
    scope = scope.parentElement;
  }

  const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;

  return {
    url: location.href,
    canonical: canonical ? canonical.href : '',
    heading: h1 ? (h1.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 500) : '',
    contentType: document.contentType || '',
    meta,
    jsonld,
    headingDoiLinks,
  };
}
