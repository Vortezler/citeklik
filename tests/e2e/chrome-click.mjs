// The release build in headless Chromium, triggered through the real toolbar action
// (so activeTab is what grants access), against the live Crossref API.
// Headless Chromium keeps its own in-memory clipboard, apart from the desktop one.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('.output/chrome-mv3');
const server = createServer((_req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><meta charset="utf-8">
<meta name="citation_title" content="Nanometre-scale thermometry in a living cell">
<meta name="citation_doi" content="10.1038/nature12373"><h1>Nanometre-scale thermometry in a living cell</h1>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = await mkdtemp(join(tmpdir(), 'citeklik-click-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--enable-unsafe-extension-debugging'],
});

try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('chrome://extensions');
  const info = (await page.evaluate(() => chrome.developerPrivate.getExtensionsInfo())).find((e) => e.name === 'CiteKlik');
  assert.ok(info, 'extension loaded');
  await page.goto(`http://127.0.0.1:${server.address().port}/`);

  const cdp = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const tab = targetInfos.find((t) => t.url === page.url());
  await cdp.send('Extensions.triggerAction', { id: info.id, targetId: tab.targetId });

  // The popup is its own target; drive it through a raw CDP session.
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await new Promise((r) => setTimeout(r, 250));
    target = (await cdp.send('Target.getTargets')).targetInfos.find((t) => t.url.endsWith('/popup.html'));
  }
  assert.ok(target, 'popup opened');
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: false });
  const replies = new Map();
  cdp.on('Target.receivedMessageFromTarget', (e) => {
    const message = JSON.parse(e.message);
    replies.get(message.id)?.(message.result);
  });
  let id = 0;
  const evaluate = async (expression) => {
    const mine = ++id;
    const reply = new Promise((r) => replies.set(mine, r));
    await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }) });
    return (await reply).result.value;
  };

  let state;
  for (let i = 0; i < 40 && state?.button !== 'Copied'; i++) {
    await new Promise((r) => setTimeout(r, 250));
    state = await evaluate(`({
      badge: document.querySelector('.badge')?.textContent,
      citation: document.querySelector('.citation')?.innerText,
      button: document.querySelector('.cite button.primary')?.textContent,
    })`);
  }
  console.log(state);
  assert.equal(state.badge, 'Verified');
  assert.equal(state.button, 'Copied', 'auto-copy succeeded in the real popup');
  assert.match(state.citation, /^Kucsko, G\..*Nature, 500\(7460\), 54–58/);
  console.log('ok - real toolbar action in Chromium: activeTab, injection, live lookup, citation');
} finally {
  await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
