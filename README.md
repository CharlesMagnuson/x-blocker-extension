# X Blocker

A browser extension for Chrome and Firefox that removes every visible trace
of Twitter/X from every webpage: links, share buttons, images, embedded
tweets, icons, and the 𝕏 logo. It also blocks network requests to x.com,
twitter.com, t.co and twimg.com.

One codebase ships to both browsers. The Firefox build differs only in a
generated manifest and ruleset; see [Development](#development).

## Install

| Browser | Store |
|---|---|
| Chrome (and other Chromium browsers) | [Chrome Web Store](https://chromewebstore.google.com/detail/cfdddjlicbgaodlnkfmpljfmihodpjml) |
| Firefox | [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/x-com-blocker/) |

Or load the development copy directly.

**Chrome**

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this folder.

**Firefox**

1. Run `npm run package` to build `dist/x-blocker-<version>-firefox.zip`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and choose the zip. The repo's own
   `manifest.json` and `rules.json` are the Chrome versions; the zip holds
   the Firefox-specific ones the package script generates.

Reload any open tabs. The extension runs on every site and inside every frame.

## What gets hidden

| Signal | Example |
|---|---|
| URL attribute pointing at a blocked host | `<a href="https://x.com/...">`, `<img src="https://pbs.twimg.com/...">`, `<iframe src="https://platform.twitter.com/...">`, redirectors like `/out?u=https%3A%2F%2Fx.com` |
| Class, id, alt, title or aria-label naming Twitter or the X logo | `fa-x-twitter`, `twitter-tweet`, `share-twitter`, `alt="Twitter"`, `aria-label="Share on X"` |
| Inline SVG whose path is the X logo or Twitter bird | official X logo, Font Awesome `x-twitter`, Simple Icons, Material bird |
| SVG `<title>` or `<use href="#...">` naming Twitter/X | `<use href="#icon-twitter">` |
| SVG `<use>` whose referenced `<symbol>` holds the X logo path | sprite icons such as macpip.com's `<use href="#ai-x">` |
| The 𝕏 glyph (U+1D54F) | A lone `<span>𝕏</span>` or `<a>𝕏</a>` is hidden. In running prose the glyph is removed and the sentence kept. |

Hostname matching is exact-or-subdomain, so netflix.com, dropbox.com and
box.com are never caught. Close buttons labelled "X" are left alone.

When a hidden element was the only thing inside a wrapper such as an `<li>`,
an `<a>` or a custom element, the wrapper is hidden too so no empty padded
box remains. A wrapper whose only other content is a short caption naming X
or Twitter (the "X" under YouTube's share-panel icon) collapses as well.

## How it works

Three layers, in the order they act:

1. **declarativeNetRequest** (`rules.json`): blocks every request to the
   domains, so embed scripts and widgets never download.
2. **CSS at first paint** (`src/hide.css`): attribute selectors hide the
   obvious cases before any script can run, so nothing flashes.
3. **Content script** (`src/matcher.js` + `src/content.js`): runs at
   `document_start` in every frame, sweeps the DOM, and watches a
   `MutationObserver` for new nodes, attribute changes and text changes.
   Open shadow roots are swept and observed too: `src/page.js` runs in the
   page's own world and marks any element already in the document that
   attaches a shadow root, so the observer can sweep it. Hosts that are not
   yet connected are left alone (a custom element must have no attributes
   when its constructor finishes) and are swept when inserted. (Closed
   shadow roots are only reachable at `DOMContentLoaded` and `load` sweeps.)

Hidden elements get `data-xb-hidden` and `display: none !important`.

## Allowing direct visits to x.com

Top-level navigation is blocked too. To allow visiting the sites directly
while still hiding them everywhere else, remove `"main_frame"` from each
rule's `resourceTypes` in `rules.json` and reload the extension.

## Development

```sh
npm install
npm test
```

`npm run package` zips exactly the files the manifest references into
`dist/x-blocker-<version>.zip` for the Chrome Web Store and
`dist/x-blocker-<version>-firefox.zip` for addons.mozilla.org. The Firefox
zip is the same code with a generated manifest (adds the gecko add-on id,
a minimum version of Firefox 140 and the data-collection declaration AMO
requires) and a `rules.json` without the `webtransport` and `webbundle`
resource types Firefox does not know. The listing text, permission
justifications and store images live in `store/`.

Firefox treats `<all_urls>` host access as a user grant. It is shown in the
install prompt; if a user declines it, the content script will not run until
they allow access from the extensions panel. Network blocking via
`declarativeNetRequest` works regardless.

Tests use `node --test` with jsdom. `test/fixtures/sample.html` is a manual
fixture: every element carries `data-expect="hide"` or `data-expect="keep"`.
