/* Shared helpers for the demo courses. ES5 only. Needs scorm-api.js first. */
var Course = (function () {
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { reduce = false; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  /** Say something to screen readers through the polite live region. */
  function say(msg) { var l = document.getElementById('live'); if (!l) return; l.textContent = ''; setTimeout(function () { l.textContent = msg; }, 40); }
  /** Move keyboard focus to an element that is not normally focusable. */
  function focus(el) { if (!el) return; el.setAttribute('tabindex', '-1'); try { el.focus(); } catch (e) { /* ignore */ } }
  /** The saved state (suspend data), or null when there is none or it is not ours. */
  function load() { try { var s = JSON.parse(Scorm.suspend() || ''); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  function save(o) { o.v = 1; Scorm.suspend(JSON.stringify(o)); }
  /** A banner shown only when no LMS was found, so nobody thinks their result was saved. */
  function previewBanner() {
    if (Scorm.connected()) return '';
    return '<p class="preview" role="note"><strong>Preview mode.</strong> No LMS was found, so your result is not saved.</p>';
  }
  /** A score ring as inline SVG. */
  function ring(pct, ok) {
    var r = 52, c = 2 * Math.PI * r, d = Math.max(0, Math.min(100, pct)) / 100 * c;
    return '<svg class="ring ' + (ok ? 'ok' : 'no') + '" viewBox="0 0 120 120" role="img" aria-label="Score ' + pct + ' percent">'
      + '<circle cx="60" cy="60" r="' + r + '" class="ring-bg"/><circle cx="60" cy="60" r="' + r + '" class="ring-fg" stroke-dasharray="' + d.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 60 60)"/>'
      + '<text x="60" y="68" text-anchor="middle" class="ring-t">' + pct + '%</text></svg>';
  }
  /** Run a function once the page is ready. */
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  /** Make sure the LMS hears about a closing window. */
  function onExit() { window.addEventListener('beforeunload', Scorm.finish); window.addEventListener('pagehide', Scorm.finish); }

  return { esc: esc, $: $, $$: $$, say: say, focus: focus, load: load, save: save, previewBanner: previewBanner, ring: ring, ready: ready, onExit: onExit, reduce: reduce };
})();
