// Real-browser check in a headless Waterfox/Firefox with a throwaway profile.
// Installs the unsigned .xpi, clicks the real toolbar button and reads the
// headless (in-memory) clipboard. Uses the live Crossref API.
//   node tests/e2e/waterfox.mjs <xpi> [--sites] [--shots <dir>]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { setPriority, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const xpi = resolve(process.argv[2]);
const shots = arg('--shots');
const binary = process.env.FIREFOX_BINARY ?? 'C:/Program Files/Waterfox/waterfox.exe';
const PORT = 28977;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SITES = [
  ['Nature', 'https://www.nature.com/articles/nature12373'],
  ['ScienceDirect', 'https://www.sciencedirect.com/science/article/pii/S0092867411001279'],
  ['Wiley', 'https://acsjournals.onlinelibrary.wiley.com/doi/10.3322/caac.21492'],
  ['Springer', 'https://link.springer.com/article/10.1007/s11263-015-0816-y'],
  ['Taylor & Francis', 'https://www.tandfonline.com/doi/abs/10.1080/01621459.1958.10501452'],
  ['SAGE', 'https://journals.sagepub.com/doi/10.1177/001316446002000104'],
  ['IEEE Xplore', 'https://ieeexplore.ieee.org/document/726791'],
  ['JSTOR', 'https://www.jstor.org/stable/2281868'],
  ['PubMed', 'https://pubmed.ncbi.nlm.nih.gov/23903748/'],
  ['PLOS', 'https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124'],
  ['arXiv', 'https://arxiv.org/abs/1706.03762'],
];

const server = createServer((_req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><meta charset="utf-8">
<meta name="citation_title" content="Nanometre-scale thermometry in a living cell">
<meta name="citation_doi" content="10.1038/nature12373"><h1>Nanometre-scale thermometry in a living cell</h1>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const profile = await mkdtemp(join(tmpdir(), 'citeklik-wf-'));
await writeFile(
  join(profile, 'user.js'),
  Object.entries({
    'marionette.port': PORT,
    'browser.shell.checkDefaultBrowser': false,
    'browser.aboutwelcome.enabled': false,
    'startup.homepage_welcome_url': 'about:blank',
    'datareporting.policy.dataSubmissionEnabled': false,
  })
    .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
    .join('\n'),
);
const child = spawn(binary, ['-headless', '-marionette', '-remote-allow-system-access', '-no-remote', '-profile', profile], { stdio: 'ignore' });
try {
  setPriority(child.pid, 10); // below normal
} catch {}

/** Minimal Marionette client: length-prefixed JSON over TCP. */
async function marionette() {
  let socket;
  for (let i = 0; i < 60 && !socket; i++) {
    await sleep(500);
    socket = await new Promise((r) => {
      const s = connect(PORT, '127.0.0.1', () => r(s));
      s.once('error', () => r(undefined));
    });
  }
  if (!socket) throw new Error('Marionette did not start');
  let buffer = Buffer.alloc(0);
  const waiting = new Map();
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const colon = buffer.indexOf(':');
      if (colon < 0) return;
      const end = colon + 1 + Number(buffer.subarray(0, colon));
      if (buffer.length < end) return;
      const message = JSON.parse(buffer.subarray(colon + 1, end).toString());
      buffer = buffer.subarray(end);
      if (Array.isArray(message)) waiting.get(message[1])?.(message);
    }
  });
  let id = 0;
  return (name, params = {}) =>
    new Promise((res, rej) => {
      const mine = ++id;
      const timer = setTimeout(() => rej(new Error(`${name} timed out`)), 90000);
      waiting.set(mine, ([, , error, result]) => {
        clearTimeout(timer);
        error ? rej(new Error(`${name}: ${error.message}`)) : res(result?.value ?? result);
      });
      const body = JSON.stringify([0, mine, name, params]);
      socket.write(`${Buffer.byteLength(body)}:${body}`);
    });
}

const WIDGET = 'citeklik_citeklik_app-browser-action';
let failed = false;
try {
  const send = await marionette();
  const session = await send('WebDriver:NewSession', { capabilities: { alwaysMatch: { pageLoadStrategy: 'eager' } } });
  const version = session.capabilities?.browserVersion;
  const chrome = async (script, args = []) => {
    await send('Marionette:SetContext', { value: 'chrome' });
    try {
      return await send('WebDriver:ExecuteAsyncScript', { script, args, scriptTimeout: 30000 });
    } finally {
      await send('Marionette:SetContext', { value: 'content' });
    }
  };

  await send('Addon:Install', { path: xpi, temporary: false });
  const addon = await chrome(`const done = arguments[arguments.length - 1];
    const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    AddonManager.getAddonByID('citeklik@citeklik.app').then((a) => done(a && { active: a.isActive, temporary: a.temporarilyInstalled, signed: a.signedState }));`);
  console.log(`Waterfox ${version}: installed`, JSON.stringify(addon));

  async function click(url) {
    await chrome(`const done = arguments[arguments.length - 1]; Services.clipboard.emptyClipboard(Services.clipboard.kGlobalClipboard); done();`);
    try {
      await send('WebDriver:Navigate', { url });
    } catch (e) {
      console.log('  navigation:', e.message.slice(0, 120));
    }
    await sleep(url.startsWith('http://127') ? 500 : 6000);
    const pageTitle = await send('WebDriver:GetTitle');
    await chrome(`const done = arguments[arguments.length - 1];
      const item = document.getElementById('${WIDGET}');
      (item.querySelector('.unified-extensions-item-action-button') || item.querySelector('toolbarbutton') || item).click(); done();`);
    let clip = '';
    for (let i = 0; i < 24 && !clip; i++) {
      await sleep(500);
      clip = await chrome(`const done = arguments[arguments.length - 1];
        const read = (flavor) => { try {
          const t = Cc['@mozilla.org/widget/transferable;1'].createInstance(Ci.nsITransferable);
          t.init(null); t.addDataFlavor(flavor);
          Services.clipboard.getData(t, Services.clipboard.kGlobalClipboard);
          const d = {}; t.getTransferData(flavor, d);
          return d.value.QueryInterface(Ci.nsISupportsString).data;
        } catch { return ''; } };
        const text = read('text/plain');
        done(text ? JSON.stringify({ text, html: read('text/html') }) : '');`);
    }
    await sleep(800);
    const image = await chrome(`const done = arguments[arguments.length - 1];
      (async () => {
        const popup = document.querySelector('.webextension-popup-browser');
        if (!popup) return done('');
        const shot = await popup.browsingContext.currentWindowGlobal.drawSnapshot(null, 1, 'white');
        const canvas = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
        canvas.width = shot.width; canvas.height = shot.height;
        canvas.getContext('2d').drawImage(shot, 0, 0);
        popup.closest('panel')?.hidePopup();
        done(canvas.toDataURL());
      })().catch(() => done(''));`);
    return { pageTitle, image, ...(clip ? JSON.parse(clip) : { text: '', html: '' }) };
  }

  async function save(name, image) {
    if (!shots || !image) return;
    await mkdir(shots, { recursive: true });
    await writeFile(join(shots, `${name.replace(/\W+/g, '-')}.png`), Buffer.from(image.split(',')[1], 'base64'));
  }

  const local = await click(`http://127.0.0.1:${server.address().port}/`);
  await save('waterfox-fixture', local.image);
  const ok = local.text.startsWith('Kucsko, G.') && local.text.includes('Nature, 500(7460), 54–58') && /<i>Nature<\/i>/.test(local.html);
  console.log(ok ? 'ok - real click copied the citation (text + italic HTML):' : 'FAIL - clipboard:', local.text || '(empty)');
  failed = !ok;

  if (process.argv.includes('--sites')) {
    for (const [name, url] of SITES) {
      const r = await click(url);
      await save(name, r.image);
      console.log(`\n## ${name}\n  page: ${r.pageTitle.slice(0, 90)}\n  copied: ${r.text || '(nothing)'}`);
    }
  }
} finally {
  child.kill();
  server.close();
  await sleep(2000);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exitCode = failed ? 1 : 0;
}
