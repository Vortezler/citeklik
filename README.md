# CiteKlik

A browser extension for students. On a journal article page, click the toolbar icon and a finished citation is already on your clipboard. For Firefox, Waterfox and Chrome.

<p>
  <img src="screenshots/popup.png" width="280" alt="CiteKlik popup showing a verified APA citation">
  <img src="screenshots/popup-dark.png" width="280" alt="The same popup in dark mode">
</p>

## Features

- One click reads the paper, copies the citation (italics survive in Word and Google Docs) and shows title, authors, journal, year and DOI.
- APA 7, MLA 9, Chicago author-date (18th), Chicago notes and bibliography (18th), IEEE, and Harvard Cite Them Right (12th).
- Checks the page against Crossref or doi.org and says so: **Verified**, **From page only**, or **Incomplete**. Missing values are never invented.
- Edit any field; the citation updates live.
- Free legal copy button from Unpaywall (needs a contact email, see below).
- Local history (up to 500) with search and export as copied bibliography, `.txt`, `.bib` or `.ris`.

<img src="screenshots/history.png" width="600" alt="CiteKlik history page">

## Install

Download from the [latest release](https://github.com/Vortezler/citeklik/releases/latest).

### Waterfox (permanent)

1. Download `citeklik-<version>-firefox.xpi`. Waterfox may offer to install it straight away; allow it.
2. Otherwise open `about:addons`, click the gear icon, choose **Install Add-on From File**, and pick the file.

The `.xpi` is not signed by Mozilla. The official Waterfox build does not require signing, so it stays installed after a restart. If the button is not in the toolbar, open the puzzle-piece menu and pin CiteKlik.

### Firefox

Standard Firefox refuses unsigned add-ons. Load it temporarily: `about:debugging` → **This Firefox** → **Load Temporary Add-on** → pick the `.xpi`. It is removed on restart. A permanent install needs a Mozilla-signed file (unlisted signing, no public listing needed). Firefox 140 or newer.

### Chrome

1. Download `citeklik-<version>-chrome.zip` and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.

## Free-copy lookup

Unpaywall requires an email address with every request. Release builds ship without one, so open **Settings** in the popup and enter yours to turn the button on. It is stored on your device and sent only to Unpaywall and Crossref. If you build it yourself you can bake in a project address with `WXT_CONTACT_EMAIL` in `.env` (it becomes publicly visible).

## Limits

- Journal articles (plus preprints and conference papers). No news, books, web pages or videos.
- PDF tabs work only when the DOI is in the address. PDF text is not read.
- It does not bypass paywalls.
- Citation data is only as good as what publishers registered. For example, Crossref spells one author of `10.1109/5.726791` "Lecun". Check it, then use **Edit details**.
- Sites behind a bot check have no article on the page until the check passes. Click again once the article has loaded.

## Test results

Checked 2026-12-22 in **headless Waterfox 153.9** with a fresh profile, a real toolbar click and the live Crossref API (`node tests/e2e/waterfox.mjs <xpi> --sites`).

| Site | Result |
|---|---|
| Nature | Correct |
| ScienceDirect | Not testable: served a bot check to the headless browser |
| Wiley | Correct |
| Springer | Correct |
| Taylor & Francis | Correct |
| SAGE | Correct (bot check shown; DOI came from the address) |
| IEEE Xplore | Correct |
| JSTOR | Not testable: served a bot check. JSTOR stable addresses carry no DOI |
| PubMed | Correct |
| PLOS | Correct |
| arXiv | Correct, as a preprint |

Also checked: a real toolbar action in headless Chromium with the release build, a scripted end-to-end run in Chromium with mocked services, and 61 unit tests. Not checked by hand: pasting into Google Docs and Word (the clipboard is verified to carry italic HTML), and the sites in Chrome.

## Changes from the build plan

| Change | Why |
|---|---|
| The production build warns instead of failing without `WXT_CONTACT_EMAIL`; Settings has an email field | No project address was supplied, and a personal one should not be published inside a public release |
| Waterfox install is a permanent unsigned `.xpi`, not a temporary load | The installed Waterfox build does not require signing; verified |
| History page is `saved.html`, not `entrypoints/history/` | WXT treats an entrypoint named `history` as an override of the browser's own History page |
| Project written by hand instead of `wxt init` | The initializer is interactive |
| arXiv DOIs are derived from the address | arXiv pages have no DOI tag |
| The `doi.org` link search widens from the heading up to the page wrapper | IEEE Xplore keeps its only DOI link in the abstract block. Still one distinct DOI only, outside references, footers and sidebars, and title-checked |
| Old Wiley SICI DOIs keep `<`, `>` and `#` | The plan's pattern would cut them short |
| Crossref subtitles are appended to titles | Styles expect the full title |
| The print year is preferred over the online-first date | It is the citable issue year |
| A paper you edited shows your version when read again | Otherwise the popup and history would disagree |
| A third clipboard fallback (`execCommand`) | Keeps italics when the browser refuses the async clipboard |
| Organization authors are kept whole; PubMed `Name AB` lists are parsed | Avoids "Organization, World Health" |
| `default_area: navbar` (Firefox only) | Puts the button on the toolbar, not inside the extensions menu |
| Tests use a special e2e build plus real-browser scripts for Chromium and Waterfox | Replaces most of the manual click check |
| System serif for citations, system sans for controls, no web fonts | Gives hierarchy without contacting a font server |

## Develop

Node 22+.

```bash
npm ci
npm run dev            # Chrome
npm run dev:firefox
npm test
npm run typecheck
npm run build && npm run build:firefox && npm run lint:firefox
npm run zip && npm run zip:firefox
npx playwright install chromium && npm run test:e2e
```

## Store checklist (not yet submitted)

- [ ] Screenshots (`screenshots/`)
- [ ] Privacy policy link: [PRIVACY.md](PRIVACY.md)
- [ ] Permission reasons:
  - `activeTab`: read the article page only when the icon is clicked
  - `scripting`: run the metadata reader in that tab
  - `storage`: settings and history
  - `clipboardWrite`: put the citation on the clipboard
- [ ] Firefox data disclosure: `browsingActivity` (the DOI is sent to outside services)
- [ ] Upload the source zip for Mozilla review (`npm run zip:firefox` creates it)

## License

[AGPL-3.0](LICENSE). Uses citeproc-js and CSL styles; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
