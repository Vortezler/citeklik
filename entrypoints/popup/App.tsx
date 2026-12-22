import { useEffect, useRef, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { format, type Formatted } from '../../src/cite/engine';
import { styleDef } from '../../src/cite/styles';
import { copy } from '../../src/clipboard';
import { cleanDoi, doiFromUrl } from '../../src/extract/doi';
import { extractPage } from '../../src/extract/extractPage';
import { fromMeta, type PageData } from '../../src/extract/fromMeta';
import { authorDisplay } from '../../src/extract/names';
import { finalize, merge, paperId } from '../../src/lookup/merge';
import { lookupDoi, resolvePaper } from '../../src/lookup/resolve';
import { unpaywall } from '../../src/lookup/unpaywall';
import { listHistory, savePaper } from '../../src/store/history';
import { contactEmail, DEFAULTS, getSettings, saveSettings } from '../../src/store/settings';
import type { FreeCopy, Paper, RawPage, Settings } from '../../src/types';
import { CopyButton } from '../../src/ui/CopyButton';
import { EditFields } from '../../src/ui/EditFields';
import { Icon } from '../../src/ui/icons';
import { StatusBadge, type LookupState } from '../../src/ui/StatusBadge';
import { StylePicker } from '../../src/ui/StylePicker';

/** Auto-copy uses page data if the lookup takes longer than this. */
const EARLY_COPY_MS = 2500;

type NoPaper = 'not-article' | 'restricted' | 'pdf';
type CopyState = 'idle' | 'copied' | 'failed' | 'stale';

const EMPTY_STATE: Record<NoPaper, [string, string]> = {
  'not-article': ['No article found on this page', 'Open a journal article page, or paste its DOI below.'],
  restricted: ['This page cannot be read', 'Browser pages, extension stores and some viewers are off limits. You can paste a DOI below.'],
  pdf: ['This is a PDF', 'Open the article’s main page and click again, or paste the DOI below.'],
};

const FREE_LABEL: Record<FreeCopy['version'], string> = {
  published: 'published version',
  accepted: 'accepted manuscript',
  preprint: 'preprint',
  unknown: 'open access',
};

async function activeTab() {
  // The e2e build can point the popup at another tab; release builds cannot.
  if (import.meta.env.MODE === 'e2e') {
    const id = Number(new URLSearchParams(location.search).get('tabId'));
    if (id) return browser.tabs.get(id);
  }
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function pageFromDoi(doi: string, url: string): PageData {
  return { isArticle: true, found: { doi, source: 'url' }, url, matchTitle: '', title: '', authors: [] };
}

export function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [paper, setPaper] = useState<Paper>();
  const [none, setNone] = useState<NoPaper>();
  const [lookup, setLookup] = useState<LookupState>('checking');
  const [formatted, setFormatted] = useState<Formatted>();
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [free, setFree] = useState<FreeCopy>();
  const [panel, setPanel] = useState<'edit' | 'settings'>();
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // remounts the editor when a new paper arrives

  const pendingCopy = useRef(false);
  const autoCopied = useRef(false);
  const copiedText = useRef<string | undefined>(undefined);
  const sequence = useRef(0);
  const tabInfo = useRef({ url: '', incognito: false });
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const current = useRef<Paper | undefined>(undefined);
  const settingsRef = useRef(DEFAULTS);
  settingsRef.current = settings;
  current.current = paper;

  function persist(next: Paper, previousId?: string) {
    const { saveHistory } = settingsRef.current;
    if (!saveHistory || tabInfo.current.incognito || !next.title) return;
    saveQueue.current = saveQueue.current.then(() => savePaper(next, previousId)).catch(() => {});
  }

  /** Put a paper on screen; `final` means the lookup is over. */
  function show(next: Paper, final: boolean, active: Settings) {
    if (active.autoCopy && !autoCopied.current && next.status !== 'incomplete') {
      pendingCopy.current = true;
    }
    current.current = next;
    setPaper(next);
    setNone(undefined);
    setVersion((v) => v + 1);
    if (final && next.status === 'incomplete') setPanel('edit');
  }

  /** A hand-edited history entry beats fresh lookup data. */
  async function withSavedEdits(next: Paper): Promise<Paper> {
    const saved = (await listHistory()).find((i) => i.id === next.id);
    if (!saved?.edited) return next;
    const { savedAt: _, ...rest } = saved;
    return rest;
  }

  async function findFree(doi: string | undefined, active: Settings) {
    setFree(undefined);
    if (doi && active.findFreeCopy) setFree(await unpaywall(doi, contactEmail(active)));
  }

  async function run() {
    const active = await getSettings();
    setSettings(active);
    settingsRef.current = active;

    const tab = await activeTab();
    const url = tab?.url ?? '';
    tabInfo.current = { url, incognito: !!tab?.incognito };
    const looksPdf = /\.pdf($|[?#])|\/(pdf|epdf)\//i.test(url);

    let raw: RawPage | undefined;
    try {
      const [injected] = await browser.scripting.executeScript({ target: { tabId: tab!.id! }, func: extractPage });
      raw = injected?.result as RawPage | undefined;
    } catch {
      raw = undefined;
    }

    let page: PageData;
    if (!raw || raw.contentType === 'application/pdf') {
      const isPdf = raw?.contentType === 'application/pdf' || looksPdf;
      const doi = isPdf ? doiFromUrl(url) : undefined;
      if (!doi) return setNone(isPdf ? 'pdf' : 'restricted');
      page = pageFromDoi(doi, url);
    } else {
      page = fromMeta(raw);
      if (!page.isArticle) return setNone(looksPdf ? 'pdf' : 'not-article');
    }

    const email = contactEmail(active);
    if (page.found) void findFree(page.found.doi, active);

    let settled = false;
    const early = setTimeout(() => {
      const fallback = merge(page);
      if (!settled && fallback.title) show(fallback, false, active);
    }, EARLY_COPY_MS);

    const result = await resolvePaper(page, email);
    settled = true;
    clearTimeout(early);
    setLookup(result.offline ? (navigator.onLine ? 'failed' : 'offline') : 'done');

    // Fields the user already started editing are not overwritten by a late lookup.
    if (current.current?.edited) return;
    if (!result.paper.title && !result.paper.authors.length) {
      // A DOI we could not look up is still worth offering for a retry.
      if (result.offline && page.found) {
        setManual(page.found.doi);
        setManualError('Lookup failed. Check your connection and try again.');
      }
      return setNone('not-article');
    }
    const next = await withSavedEdits(result.paper);
    show(next, true, active);
    if (!next.doi) setFree(undefined);
    persist(next);
  }

  useEffect(() => {
    void run().catch(() => setNone('restricted'));
  }, []);

  async function writeClipboard(f: Formatted) {
    const ok = await copy(f.text, f.html);
    if (ok) {
      autoCopied.current = true;
      copiedText.current = f.text;
    }
    setCopyState(ok ? 'copied' : 'failed');
  }

  // Reformat whenever the paper or style changes, then copy if a copy is owed.
  useEffect(() => {
    if (!paper) return;
    const mine = ++sequence.current;
    void format([paper], settings.style).then((f) => {
      if (mine !== sequence.current) return;
      setFormatted(f);
      if (pendingCopy.current) {
        pendingCopy.current = false;
        void writeClipboard(f);
      } else if (copiedText.current !== undefined) {
        setCopyState(f.text === copiedText.current ? 'copied' : 'stale');
      }
    });
  }, [paper, settings.style]);

  function updateSettings(patch: Partial<Settings>) {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    // Choosing a style is a request for that citation, so copy it.
    if (patch.style && current.current && current.current.status !== 'incomplete') pendingCopy.current = true;
    setSettings(next);
    void saveSettings(next);
  }

  function edit(patch: Partial<Paper>) {
    const before = current.current;
    if (!before) return;
    const changed = { ...before, ...patch, edited: true, review: [] };
    changed.id = changed.doi || before.doi ? paperId(changed) : before.id;
    const next = finalize(changed, false);
    current.current = next;
    setPaper(next);
    persist(next, before.id);
  }

  async function lookUpManual(event: Event) {
    event.preventDefault();
    const doi = cleanDoi(manual);
    if (!doi) return setManualError('That does not look like a DOI. It starts with “10.”');
    setBusy(true);
    setManualError('');
    const active = settingsRef.current;
    const res = await lookupDoi(doi, contactEmail(active));
    setBusy(false);
    if (res.kind !== 'ok') {
      return setManualError(res.kind === 'not-found' ? 'No record found for that DOI.' : 'Lookup failed. Check your connection and try again.');
    }
    setLookup('done');
    const next = await withSavedEdits(merge(pageFromDoi(doi, `https://doi.org/${doi}`), res.data));
    autoCopied.current = false;
    show(next, true, active);
    persist(next);
    void findFree(next.doi, active);
  }

  const style = styleDef(settings.style);
  const authors = paper?.authors.map(authorDisplay).join(', ') ?? '';
  const copiedElsewhere = () => {
    copiedText.current = undefined;
    setCopyState('idle');
  };

  return (
    <main class="shell">
      <header class="top">
        <h1 class="brand">CiteKlik</h1>
        <nav>
          <button type="button" class="ghost" onClick={() => browser.tabs.create({ url: browser.runtime.getURL('/saved.html') })}>
            <Icon name="history" /> History
          </button>
          <button type="button" class="ghost" aria-expanded={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? undefined : 'settings')}>
            <Icon name="settings" /> Settings
          </button>
        </nav>
      </header>

      <div class={`fold ${panel === 'settings' ? 'open' : ''}`}>
        <div>
          <div class="panel">
            <StylePicker label="Default style" value={settings.style} onChange={(s) => updateSettings({ style: s })} />
            {(
              [
                ['autoCopy', 'Copy the citation automatically'],
                ['saveHistory', 'Save papers to history'],
                ['findFreeCopy', 'Look for a free legal copy'],
              ] as const
            ).map(([key, label]) => (
              <label class="check" key={key}>
                <input type="checkbox" name={key} checked={settings[key]} onChange={(e) => updateSettings({ [key]: e.currentTarget.checked })} />
                {label}
              </label>
            ))}
            <label class="field">
              Contact email for free-copy lookup
              <input type="email" name="contactEmail" autocomplete="email" placeholder={import.meta.env.WXT_CONTACT_EMAIL ? 'Using the built-in address' : 'you@school.edu'} value={settings.contactEmail} onChange={(e) => updateSettings({ contactEmail: e.currentTarget.value.trim() })} />
            </label>
            <p class="hint">Unpaywall requires an email with each request. It is sent only to Unpaywall and Crossref, and stored only on this device.</p>
          </div>
        </div>
      </div>

      {!none && <StylePicker label="Style" value={settings.style} onChange={(s) => updateSettings({ style: s })} />}

      {!paper && !none && (
        <div class="empty" aria-busy="true" aria-label="Reading the page">
          <div class="bone" style={{ height: 40 }} />
          <div class="bone" style={{ height: 150 }} />
          <div class="bone" style={{ height: 76 }} />
          <div class="bone" style={{ height: 24 }} />
        </div>
      )}

      {none && (
        <section class="empty enter">
          <h2>{EMPTY_STATE[none][0]}</h2>
          <p class="hint">{EMPTY_STATE[none][1]}</p>
          <form class="doi-box" onSubmit={lookUpManual}>
            <input type="text" name="manualDoi" aria-label="DOI" placeholder="10.1038/nature12373" value={manual} onInput={(e) => setManual(e.currentTarget.value)} />
            <button type="submit" class="primary" disabled={busy || !manual}>
              {busy ? 'Looking…' : 'Look up'}
            </button>
          </form>
          {manualError && (
            <p class="error" role="alert">
              {manualError}
            </p>
          )}
        </section>
      )}

      {paper && !none && (
        <>
          <section class="paper-head enter">
            <h2 title={paper.title}>{paper.title || 'Untitled'}</h2>
            <p>{[paper.journal, paper.year].filter(Boolean).join(' · ')}</p>
          </section>

          <section class="cite enter" aria-label="Citation">
            {/* Sanitized citeproc output, parsed back into elements: no raw page HTML reaches here. */}
            <Markup class="citation" html={formatted?.html ?? ''} />
            <button type="button" class="primary wide" disabled={!formatted} onClick={() => formatted && writeClipboard(formatted)}>
              <Icon key={copyState} name={copyState === 'copied' ? 'check' : 'copy'} draw={copyState === 'copied'} />
              {copyState === 'copied' ? 'Copied' : copyState === 'stale' ? 'Updated, copy again' : copyState === 'failed' ? 'Click to copy' : 'Copy citation'}
            </button>
            <span class="sr" aria-live="assertive">
              {copyState === 'copied' ? 'Copied' : copyState === 'stale' ? 'Citation updated, copy again' : ''}
            </span>
          </section>

          {paper.review?.length ? <p class="copy-state">Please check: {paper.review.join(', ')}.</p> : null}

          <dl class="rows">
            <div class="row">
              <dt>{style.shortLabel}</dt>
              <dd class="serif">
                <Markup html={formatted?.short.html ?? ''} />
                {settings.style === 'ieee' && <div class="hint">Match this number to your reference list</div>}
              </dd>
              <CopyButton what={`${style.shortLabel.toLowerCase()} citation`} text={formatted?.short.text ?? ''} html={formatted?.short.html} onCopied={copiedElsewhere} />
            </div>
            <div class="row">
              <dt>DOI</dt>
              <dd class="mono">{paper.doi ?? 'Not found'}</dd>
              <CopyButton what="DOI" text={paper.doi ?? ''} onCopied={copiedElsewhere} />
            </div>
            <div class="row">
              <dt>Authors</dt>
              <dd title={authors}>{authors || 'Not found'}</dd>
              <CopyButton what="authors" text={authors} onCopied={copiedElsewhere} />
            </div>
          </dl>

          {free && paper.doi && (
            <a class="button enter" href={free.url} target="_blank" rel="noopener noreferrer">
              <Icon name="open" /> Free legal copy ({FREE_LABEL[free.version]})
            </a>
          )}
          {!free && paper.doi && settings.findFreeCopy && !contactEmail(settings) && (
            <p class="hint">Add a contact email in Settings to check for a free legal copy.</p>
          )}

          <footer class="foot">
            <StatusBadge paper={paper} lookup={lookup} />
            <button type="button" class="small" aria-expanded={panel === 'edit'} onClick={() => setPanel(panel === 'edit' ? undefined : 'edit')}>
              <Icon name="edit" /> Edit details
            </button>
          </footer>

          <div class={`fold ${panel === 'edit' ? 'open' : ''}`}>
            <div>
              <EditFields key={version} paper={paper} onChange={edit} />
            </div>
          </div>
        </>
      )}
    </main>
  );
}

/** Renders already-sanitized inline markup by rebuilding it as DOM nodes (no innerHTML). */
function Markup({ html, class: className }: { html: string; class?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    ref.current?.replaceChildren(...Array.from(parsed.body.childNodes, (n) => document.importNode(n, true)));
  }, [html]);
  return <div class={className} ref={ref} />;
}
