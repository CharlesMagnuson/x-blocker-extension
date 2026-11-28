const { test } = require('node:test');
const assert = require('node:assert/strict');
const { classifyElement, logoDefinitionId } = require('../src/matcher.js');
const { dom } = require('./helpers.js');

// macpip.com's "Ask AI" row: icons are <use> references into a sprite of
// <symbol>s. The X symbol carries the Simple Icons path; a gradient used by
// the Gemini symbol lives in the same sprite.
const SIMPLE_ICONS_X = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';
const SPRITE = `
  <svg id="sprite" width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs><linearGradient id="aigem"><stop offset="0" stop-color="#4285f4"/></linearGradient></defs>
    <symbol id="ai-openai" viewBox="0 0 24 24"><path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91"/></symbol>
    <symbol id="ai-x" viewBox="0 0 24 24"><path fill="#000" d="${SIMPLE_ICONS_X}"/></symbol>
    <symbol id="ai-googlegemini" viewBox="0 0 24 24"><path fill="url(#aigem)" d="M11.04 19.32Q12 21.51 12 24"/></symbol>
  </svg>`;
const ICONS = `
  <div id="row">
    <a id="openai" href="https://chatgpt.com/" title="ChatGPT"><svg class="ailogo"><use href="#ai-openai"/></svg></a>
    <a id="gemini" href="https://gemini.google.com/" title="Gemini"><svg class="ailogo"><use href="#ai-googlegemini"/></svg></a>
    <a id="grok" href="https://grok.com/" title="Grok" aria-label="Ask Grok about MacPip"><svg class="ailogo"><use href="#ai-x"/></svg></a>
  </div>`;

test('hides a <use> that references a symbol holding the X logo path', () => {
  const d = dom(SPRITE + ICONS).document;
  const grok = d.getElementById('grok');
  assert.equal(classifyElement(grok.querySelector('svg')), grok);
  assert.equal(classifyElement(grok.querySelector('use')), grok);
});

test('leaves <use> references to other symbols in the same sprite alone', () => {
  const d = dom(SPRITE + ICONS).document;
  assert.equal(classifyElement(d.getElementById('openai').querySelector('svg')), null);
  assert.equal(classifyElement(d.getElementById('gemini').querySelector('svg')), null);
});

test('does not hide the sprite itself: symbols never render directly, and hiding the sprite breaks gradients used by other icons', () => {
  const d = dom(SPRITE + ICONS).document;
  const sprite = d.getElementById('sprite');
  assert.equal(classifyElement(sprite), null);
  assert.equal(classifyElement(d.querySelector('#ai-x path')), null);
});

test('still hides an ordinary inline SVG whose path is the logo', () => {
  const d = dom(`<a id="a" href="/share"><svg viewBox="0 0 24 24"><path d="${SIMPLE_ICONS_X}"/></svg></a>`).document;
  assert.equal(classifyElement(d.querySelector('svg')), d.getElementById('a'));
});

test('also resolves xlink:href references', () => {
  const d = dom(SPRITE + `<a id="a" href="/go"><svg><use xlink:href="#ai-x"/></svg></a>`).document;
  assert.equal(classifyElement(d.querySelector('svg:not(#sprite)')), d.getElementById('a'));
});

test('reports the id of a symbol that defines the logo', () => {
  const d = dom(SPRITE).document;
  assert.equal(logoDefinitionId(d.getElementById('ai-x')), 'ai-x');
  assert.equal(logoDefinitionId(d.getElementById('ai-openai')), null);
  assert.equal(logoDefinitionId(d.getElementById('sprite')), null);
});
