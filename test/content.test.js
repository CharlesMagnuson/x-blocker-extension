const { test } = require('node:test');
const assert = require('node:assert/strict');
const { page, tick, isHidden, loaded } = require('./helpers.js');

const OFFICIAL_X = 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z';

test('hides matching elements already in the document on load', () => {
  const w = page(`
    <a id="x" href="https://x.com/foo">x</a>
    <a id="ok" href="https://mastodon.social/@me">m</a>
    <img id="img" src="https://pbs.twimg.com/a.jpg">
    <blockquote id="q" class="twitter-tweet"><p>hi</p></blockquote>
  `);
  const d = w.document;
  assert.equal(isHidden(d.getElementById('x')), true);
  assert.equal(isHidden(d.getElementById('img')), true);
  assert.equal(isHidden(d.getElementById('q')), true);
  assert.equal(isHidden(d.getElementById('ok')), false);
});

test('hides elements inserted after load', async () => {
  const w = page('<div id="root"></div>');
  const d = w.document;
  d.getElementById('root').innerHTML = `<div class="share-bar"><a id="late" href="https://twitter.com/intent/tweet?text=hi">Tweet</a><a id="fine" href="https://example.com">E</a></div>`;
  await tick();
  assert.equal(isHidden(d.getElementById('late')), true);
  assert.equal(isHidden(d.getElementById('fine')), false);
});

test('hides an element when its href later changes to a blocked URL', async () => {
  const w = page('<a id="a" href="/placeholder">share</a>');
  const a = w.document.getElementById('a');
  assert.equal(isHidden(a), false);
  a.setAttribute('href', 'https://x.com/intent/post');
  await tick();
  assert.equal(isHidden(a), true);
});

test('hides an inline SVG X logo inserted later, collapsing its empty wrapper', async () => {
  const w = page('<ul id="social"></ul>');
  const d = w.document;
  d.getElementById('social').innerHTML = `<li id="li"><a href="/x"><svg viewBox="0 0 24 24"><path d="${OFFICIAL_X}"/></svg></a></li><li id="mast"><a href="https://mastodon.social">M</a></li>`;
  await tick();
  assert.equal(isHidden(d.getElementById('li')), true);
  assert.equal(isHidden(d.getElementById('mast')), false);
});

test('strips the 𝕏 glyph from running prose without hiding the paragraph', async () => {
  const w = page('<p id="p">The platform formerly known as Twitter is now 𝕏, and that is sad.</p>');
  const p = w.document.getElementById('p');
  await tick();
  assert.equal(isHidden(p), false);
  assert.equal(p.textContent.includes('\u{1D54F}'), false);
  assert.equal(p.textContent, 'The platform formerly known as Twitter is now, and that is sad.');
});

test('hides an element whose only content is the 𝕏 glyph', async () => {
  const w = page('<span id="logo">𝕏</span> <a id="link" href="/follow">𝕏</a>');
  const d = w.document;
  await tick();
  assert.equal(isHidden(d.getElementById('logo')), true);
  assert.equal(isHidden(d.getElementById('link')), true);
});

test('handles a glyph that arrives via a later text mutation', async () => {
  const w = page('<span id="s">Follow us</span>');
  const s = w.document.getElementById('s');
  s.firstChild.nodeValue = 'Follow us on 𝕏';
  await tick();
  assert.equal(s.textContent, 'Follow us on');
  assert.equal(isHidden(s), false);
});

test('hides matching elements inside an open shadow root attached after load', async () => {
  const w = page('<div id="host"></div>');
  const d = w.document;
  await loaded(w);
  await tick();
  const host = d.getElementById('host');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<a id="sx" href="https://x.com/foo">x</a><a id="sok" href="https://example.com">ok</a>';
  await tick();
  assert.equal(isHidden(root.getElementById('sx')), true);
  assert.equal(isHidden(root.getElementById('sok')), false);
});

test('exposes a hidden-count for diagnostics', async () => {
  const w = page('<a href="https://x.com/a">1</a><a href="https://twitter.com/b">2</a><a href="https://example.com">3</a>');
  await tick();
  assert.equal(w.__xblocker.hiddenCount(), 2);
});

const SIMPLE_ICONS_X = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';
const SPRITE = `<svg id="sprite" width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs><linearGradient id="aigem"><stop offset="0" stop-color="#4285f4"/></linearGradient></defs>
  <symbol id="ai-x" viewBox="0 0 24 24"><path d="${SIMPLE_ICONS_X}"/></symbol>
  <symbol id="ai-googlegemini" viewBox="0 0 24 24"><path fill="url(#aigem)" d="M11.04 19.32Q12 21.51 12 24"/></symbol>
</svg>`;
const SPRITE_ICONS = `<div id="row">
  <a id="gemini" href="https://gemini.google.com/"><svg><use href="#ai-googlegemini"/></svg></a>
  <a id="grok" href="https://grok.com/"><svg><use href="#ai-x"/></svg></a>
</div>`;

test('hides a sprite <use> of the X logo when the sprite comes later in the document, without hiding the sprite', async () => {
  // macpip.com: the sidebar icons stream in ~20KB before the sprite that defines them.
  const w = page(SPRITE_ICONS + SPRITE);
  await loaded(w);
  const d = w.document;
  assert.equal(isHidden(d.getElementById('grok')), true);
  assert.equal(isHidden(d.getElementById('gemini')), false);
  assert.equal(isHidden(d.getElementById('sprite')), false);
});

test('hides existing <use> references as soon as a logo symbol is inserted', async () => {
  const w = page(SPRITE_ICONS);
  const d = w.document;
  assert.equal(isHidden(d.getElementById('grok')), false);
  d.body.insertAdjacentHTML('beforeend', SPRITE);
  await tick();
  assert.equal(isHidden(d.getElementById('grok')), true);
  assert.equal(isHidden(d.getElementById('gemini')), false);
  assert.equal(isHidden(d.getElementById('sprite')), false);
});

// A custom element may attach its shadow root in its constructor; the
// platform then requires the constructed element to carry no attributes
// (document.createElement reports NotSupportedError and substitutes a
// "failed" HTMLUnknownElement otherwise). The page-world helper must not
// mark the host while it is being constructed.
test('does not add attributes to a custom element that attaches a shadow root in its constructor', async () => {
  const w = page('<div id="mount"></div>');
  await loaded(w);
  w.eval(`
    class XWidget extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: 'open' }); }
    }
    customElements.define('x-widget', XWidget);
  `);
  const el = w.document.createElement('x-widget');
  // A failed construction yields an attribute-less HTMLUnknownElement with
  // no shadow root, so check that the real class was instantiated.
  assert.equal(el.constructor.name, 'XWidget', 'createElement must yield the custom element, not a failed fallback');
  assert.ok(el.shadowRoot, 'the shadow root attached in the constructor must survive');
  assert.equal(el.attributes.length, 0, 'constructed element must have no attributes');
  // Once connected, content placed in that shadow root is still filtered.
  w.document.getElementById('mount').appendChild(el);
  await tick();
  el.shadowRoot.innerHTML = '<a id="sx" href="https://x.com/foo">x</a><a id="sok" href="https://example.com">ok</a>';
  await tick();
  assert.equal(isHidden(el.shadowRoot.getElementById('sx')), true);
  assert.equal(isHidden(el.shadowRoot.getElementById('sok')), false);
  // And a host whose shadow root was filled before insertion is swept on insert.
  const early = w.document.createElement('x-widget');
  early.shadowRoot.innerHTML = '<a id="ex" href="https://twitter.com/foo">t</a>';
  w.document.getElementById('mount').appendChild(early);
  await tick();
  assert.equal(isHidden(early.shadowRoot.getElementById('ex')), true);
});

test('hides a YouTube Music share target whose X icon SVG arrives after the panel renders', async () => {
  const YOUTUBE_X = 'M42 47H76L100 78.5L127 47H144L107.5 88.5L150 145H117L91 111L61 145H44L83 100.5L42 47ZM62 57H71.5L130.5 135H121.5L62 57Z';
  const FACEBOOK = 'M96 0C43 0 0 43 0 96s43 96 96 96 96-43 96-96S149 0 96 0z';
  const target = (id, caption) => `
    <yt-share-target-renderer id="${id}" role="button">
      <button class="style-scope yt-share-target-renderer">
        <yt-icon class="icon-resize" size="60"></yt-icon>
        <div class="title">${caption}</div>
      </button>
    </yt-share-target-renderer>`;
  const icon = (d) => `<span class="yt-icon-shape"><div style="display:block"><svg viewBox="0 0 192 192"><rect width="192" height="192" rx="96"></rect><path d="${d}"></path></svg></div></span>`;
  const w = page(`<div id="list">${target('fb', 'Facebook')}${target('x', 'X')}</div>`);
  const d = w.document;
  await tick();
  assert.equal(isHidden(d.getElementById('x')), false);
  // yt-icon fetches each SVG and appends it into its light DOM later.
  d.querySelector('#fb yt-icon').innerHTML = icon(FACEBOOK);
  d.querySelector('#x yt-icon').innerHTML = icon(YOUTUBE_X);
  await tick();
  assert.equal(isHidden(d.getElementById('x')), true);
  assert.equal(isHidden(d.getElementById('fb')), false);
});
