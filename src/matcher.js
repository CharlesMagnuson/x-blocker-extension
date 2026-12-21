// Pure matching logic for X Blocker. No DOM mutation lives here.
// Classic script (not an ES module) so it can be loaded as a content
// script; it also exports under CommonJS for the test suite.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  } else {
    root.XBMatcher = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Hostnames (and all their subdomains) that belong to Twitter/X.
  const BLOCKED_HOSTS = ['x.com', 'twitter.com', 't.co', 'twimg.com', 'twttr.com', 'twtrdns.net'];

  // A blocked host, optionally prefixed by subdomains, bounded so that
  // "netflix.com" / "dropbox.com" never match: the character before the
  // host must not be part of a hostname, and the character after must end
  // the host (end of string, path, query, port, or quote/space).
  const HOST_RE = new RegExp(
    '(?:^|[^a-z0-9.-])(?:[a-z0-9-]+\\.)*(?:' +
      BLOCKED_HOSTS.map((h) => h.replace(/\./g, '\\.')).join('|') +
      ')(?=$|[/?#:&"\'\\s])'
  );

  function safeDecode(s) {
    try {
      return decodeURIComponent(s);
    } catch (_) {
      return s;
    }
  }

  function isBlockedUrl(value) {
    if (typeof value !== 'string' || value.length === 0) return false;
    const lower = value.toLowerCase();
    if (HOST_RE.test(lower)) return true;
    const decoded = safeDecode(lower);
    return decoded !== lower && HOST_RE.test(decoded);
  }

  // ---------------------------------------------------------------------
  // The 𝕏 logo glyph (MATHEMATICAL DOUBLE-STRUCK CAPITAL X).
  // ---------------------------------------------------------------------
  const GLYPH = '\u{1D54F}';
  const GLYPH_RE = /\u{1D54F}/u;
  const GLYPH_WITH_SPACE_RE = /\s*\u{1D54F}\s*/gu;
  const PUNCT_RE = /[.,;:!?)\]}]/;

  function hasLogoGlyph(text) {
    return typeof text === 'string' && GLYPH_RE.test(text);
  }

  // Remove the glyph from running prose without leaving doubled spaces or
  // a stray space before punctuation.
  function stripLogoGlyph(text) {
    if (typeof text !== 'string') return text;
    return text.replace(GLYPH_WITH_SPACE_RE, (match, offset, whole) => {
      const hasBefore = offset > 0;
      const next = whole[offset + match.length];
      const hasAfter = next !== undefined;
      if (hasBefore && hasAfter && !PUNCT_RE.test(next)) return ' ';
      return '';
    });
  }

  // ---------------------------------------------------------------------
  // Inline SVG fingerprints. Path data is normalised (lower-case, all
  // whitespace removed) and compared against the opening segment of known
  // logo paths. The prefixes are long enough that no ordinary icon shares
  // them.
  // ---------------------------------------------------------------------
  const SVG_FINGERPRINTS = [
    'm18.2442.25h3.308l-7.2278.268.50211.24',     // official X logo, 24x24
    'm714.163519.2841160.890h-105.86',            // official X logo, 1200x1227
    'm178.57127.15290.270h-26.46',                // official X logo, 300x300
    'm18.9011.153h3.68l-8.049.19',                // Simple Icons "x"
    'm389.248h70.6l305.6224.2487464',             // Font Awesome "x-twitter"
    'm23.9534.57a10100',                          // Simple Icons "twitter" bird
    'm459.37151.716c.325,4.548',                  // Font Awesome 5 "twitter" bird
    'm459.3715151.716c.325,4.548',
    'm23.6434.937c-.835.37-1.732.62',             // Material / Bootstrap bird
    'm4247h76l10078.5l12747h144',                 // YouTube share panel X (gstatic youtube_fill/twitter/v2+, 192px)
    'm45.08906717.577067c-.929778',               // YouTube share panel bird (gstatic youtube_fill/twitter/v1, 60px)
  ].map(normalisePath);

  function normalisePath(d) {
    return String(d).toLowerCase().replace(/\s+/g, '');
  }

  function isLogoSvgPath(d) {
    if (typeof d !== 'string' || d.length < 20) return false;
    const norm = normalisePath(d);
    return SVG_FINGERPRINTS.some((fp) => norm.includes(fp));
  }

  // ---------------------------------------------------------------------
  // Names: class lists, ids, alt text, titles, aria-labels.
  // ---------------------------------------------------------------------
  const X_CONTEXT = new Set([
    'logo', 'social', 'socials', 'share', 'sharing', 'icon', 'follow',
    'on', 'to', 'formerly', 'post', 'via', 'network', 'twitter',
  ]);

  function tokenise(text) {
    return String(text)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  function namesTwitter(text, options) {
    if (typeof text !== 'string' || text.trim() === '') return false;
    const allowBare = !options || options.allowBare !== false;
    const tokens = tokenise(text);
    if (tokens.length === 0) return false;
    if (tokens.some((t) => t.startsWith('twitter') || t.startsWith('tweet'))) return true;
    if (allowBare && tokens.length === 1 && tokens[0] === 'x') return true;
    return tokens.some((t, i) => t === 'x' && (X_CONTEXT.has(tokens[i - 1]) || X_CONTEXT.has(tokens[i + 1])));
  }

  // ---------------------------------------------------------------------
  // Element classification. Returns the element that should be hidden
  // (which may be an ancestor wrapper), or null.
  // ---------------------------------------------------------------------
  const LABEL_ATTRS = ['alt', 'title', 'aria-label', 'aria-describedby', 'data-network', 'data-service', 'data-provider', 'data-platform', 'data-share', 'data-social', 'data-tooltip', 'data-title'];
  const CLOSE_RE = /\b(close|dismiss|remove|clear|delete|cancel|toggle|menu|hamburger|collapse|exit)\b/i;
  const SHELL_TAGS = new Set(['a', 'button', 'li', 'span', 'i', 'b', 'em', 'strong', 'small', 'label', 'div', 'figure', 'p', 'td']);
  const MAX_SHELL_DEPTH = 6;
  const MAX_CAPTION_LENGTH = 60;
  const ELEMENT_NODE = 1;
  const TEXT_NODE = 3;

  function isElement(node) {
    return !!node && node.nodeType === ELEMENT_NODE && typeof node.getAttribute === 'function';
  }

  function tagOf(el) {
    return String(el.localName || el.tagName || '').toLowerCase();
  }

  function attributesOf(el) {
    const out = [];
    const attrs = el.attributes;
    if (!attrs) return out;
    for (let i = 0; i < attrs.length; i++) out.push(attrs[i]);
    return out;
  }

  // Any attribute value that contains a blocked URL (href, src, srcset,
  // action, poster, data-*, content, cite, xlink:href, ...). `style` and
  // `class` are skipped: `class` is handled by name matching, and `style`
  // can legitimately contain arbitrary strings.
  function hasBlockedUrlAttribute(el) {
    return attributesOf(el).some((attr) => {
      const name = attr.name.toLowerCase();
      if (name === 'style' || name === 'class') return false;
      return isBlockedUrl(attr.value);
    });
  }

  function looksLikeCloseControl(el) {
    const cls = (el.getAttribute('class') || '') + ' ' + (el.getAttribute('id') || '');
    return CLOSE_RE.test(cls);
  }

  function hasTwitterName(el) {
    const cls = el.getAttribute('class');
    if (cls && namesTwitter(cls, { allowBare: false })) return true;
    const id = el.getAttribute('id');
    if (id && namesTwitter(id, { allowBare: false })) return true;
    const allowBare = !looksLikeCloseControl(el);
    return LABEL_ATTRS.some((name) => {
      const v = el.getAttribute(name);
      return v && v.length < 120 && namesTwitter(v, { allowBare });
    });
  }

  // Elements inside <symbol> or <defs> never render on their own; they
  // only show up where a <use> instantiates them. Hiding the <svg> that
  // holds them (a sprite) does not hide those instances, and it breaks any
  // gradient or mask the sprite also defines for unrelated icons.
  function isDefinitionOnly(el, svg) {
    for (let n = el.parentNode; n && n !== svg; n = n.parentNode) {
      const tag = tagOf(n);
      if (tag === 'symbol' || tag === 'defs') return true;
    }
    return false;
  }

  // True when `el` is, or contains, a path carrying a known logo.
  function containsLogoPath(el, options) {
    const svg = options && options.within;
    if (tagOf(el) === 'path' && isLogoSvgPath(el.getAttribute('d'))) return true;
    const paths = el.querySelectorAll ? el.querySelectorAll('path') : [];
    for (let i = 0; i < paths.length; i++) {
      if (svg && isDefinitionOnly(paths[i], svg)) continue;
      if (isLogoSvgPath(paths[i].getAttribute('d'))) return true;
    }
    return false;
  }

  function useFragment(use) {
    const ref = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
    const hash = ref.indexOf('#');
    if (hash === -1) return null;
    // Only same-document references can be resolved; keep the whole ref's
    // fragment for name matching either way.
    return { fragment: ref.slice(hash + 1), local: hash === 0 };
  }

  function resolveUse(use) {
    const ref = useFragment(use);
    if (!ref || !ref.local || !ref.fragment) return null;
    const root = typeof use.getRootNode === 'function' ? use.getRootNode() : use.ownerDocument;
    if (!root || typeof root.getElementById !== 'function') return null;
    return root.getElementById(ref.fragment);
  }

  function useIsLogo(use) {
    const ref = useFragment(use);
    if (ref && namesTwitter(ref.fragment, { allowBare: false })) return true;
    const target = resolveUse(use);
    if (!target) return false;
    if (hasTwitterName(target)) return true;
    const title = target.querySelector && target.querySelector('title');
    if (title && namesTwitter(title.textContent || '')) return true;
    return containsLogoPath(target);
  }

  function svgIsLogo(svg) {
    if (hasTwitterName(svg)) return true;
    const title = svg.querySelector && svg.querySelector('title');
    if (title && !isDefinitionOnly(title, svg) && namesTwitter(title.textContent || '')) return true;
    if (containsLogoPath(svg, { within: svg })) return true;
    const uses = svg.querySelectorAll ? svg.querySelectorAll('use') : [];
    for (let i = 0; i < uses.length; i++) {
      if (!isDefinitionOnly(uses[i], svg) && useIsLogo(uses[i])) return true;
    }
    return false;
  }

  // When `el` is a <symbol> (or any id'd element under <defs>) that defines
  // the logo, return its id so <use> references to it can be re-checked.
  function logoDefinitionId(el) {
    if (!isElement(el)) return null;
    const id = el.getAttribute('id');
    if (!id) return null;
    const svg = el.closest ? el.closest('svg') : null;
    if (!svg) return null;
    if (tagOf(el) !== 'symbol' && !isDefinitionOnly(el, svg)) return null;
    return containsLogoPath(el) ? id : null;
  }

  function ownText(el) {
    let text = '';
    const kids = el.childNodes || [];
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].nodeType === TEXT_NODE) text += kids[i].nodeValue;
    }
    return text;
  }

  function isInteractive(el) {
    const tag = tagOf(el);
    return tag === 'a' || tag === 'button' || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'link';
  }

  // A wrapper tag that exists only to hold other content. Custom elements
  // (YouTube's <yt-icon>, <yt-share-target-renderer>) count: one that holds
  // nothing but the hidden element would be left as an empty padded box.
  function isShellTag(el) {
    const tag = tagOf(el);
    return SHELL_TAGS.has(tag) || tag.indexOf('-') !== -1;
  }

  // A short, childless label such as the "X" or "Twitter" under a share
  // icon. Hiding the icon alone would leave the word behind.
  function isLogoCaption(el, allowBare) {
    if (!isElement(el) || el.children.length !== 0) return false;
    const text = (el.textContent || '').trim();
    return text !== '' && text.length <= MAX_CAPTION_LENGTH && namesTwitter(text, { allowBare });
  }

  // Walk up through wrappers that would be left visibly empty (a lone
  // <a> inside a lone <li>, for instance), or that hold nothing else but
  // a caption naming X, so the page doesn't keep an empty padded box or
  // a stray "X" where the icon was.
  function collapseShell(el) {
    let target = el;
    for (let depth = 0; depth < MAX_SHELL_DEPTH; depth++) {
      const parent = target.parentNode;
      if (!isElement(parent) || !isShellTag(parent)) break;
      if (ownText(parent).trim() !== '') break;
      const allowBare = !looksLikeCloseControl(parent);
      let collapsible = true;
      for (let i = 0; i < parent.children.length; i++) {
        const child = parent.children[i];
        if (child !== target && !isLogoCaption(child, allowBare)) { collapsible = false; break; }
      }
      if (!collapsible) break;
      target = parent;
    }
    return target;
  }

  function matches(el) {
    if (hasBlockedUrlAttribute(el)) return true;
    if (hasTwitterName(el)) return true;
    if (isInteractive(el) && hasLogoGlyph(el.textContent || '')) return true;
    return false;
  }

  function classifyElement(node) {
    if (!isElement(node)) return null;
    const tag = tagOf(node);
    if (tag === 'symbol' || tag === 'defs') return null;
    if (tag === 'path' || tag === 'use' || tag === 'g' || tag === 'title') {
      const svg = node.closest ? node.closest('svg') : null;
      if (!svg || isDefinitionOnly(node, svg)) return null;
      return classifyElement(svg);
    }
    if (tag === 'svg') {
      return svgIsLogo(node) ? collapseShell(node) : null;
    }
    return matches(node) ? collapseShell(node) : null;
  }

  return { isBlockedUrl, BLOCKED_HOSTS, hasLogoGlyph, stripLogoGlyph, GLYPH, isLogoSvgPath, namesTwitter, classifyElement, logoDefinitionId };
});
