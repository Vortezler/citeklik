// End-to-end in headless Chromium: real extension build, real injected extractor,
// mocked registries. The clipboard is stubbed so the desktop clipboard is never touched.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3-e2e');
const shots = resolve('screenshots');
await mkdir(shots, { recursive: true });

const TITLE = 'Nanometre-scale thermometry in a living cell';
const APA = 'Kucsko, G., Maurer, P. C., Yao, N. Y., Kubo, M., Noh, H. J., Lo, P. K., Park, H., & Lukin, M. D. (2013). Nanometre-scale thermometry in a living cell. Nature, 500(7460), 54–58. https://doi.org/10.1038/nature12373';
const names = [['Kucsko', 'G.'], ['Maurer', 'P. C.'], ['Yao', 'N. Y.'], ['Kubo', 'M.'], ['Noh', 'H. J.'], ['Lo', 'P. K.'], ['Park', 'H.'], ['Lukin', 'M. D.']];
const message = {
  type: 'journal-article', title: [TITLE], 'container-title': ['Nature'], author: names.map(([family, given]) => ({ family, given })),
  'published-print': { 'date-parts': [[2013, 8]] }, volume: '500', issue: '7460', page: '54-58', DOI: '10.1038/nature12373',
};

const meta = (m) => Object.entries(m).map(([k, v]) => `<meta name="${k}" content="${v}">`).join('');
const html = (head, body) => `<!doctype html><meta charset="utf-8">${head}<body>${body}</body>`;
const PAGES = {
  '/article': html(meta({ citation_title: TITLE, citation_doi: '10.1038/nature12373', citation_author: 'Kucsko, G.', citation_journal_title: 'Nature', citation_publication_date: '2013/08/01' }), `<h1>${TITLE}</h1>`),
  '/incomplete': html(meta({ citation_title: 'A lonely invented title' }), '<h1>A lonely invented title</h1>'),
  '/mismatch': html(meta({ citation_title: 'Completely unrelated invented subject', citation_doi: '10.1038/nature12373', citation_author: 'Vale, Rin', citation_journal_title: 'Pretend Journal', citation_publication_date: '2020' }), '<h1>x</h1>'),
  '/news': html('<meta property="og:title" content="Town news">', '<h1>Town news</h1>'),
};
const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(PAGES[req.url] ?? '');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = await mkdtemp(join(tmpdir(), 'citeklik-e2e-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const errors = [];
let api = { mode: 'ok', delay: 0 };
await context.route('https://api.crossref.org/**', async (route) => {
  if (api.mode === 'down') return route.abort();
  await new Promise((r) => setTimeout(r, api.delay));
  return route.fulfill({ json: { message }, headers: { 'access-control-allow-origin': '*' } });
});
await context.route('https://api.unpaywall.org/**', (route) =>
  route.fulfill({ json: { best_oa_location: { url: 'https://repo.example/paper', version: 'acceptedVersion' } }, headers: { 'access-control-allow-origin': '*' } }));
await context.addInitScript(() => {
  if (location.protocol !== 'chrome-extension:') return;
  window.__clip = [];
  navigator.clipboard.write = async ([item]) => {
    const read = async (t) => (await item.getType(t)).text();
    window.__clip.push({ text: await read('text/plain'), html: await read('text/html') });
  };
  navigator.clipboard.writeText = async (text) => void window.__clip.push({ text });
});

try {
  const admin = await context.newPage();
  await admin.goto('chrome://extensions');
  const info = await admin.evaluate(() => chrome.developerPrivate.getExtensionsInfo());
  const ext = info.find((e) => e.name === 'CiteKlik');
  assert.ok(ext, 'extension loaded');
  assert.deepEqual(ext.manifestErrors, [], 'no manifest errors');
  const root = `chrome-extension://${ext.id}`;

  const article = await context.newPage();
  const popup = await context.newPage();
  popup.on('pageerror', (e) => errors.push(e.message));
  popup.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await popup.setViewportSize({ width: 380, height: 700 });
  await popup.goto(`${root}/saved.html`);
  await popup.evaluate(() => chrome.storage.local.set({ settings: { contactEmail: 'e2e@test.invalid' } }));

  async function open(path) {
    await article.goto(base + path);
    await popup.goto(`${root}/saved.html`);
    const tabId = await popup.evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url === url).id, base + path);
    await popup.goto(`${root}/popup.html?tabId=${tabId}`);
  }
  const clips = () => popup.evaluate(() => window.__clip);
  const primary = popup.locator('.cite button.primary');
  const badge = popup.locator('.badge');
  const step = (name) => console.log('ok -', name);

  await open('/article');
  await badge.getByText('Verified').waitFor();
  await primary.getByText('Copied').waitFor();
  assert.equal((await clips()).length, 1);
  assert.equal((await clips())[0].text, APA);
  assert.match((await clips())[0].html, /<i>Nature<\/i>/);
  assert.equal(await popup.locator('.citation').innerText(), APA);
  await popup.getByRole('link', { name: /Free legal copy \(accepted manuscript\)/ }).waitFor();
  step('one-click: verified, auto-copied once, free copy shown');
  const height = await popup.evaluate(() => document.querySelector('.shell').getBoundingClientRect().height);
  assert.ok(height <= 600, `popup fits Chrome's 600px cap (${height})`);
  await popup.screenshot({ path: join(shots, 'popup.png') , clip: { x: 0, y: 0, width: 380, height: Math.ceil(height) } });
  await popup.emulateMedia({ colorScheme: 'dark' });
  await popup.waitForTimeout(500); // let the colour transition finish
  await popup.screenshot({ path: join(shots, 'popup-dark.png'), clip: { x: 0, y: 0, width: 380, height: Math.ceil(height) } });
  await popup.emulateMedia({ colorScheme: 'light' });

  for (const [id, start] of [['mla', /^Kucsko, G\., et al\./], ['chicago-author-date', /^Kucsko, G\., P\. C\. Maurer/], ['chicago-notes', /^Kucsko, G\./], ['harvard', /^Kucsko, G\. et al\. \(2013\) ‘/], ['ieee', /^\[1\] G\. Kucsko/]]) {
    const before = (await clips()).length;
    await popup.locator('.shell > label select').selectOption(id);
    await popup.waitForFunction((n) => window.__clip.length > n, before);
    assert.match((await clips()).at(-1).text, start, id);
  }
  await popup.getByText('Match this number to your reference list').waitFor();
  step('all six styles reformat and copy');
  await popup.locator('.shell > label select').selectOption('apa');
  await popup.waitForFunction((t) => window.__clip.at(-1).text === t, APA);

  await popup.getByRole('button', { name: 'Copy DOI' }).click();
  assert.equal((await clips()).at(-1).text, '10.1038/nature12373');
  step('DOI copy button');

  await popup.getByRole('button', { name: /Edit details/ }).click();
  await popup.locator('input[name=title]').fill('A corrected title');
  await popup.locator('.citation').getByText('A corrected title').waitFor();
  await popup.locator('.badge').getByText('Edited by you').waitFor();
  await popup.waitForTimeout(500);
  await popup.screenshot({ path: join(shots, 'popup-edit.png'), fullPage: true });
  await open('/article');
  await popup.locator('.citation').getByText('A corrected title').waitFor();
  step('edits update live and survive reopening');

  await open('/incomplete');
  await badge.getByText(/missing authors, year, journal/).waitFor();
  await popup.locator('input[name=title]').waitFor({ state: 'visible' });
  assert.equal((await clips()).length, 0);
  step('incomplete: not copied, editor open');

  await open('/mismatch');
  await badge.getByText(/From page only/).waitFor();
  assert.match(await popup.locator('.citation').innerText(), /Completely unrelated/);
  assert.doesNotMatch(await popup.locator('.citation').innerText(), /nature12373/);
  step('wrong DOI rejected by title check');

  await open('/news');
  await popup.getByText('No article found on this page').waitFor();
  await popup.locator('input[name=manualDoi]').fill('https://doi.org/10.1038/nature12373');
  await popup.getByRole('button', { name: 'Look up' }).click();
  await primary.getByText('Copied').waitFor();
  step('not an article: manual DOI works');

  await popup.evaluate(() => chrome.storage.local.remove('history'));
  api = { mode: 'down', delay: 0 };
  await open('/article');
  await badge.getByText('Lookup failed, not verified').waitFor();
  await primary.getByText('Copied').waitFor();
  step('registry unreachable: page data, labelled unverified');

  await popup.evaluate(() => chrome.storage.local.remove('history'));
  api = { mode: 'ok', delay: 3500 };
  await open('/article');
  await primary.getByText('Updated, copy again').waitFor({ timeout: 8000 });
  assert.equal((await clips()).length, 1, 'clipboard not silently replaced');
  step('slow lookup: early copy, then asks to copy again');
  api = { mode: 'ok', delay: 0 };

  await popup.goto(`${root}/saved.html`);
  await popup.setViewportSize({ width: 900, height: 700 });
  await popup.getByRole('heading', { name: TITLE }).waitFor();
  assert.ok((await popup.locator('.item').count()) >= 1);
  await popup.locator('input[name=search]').fill('thermometery');
  assert.ok((await popup.locator('.item').count()) >= 1, 'typo-tolerant search');
  await popup.locator('input[name=search]').fill('');
  await popup.getByRole('button', { name: /Copy bibliography/ }).click();
  await popup.getByRole('status').getByText(/Copied \d+ entr/).waitFor();
  for (const [button, pattern] of [['.txt', /Kucsko/], ['.bib', /@article\{kucsko2013nanometre/], ['.ris', /^TY {2}- JOUR/]]) {
    const [download] = await Promise.all([popup.waitForEvent('download'), popup.getByRole('button', { name: button }).click()]);
    assert.match(await readFile(await download.path(), 'utf8'), pattern, button);
  }
  await popup.screenshot({ path: join(shots, 'history.png') });
  await popup.setViewportSize({ width: 360, height: 700 });
  assert.ok(await popup.evaluate(() => document.documentElement.scrollWidth <= 360), 'no sideways scroll at 360px');
  await popup.getByRole('button', { name: /Clear all/ }).click();
  await popup.getByRole('button', { name: /Delete all/ }).click();
  await popup.getByText('No papers yet').waitFor();
  step('history: search, copy, .txt/.bib/.ris, clear with confirm');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('E2E passed');
} finally {
  await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
