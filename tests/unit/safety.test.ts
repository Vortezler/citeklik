// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { toBibtex } from '../../src/cite/bibtex';
import { toRis } from '../../src/cite/ris';
import { sanitize } from '../../src/cite/sanitize';
import { matches } from '../../src/search';
import { nature } from './helpers';

describe('sanitizer', () => {
  it('removes scripts, handlers and links', () => {
    const out = sanitize('<div class="csl-entry"><script>bad()</script><i onclick="x()" style="a">ok</i> <a href="javascript:alert(1)">link</a><img src=x onerror=y()></div>');
    expect(out.html).toBe('<i>ok</i> link');
    expect(out.text).toBe('ok link');
  });
});

describe('exports', () => {
  it('writes BibTeX with escapes and unique keys', () => {
    const bib = toBibtex([nature, { ...nature, title: 'Nanometre 50% & more_ {x}', authors: [{ family: 'Kucsko' }] }]);
    expect(bib).toContain('@article{kucsko2013nanometre,');
    expect(bib).toContain('@article{kucsko2013nanometrea,');
    expect(bib).toContain('Nanometre 50\\% \\& more\\_ \\{x\\}');
    expect(bib).toContain('pages = {54--58}');
  });
  it('writes RIS', () => {
    const ris = toRis([nature]);
    expect(ris).toMatch(/^TY  - JOUR\r\nAU  - Kucsko, G\.\r\n/);
    expect(ris).toContain('SP  - 54\r\nEP  - 58');
    expect(ris.trimEnd().endsWith('ER  -')).toBe(true);
  });
});

describe('search', () => {
  it('forgives one typo and accents', () => {
    expect(matches('Nanometre thermometry Müller', 'thermometery muller')).toBe(true);
    expect(matches('Nanometre thermometry', 'volcano')).toBe(false);
  });
});
