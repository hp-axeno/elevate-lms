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


  /** The top bar and the opening of the main area. Pair with the closing "</div>" that ends .wrap. */
  function head(title, step) {
    return '<header class="top"><h1>' + esc(title) + '</h1><p class="step">' + esc(step) + '</p></header><div class="wrap" id="main">' + previewBanner();
  }
  /** The result card. o = { pct, ok, pass, line, message, extra, retry, connected }. Bind #again yourself. */
  function result(o) {
    return '<div class="card end"><div class="endtop">' + ring(o.pct, o.ok) + '<div><h2 id="h">' + esc(o.ok ? 'You passed' : 'Not passed yet') + '</h2><p>' + esc(o.line) + '</p><p>' + esc(o.message) + '</p></div></div>'
      + (o.extra || '') + '<button class="btn ghost" id="again">' + esc(o.retry) + '</button>'
      + (o.connected ? '<p class="note">Your result has been recorded. You can close this window.</p>' : '') + '</div>';
  }
  /** A multiple-choice question with instant feedback.
      q = { prompt, options: [..], correct: index, explain }. o = { onAnswer(ok, index), next: 'Continue', onNext() }. */
  function question(el, q, o) {
    var h = '<div class="q"><p class="qp" id="qp">' + esc(q.prompt) + '</p><div class="opts" role="group" aria-labelledby="qp">';
    for (var n = 0; n < q.options.length; n++) h += '<button type="button" class="opt" data-i="' + n + '"><span class="k" aria-hidden="true">' + 'ABCDEF'.charAt(n) + '</span><span>' + esc(q.options[n]) + '</span></button>';
    el.innerHTML = h + '</div><div class="qfb" id="qfb"></div></div>';
    var bs = $$('.opt', el), answered = false;
    /** Settle the question: i is the chosen option, or -1 when time ran out. */
    function settle(i, timedOut) {
      if (answered) return; answered = true;
      var ok = i === q.correct;
      bs.forEach(function (x, k) { x.disabled = true; if (k === q.correct) { x.className += ' right'; x.insertAdjacentHTML('beforeend', '<span class="sr"> Correct answer</span>'); } else if (k === i) { x.className += ' wrong'; x.insertAdjacentHTML('beforeend', '<span class="sr"> Your answer, not correct</span>'); } });
      var fb = $('#qfb', el);
      fb.className = 'qfb show ' + (ok ? 'ok' : 'no');
      fb.innerHTML = '<p><strong>' + (timedOut ? 'Time is up.' : ok ? 'Correct.' : 'Not quite.') + '</strong> ' + esc(q.explain || '') + '</p><div id="qextra"></div>' + (o.next ? '<button type="button" class="btn" id="qnext">' + esc(o.next) + '</button>' : '');
      say((timedOut ? 'Time is up. ' : ok ? 'Correct. ' : 'Not quite. ') + (q.explain || ''));
      if (o.onAnswer) o.onAnswer(ok, i, timedOut);
      var nx = $('#qnext', el); if (nx) { nx.onclick = function () { if (o.onNext) o.onNext(); }; focus(fb); }
    }
    bs.forEach(function (b) { b.onclick = function () { settle(+b.getAttribute('data-i'), false); }; });
    return { options: bs, timeUp: function () { settle(-1, true); }, answered: function () { return answered; } };
  }
  /** A countdown. Returns { stop, add(seconds), left() }. */
  function timer(seconds, onTick, onEnd) {
    var end = Date.now() + seconds * 1000, id = 0, done = false;
    function tick() { var l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); if (onTick) onTick(l); if (l <= 0 && !done) { done = true; clearInterval(id); if (onEnd) onEnd(); } }
    id = setInterval(tick, 250); tick();
    return { stop: function () { done = true; clearInterval(id); }, add: function (s) { end += s * 1000; }, left: function () { return Math.max(0, Math.ceil((end - Date.now()) / 1000)); } };
  }

  return { head: head, result: result, question: question, timer: timer, esc: esc, $: $, $$: $$, say: say, focus: focus, load: load, save: save, previewBanner: previewBanner, ring: ring, ready: ready, onExit: onExit, reduce: reduce };
})();
