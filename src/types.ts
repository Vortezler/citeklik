export type Author = { family?: string; given?: string; literal?: string };

export type PaperType = 'article-journal' | 'article' | 'paper-conference';

export type Status = 'verified' | 'page-only' | 'incomplete';

export type Paper = {
  id: string; // lowercase DOI, else hash of title+year+first author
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
  url: string;
  status: Status;
  missing: string[];
  review?: string[]; // fields to double-check, e.g. an all-caps title we re-cased
  edited: boolean;
};

export type HistoryItem = Paper & { savedAt: number };

export type StyleId =
  | 'apa'
  | 'mla'
  | 'chicago-author-date'
  | 'chicago-notes'
  | 'ieee'
  | 'harvard';

export type Settings = {
  style: StyleId;
  autoCopy: boolean;
  saveHistory: boolean;
  findFreeCopy: boolean;
  contactEmail: string; // used for Crossref/Unpaywall when the build has none
};

/** What extractPage() returns. Plain JSON. */
export type RawPage = {
  url: string;
  canonical: string;
  heading: string;
  contentType: string;
  meta: Record<string, string[]>;
  jsonld: unknown[];
  headingDoiLinks: string[];
};

export type FreeCopy = { url: string; version: 'published' | 'accepted' | 'preprint' | 'unknown' };
