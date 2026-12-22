const KEEP = new Set(['I', 'EM', 'B', 'STRONG', 'SUP', 'SUB', 'SPAN']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT']);

function copy(source: Node, target: Node, doc: Document) {
  source.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      target.appendChild(doc.createTextNode(child.textContent ?? ''));
      return;
    }
    if (child.nodeType !== 1) return;
    const tag = (child as Element).tagName.toUpperCase();
    if (DROP.has(tag)) return;
    if (KEEP.has(tag)) {
      const clean = doc.createElement(tag.toLowerCase()); // no attributes are ever copied
      copy(child, clean, doc);
      target.appendChild(clean);
    } else {
      copy(child, target, doc); // unwrap, keep the text
    }
  });
}

/** citeproc output in, inline-only markup out. */
export function sanitize(html: string): { html: string; text: string } {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  // IEEE puts "[1]" and the reference in separate blocks: join them with a space.
  parsed.querySelectorAll('div').forEach((div) => div.after(parsed.createTextNode(' ')));
  const out = parsed.createElement('div');
  copy(parsed.body, out, parsed);
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
  return { html: tidy(out.innerHTML), text: tidy(out.textContent ?? '') };
}
