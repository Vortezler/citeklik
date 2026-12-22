import CSL from 'citeproc';
import enGB from '../../assets/csl/locales-en-GB.xml?raw';
import enUS from '../../assets/csl/locales-en-US.xml?raw';
import type { Paper, StyleId } from '../types';
import { sanitize } from './sanitize';
import { styleDef } from './styles';

export type Formatted = {
  /** Bibliography entries in the order the style wants them. */
  entries: { html: string; text: string }[];
  html: string;
  text: string;
  /** In-text citation or footnote for the first paper. */
  short: { html: string; text: string };
};

export function toCsl(p: Paper, id: string) {
  const preprint = p.type === 'article';
  const date = p.year ? [p.year, ...(p.month ? [p.month, ...(p.day ? [p.day] : [])] : [])] : undefined;
  return {
    id,
    type: p.type,
    title: p.title || undefined,
    author: p.authors.length ? p.authors.map((a) => ({ ...a })) : undefined,
    'container-title': preprint ? undefined : p.journal,
    publisher: preprint ? p.journal : undefined,
    genre: preprint ? 'Preprint' : undefined,
    issued: date ? { 'date-parts': [date] } : undefined,
    volume: p.volume,
    issue: p.issue,
    page: p.pages ?? p.articleNumber,
    DOI: p.doi,
    URL: p.doi ? undefined : p.url || undefined,
  };
}

const xml = new Map<StyleId, Promise<string>>();

export async function format(papers: Paper[], styleId: StyleId): Promise<Formatted> {
  const style = styleDef(styleId);
  if (!xml.has(style.id)) xml.set(style.id, style.load().then((m) => m.default));
  const csl = await xml.get(style.id)!;

  // Ids are positional so two entries can never collide inside citeproc.
  const items = new Map(papers.map((p, i) => [`p${i}`, toCsl(p, `p${i}`)]));
  const engine = new CSL.Engine(
    {
      retrieveLocale: () => (style.locale === 'en-GB' ? enGB : enUS),
      retrieveItem: (id: string) => items.get(id)!,
    },
    csl,
    style.locale,
    true,
  );
  engine.setOutputFormat('html');
  engine.updateItems([...items.keys()]);

  const bibliography = engine.makeBibliography();
  const entries = bibliography ? bibliography[1].map(sanitize) : [];
  const short = items.size ? sanitize(engine.makeCitationCluster([{ id: 'p0' }])) : { html: '', text: '' };

  return {
    entries,
    html: entries.map((e) => `<p>${e.html}</p>`).join(''),
    text: entries.map((e) => e.text).join('\n'),
    short,
  };
}
