import { useState } from 'preact/hooks';
import { authorToLine, linesToAuthors } from '../extract/names';
import { cleanDoi } from '../extract/doi';
import type { Paper } from '../types';

type Props = { paper: Paper; onChange: (patch: Partial<Paper>) => void };

export function EditFields({ paper, onChange }: Props) {
  // The raw text is kept locally so typing is never reformatted under the cursor.
  const [authors, setAuthors] = useState(() => paper.authors.map(authorToLine).join('\n'));
  const [doi, setDoi] = useState(paper.doi ?? '');
  const [year, setYear] = useState(paper.year ? String(paper.year) : '');

  const text = (label: string, key: 'title' | 'journal' | 'volume' | 'issue' | 'pages') => (
    <label class="field">
      {label}
      <input type="text" name={key} value={paper[key] ?? ''} onInput={(e) => onChange({ [key]: e.currentTarget.value || (key === 'title' ? '' : undefined) })} />
    </label>
  );

  return (
    <div class="panel">
      {text('Title', 'title')}
      <label class="field">
        Authors, one per line: Family, Given
        <textarea
          name="authors"
          rows={Math.min(6, Math.max(2, authors.split('\n').length))}
          value={authors}
          onInput={(e) => {
            setAuthors(e.currentTarget.value);
            onChange({ authors: linesToAuthors(e.currentTarget.value) });
          }}
        />
      </label>
      {text('Journal', 'journal')}
      <div class="grid3">
        <label class="field">
          Year
          <input
            type="text"
            name="year"
            inputMode="numeric"
            maxLength={4}
            value={year}
            onInput={(e) => {
              setYear(e.currentTarget.value);
              const n = /^\d{4}$/.test(e.currentTarget.value) ? Number(e.currentTarget.value) : undefined;
              onChange({ year: n, month: undefined, day: undefined });
            }}
          />
        </label>
        {text('Volume', 'volume')}
        {text('Issue', 'issue')}
      </div>
      {text('Pages', 'pages')}
      <label class="field">
        DOI
        <input
          type="text"
          name="doi"
          value={doi}
          onInput={(e) => {
            setDoi(e.currentTarget.value);
            onChange({ doi: cleanDoi(e.currentTarget.value) });
          }}
        />
      </label>
      {doi && !cleanDoi(doi) && <p class="error">That is not a DOI yet, so it is left out of the citation.</p>}
    </div>
  );
}
