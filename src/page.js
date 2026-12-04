// X Blocker page-world helper. Runs in the page's own JavaScript world
// (manifest "world": "MAIN") because the isolated world cannot see the
// page's Element.prototype. It does one thing: when a page attaches a
// shadow root to an element already in the document, it marks the host
// with data-xb-shadow so the isolated-world MutationObserver in content.js
// notices and sweeps the new root.
//
// Hosts that are not yet connected are left untouched. The isolated world
// sweeps them when they are inserted (content.js checks el.shadowRoot), and
// marking them here would break custom elements: one that calls
// attachShadow in its constructor must come out of document.createElement
// with no attributes, otherwise the browser reports NotSupportedError and
// substitutes an inert HTMLUnknownElement, and pages built from such
// components fail to render at all.
(function () {
  'use strict';
  const proto = typeof Element !== 'undefined' && Element.prototype;
  if (!proto || !proto.attachShadow || proto.attachShadow.__xblocker) return;
  const native = proto.attachShadow;
  function attachShadow(init) {
    const root = native.call(this, init);
    if (this.isConnected) {
      try { this.setAttribute('data-xb-shadow', ''); } catch (_) { /* exotic host */ }
    }
    return root;
  }
  attachShadow.__xblocker = true;
  try {
    Object.defineProperty(proto, 'attachShadow', { value: attachShadow, configurable: true, writable: true });
  } catch (_) { /* frozen prototype: shadow roots fall back to load-time sweeps */ }
})();
