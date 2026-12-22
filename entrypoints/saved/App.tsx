import { useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { toBibtex } from '../../src/cite/bibtex';
import { format } from '../../src/cite/engine';
import { toRis } from '../../src/cite/ris';
import { copy } from '../../src/clipboard';
import { authorDisplay } from '../../src/extract/names';
import { matches } from '../../src/search';
import { clearHistory, listHistory, removeItems } from '../../src/store/history';
import { DEFAULTS, getSettings, saveSettings } from '../../src/store/settings';
import type { HistoryItem, Settings } from '../../src/types';
import { Icon } from '../../src/ui/icons';
import { StylePicker } from '../../src/ui/StylePicker';

const byline = (i: HistoryItem) => {
  const names = i.authors.slice(0, 3).map(authorDisplay).join(', ');
  return [i.authors.length > 3 ? `${names} and ${i.authors.length - 3} more` : names, i.journal, i.year].filter(Boolean).join(' · ');
};

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const [items, setItems] = useState<HistoryItem[]>();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [leaving, setLeaving] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void listHistory().then(setItems);
    void getSettings().then(setSettings);
    // The popup may add papers while this tab is open.
    const onChange = () => void listHistory().then(setItems);
    browser.storage.onChanged.addListener(onChange);
    return () => browser.storage.onChanged.removeListener(onChange);
  }, []);

  if (!items) return <main class="library" aria-busy="true"><div class="bone" style={{ height: 240 }} /></main>;

  const shown = items.filter((i) => matches([i.title, i.journal, i.year, i.doi, ...i.authors.map(authorDisplay)].join(' '), query));
  const picked = items.filter((i) => selected.has(i.id));
  const target = picked.length ? picked : shown;

  const say = (text: string) => setMessage(text);

  async function copyBibliography(list: HistoryItem[]) {
    const f = await format(list, settings.style);
    say((await copy(f.text, f.html)) ? `Copied ${list.length} ${list.length === 1 ? 'entry' : 'entries'}.` : 'Copy failed.');
  }

  async function remove(id: string) {
    setLeaving(id);
    await new Promise((r) => setTimeout(r, 320));
    setItems(await removeItems([id]));
    setSelected((s) => new Set([...s].filter((x) => x !== id)));
    setLeaving(undefined);
    say('Deleted.');
  }

  return (
    <main class="library">
      <header class="top">
        <h1>History</h1>
        <span class="hint">{items.length} of 500 saved on this device</span>
      </header>

      <div class="filters">
        <label class="field">
          Search title, author, journal or DOI
          <input type="search" name="search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        <StylePicker
          label="Style"
          value={settings.style}
          onChange={(style) => {
            const next = { ...settings, style };
            setSettings(next);
            void saveSettings(next);
          }}
        />
      </div>

      <div class="actions">
        <label class="check">
          <input
            type="checkbox"
            name="selectAll"
            checked={shown.length > 0 && shown.every((i) => selected.has(i.id))}
            onChange={(e) => setSelected(e.currentTarget.checked ? new Set(shown.map((i) => i.id)) : new Set())}
          />
          {picked.length ? `${picked.length} selected` : `Select all (${shown.length} shown)`}
        </label>
        <button type="button" class="primary" disabled={!target.length} onClick={() => copyBibliography(target)}>
          <Icon name="copy" /> Copy bibliography ({target.length})
        </button>
        <button type="button" disabled={!target.length} onClick={async () => download('bibliography.txt', (await format(target, settings.style)).text + '\n', 'text/plain')}>
          <Icon name="download" /> .txt
        </button>
        <button type="button" disabled={!target.length} onClick={() => download('bibliography.bib', toBibtex(target), 'application/x-bibtex')}>
          <Icon name="download" /> .bib
        </button>
        <button type="button" disabled={!target.length} onClick={() => download('bibliography.ris', toRis(target), 'application/x-research-info-systems')}>
          <Icon name="download" /> .ris
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              class="danger"
              onClick={async () => {
                await clearHistory();
                setItems([]);
                setSelected(new Set());
                setConfirming(false);
                say('History cleared.');
              }}
            >
              Delete all {items.length}
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </>
        ) : (
          <button type="button" class="danger" disabled={!items.length} onClick={() => setConfirming(true)}>
            <Icon name="trash" /> Clear all
          </button>
        )}
      </div>

      <p class="hint" role="status">{message}</p>

      {!shown.length && (
        <div class="empty">
          <h2>{items.length ? 'Nothing matches that search' : 'No papers yet'}</h2>
          <p class="hint">{items.length ? 'Try fewer or different words.' : 'Click the CiteKlik button on a journal article and it will show up here.'}</p>
        </div>
      )}

      <ul class="items">
        {shown.map((item) => (
          <li class={`item ${leaving === item.id ? 'leaving' : ''}`} key={item.id}>
            <div>
              <article class="entry">
                <input
                  type="checkbox"
                  aria-label={`Select ${item.title}`}
                  checked={selected.has(item.id)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.currentTarget.checked) next.add(item.id);
                    else next.delete(item.id);
                    setSelected(next);
                  }}
                />
                <div>
                  <h2>{item.title}</h2>
                  <p>{byline(item)}</p>
                  {item.doi && <p>{item.doi}</p>}
                </div>
                <div class="tools">
                  <button type="button" class="small" aria-label={`Copy citation for ${item.title}`} onClick={() => copyBibliography([item])}>
                    <Icon name="copy" /> Copy
                  </button>
                  <button type="button" class="small danger" aria-label={`Delete ${item.title}`} onClick={() => remove(item.id)}>
                    <Icon name="trash" /> Delete
                  </button>
                </div>
              </article>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
