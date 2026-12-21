# addons.mozilla.org: X Blocker 2.0.4

Paste these into the "Submit a New Version" form. The Firefox package is
`dist/x-blocker-2.0.4-firefox.zip` from `npm run package`.

## Release Notes

X Blocker 2.0.4

What X Blocker does: on every page it hides anything that points at X or Twitter. That means links, share and follow buttons, sign-in buttons, images hosted on X, embedded posts and timelines, and the X logo or Twitter bird wherever they appear, including as icons, SVG sprites, icon fonts and the 𝕏 character. Requests to x.com, twitter.com, t.co and twimg.com are blocked outright, so embed scripts and trackers never load, and navigating to those sites directly is blocked too.

Changes in 2.0.4:
• Hides the X button in the share dialog on YouTube and YouTube Music. The dialog draws its icons from SVGs fetched after the page loads, using YouTube's own drawing of the X logo, which the inline-SVG matcher did not recognise. The button has no link to match (its click runs in script) and its only other content is the word "X", so the whole button is now hidden rather than just the icon, leaving no empty slot in the row.
• A hidden icon's wrapper now collapses through custom elements and past a short caption naming X or Twitter, so other sites that label an icon this way no longer keep an empty box or a stray "X".

Changes in 2.0.3:
• Fixed pages built from web components rendering blank while X Blocker was enabled. The helper that watches for new shadow roots marked every host with an attribute, including custom elements still inside their constructor; browsers reject a freshly constructed custom element that carries attributes, so those pages failed to start. The marker is now only added to elements already in the document.

Changes in 2.0.2:
• Hides X logos drawn from SVG sprites, where the icon on the page is a <use> that points at a <symbol> defined elsewhere in the document.
• No longer hides the sprite itself. Doing so broke gradient-filled icons that shared the same sprite, which showed up as blank boxes next to the X icon.

Changes in 2.0.1:
• Fixed detection of the official X brand-kit logo SVG (the 1200×1227 variant), which was slipping past the inline-SVG matcher when it appeared without a Twitter/X label.

Changes in 2.0.0:
• Complete rewrite. Elements are hidden before the page paints, so nothing flashes and then disappears, and the extension keeps watching as pages change, including inside frames.
• Look-alikes such as netflix.com, dropbox.com and ordinary "X" close buttons are never caught.
• There are no settings and no data collection. The storage permission is gone; the extension keeps no data.

Firefox note: Firefox asks you to allow access to all websites when you install the extension. If you decline, the page-hiding part cannot run until you allow access from the extensions panel. Network blocking works either way.

## Notes to Reviewer

Source and build: the uploaded zip IS the source. There is no bundler, transpiler, minifier or build step; every file is hand-written, unminified JavaScript, CSS and JSON. The only tooling is `npm run package` (scripts/package.js in the repo), which copies the files listed in manifest.json into a zip. For the Firefox build it also writes two generated files, both of which are plain JSON and included unmodified in this upload:
• manifest.json: identical to the Chrome manifest plus browser_specific_settings.gecko (add-on id, strict_min_version 140.0, data_collection_permissions { required: ["none"] }).
• rules.json: identical to the Chrome rules minus the "webtransport" and "webbundle" resource types, which Firefox does not support.
The full repository, including tests, is public at https://github.com/CharlesMagnuson/x-blocker-extension. No source package is needed for review, but I am happy to provide one on request.

What the extension does: hides every Twitter/X element on every page and blocks network requests to Twitter/X hosts. That is its single purpose.

Files:
• src/matcher.js: pure matching logic, no DOM mutation. Decides whether an element is an X/Twitter link, image, embed, icon or logo based on its URL attributes, class/id/alt/title/aria-label names, inline SVG path data compared against a fixed list of known logo path prefixes, SVG <use> references to known logo symbols, and the 𝕏 character (U+1D54F).
• src/content.js: runs at document_start in all frames in the isolated world. Walks the DOM and a MutationObserver, and hides matched elements by setting data-xb-hidden and display:none. It never reads page text for any other purpose and never transmits anything.
• src/hide.css: first-paint CSS layer so matched elements never flash before the script runs.
• src/page.js: runs in the page's main world ("world": "MAIN"). It does exactly one thing: wraps Element.prototype.attachShadow so that when a page creates a shadow root on an element already in the document, the host is marked with data-xb-shadow and the isolated-world script can sweep inside it (hosts not yet in the document are swept on insertion instead). This is the only reason for the main-world script; it does not read or send any data.
• rules.json: six static declarativeNetRequest block rules for x.com, twitter.com, t.co, twimg.com, twttr.com and twtrdns.net and their subdomains.

Permissions:
• declarativeNetRequest: applies the static ruleset above. The extension does not observe or log requests.
• Host permission <all_urls>: the content script and stylesheet must run on every page and frame because any site can embed Twitter/X content. There is no way to know in advance which sites do.

Data: the extension collects, stores and transmits nothing. There is no background script, no storage, no network access of its own and no remote code. All code ships in the package.

Testing: open any page with X/Twitter share buttons or embedded posts (for example a news article) and they are hidden. Navigating to https://x.com is blocked. The 2.0.4 change can be seen on any https://music.youtube.com or https://www.youtube.com watch page: open Share and the row of targets no longer contains X while WhatsApp, Facebook and the rest remain; it is covered by unit tests in test/matcher-svg.test.js, test/matcher-classify.test.js and test/content.test.js. The 2.0.3 fix is covered by a unit test (test/content.test.js) that defines a custom element which attaches its shadow root in its constructor and checks that document.createElement still yields the real element with no attributes. A page that exercises the 2.0.2 change is https://macpip.com, whose "Ask AI" row contains an X icon drawn from an SVG sprite; it disappears while the neighbouring icons remain.
