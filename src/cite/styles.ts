import type { StyleId } from '../types';

export type StyleDef = {
  id: StyleId;
  label: string;
  locale: 'en-US' | 'en-GB';
  shortLabel: 'In-text' | 'Footnote';
  load: () => Promise<{ default: string }>;
};

export const STYLES: StyleDef[] = [
  { id: 'apa', label: 'APA 7', locale: 'en-US', shortLabel: 'In-text', load: () => import('../../assets/csl/apa.csl?raw') },
  { id: 'mla', label: 'MLA 9', locale: 'en-US', shortLabel: 'In-text', load: () => import('../../assets/csl/modern-language-association.csl?raw') },
  { id: 'chicago-author-date', label: 'Chicago author-date (18th)', locale: 'en-US', shortLabel: 'In-text', load: () => import('../../assets/csl/chicago-author-date.csl?raw') },
  { id: 'chicago-notes', label: 'Chicago notes & bibliography (18th)', locale: 'en-US', shortLabel: 'Footnote', load: () => import('../../assets/csl/chicago-notes-bibliography.csl?raw') },
  { id: 'ieee', label: 'IEEE', locale: 'en-US', shortLabel: 'In-text', load: () => import('../../assets/csl/ieee.csl?raw') },
  { id: 'harvard', label: 'Harvard, Cite Them Right (12th)', locale: 'en-GB', shortLabel: 'In-text', load: () => import('../../assets/csl/harvard-cite-them-right.csl?raw') },
];

export function styleDef(id: StyleId): StyleDef {
  return STYLES.find((s) => s.id === id) ?? STYLES[0]!;
}
