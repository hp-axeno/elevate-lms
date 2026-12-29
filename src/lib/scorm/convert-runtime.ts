// The JavaScript and CSS that ship inside a package made by "Make it SCORM". Plain ES5 so old LMS players can run it.
// Kept as strings, like runtime.ts. The completion rules live in `Track` (pure logic, no page access) so they can be tested by running the string in a sandbox;
// the small shells below only connect `Track` to the page.

/** Talks to the LMS (SCORM 1.2 or 2004, found by walking up the window chain) and exposes `Track`, the completion rules. */
export const LMS_LITE = String.raw`
var Lms = (function () {
  var api = null, ver = null, t0 = new Date(), over = false, done = false;
  function find(w, n) { var k = 0; try { while (w && k < 12) { if (w[n]) return w[n]; if (w.parent && w.parent !== w) w = w.parent; else break; k++; } } catch (e) {} return null; }
  function locate() {
    var w = window;
    api = find(w, 'API_1484_11') || (w.opener && find(w.opener, 'API_1484_11'));
    if (api) { ver = '2004'; return; }
    api = find(w, 'API') || (w.opener && find(w.opener, 'API'));
    if (api) ver = '1.2';
  }
  function set(a, b, v) { if (!api) return; try { if (ver === '1.2') api.LMSSetValue(a, String(v)); else api.SetValue(b, String(v)); } catch (e) {} }
  function get(a, b) { if (!api) return ''; try { return String(ver === '1.2' ? api.LMSGetValue(a) : api.GetValue(b)); } catch (e) { return ''; } }
  function commit() { if (!api) return; try { if (ver === '1.2') api.LMSCommit(''); else api.Commit(''); } catch (e) {} }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function time(ms) { var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return ver === '1.2' ? p2(h) + ':' + p2(m) + ':' + p2(x) : 'PT' + h + 'H' + m + 'M' + x + 'S'; }
  return {
    init: function () {
      locate(); if (!api) return false;
      var ok = ver === '1.2' ? api.LMSInitialize('') : api.Initialize('');
      var st = get('cmi.core.lesson_status', 'cmi.completion_status');
      if (st === '' || st === 'not attempted' || st === 'unknown') set('cmi.core.lesson_status', 'cmi.completion_status', 'incomplete');
      return String(ok) === 'true';
    },
    connected: function () { return !!api; },
    isComplete: function () { var s = get('cmi.core.lesson_status', 'cmi.completion_status'); return s === 'completed' || s === 'passed'; },
    complete: function () { if (done) return; done = true; set('cmi.core.lesson_status', 'cmi.completion_status', 'completed'); commit(); },
    bookmark: function (v) { if (v === undefined) return get('cmi.core.lesson_location', 'cmi.location'); set('cmi.core.lesson_location', 'cmi.location', v); },
    data: function (v) { if (v === undefined) return get('cmi.suspend_data', 'cmi.suspend_data'); set('cmi.suspend_data', 'cmi.suspend_data', String(v).slice(0, 3800)); },
    save: commit,
    finish: function () {
      if (!api || over) return; over = true;
      set('cmi.core.session_time', 'cmi.session_time', time(new Date() - t0));
      if (!done) set('cmi.core.exit', 'cmi.exit', 'suspend'); else if (ver === '2004') set(null, 'cmi.exit', 'normal');
      commit();
      try { if (ver === '1.2') api.LMSFinish(''); else api.Terminate(''); } catch (e) {}
      api = null;
    }
  };
})();

var Track = (function () {
  function mergeRanges(r) {
    r = r.slice().sort(function (a, b) { return a[0] - b[0]; }); var out = [];
    for (var i = 0; i < r.length; i++) {
      var l = out[out.length - 1];
      if (l && r[i][0] <= l[1] + 0.5) { if (r[i][1] > l[1]) l[1] = r[i][1]; } else out.push([r[i][0], r[i][1]]);
    }
    return out;
  }
  function web(cfg, saved) {
    saved = saved || {};
    var s = { visited: {}, bottom: !!saved.b, secs: saved.s || 0, done: !!saved.d, blind: false };
    var v = saved.v || []; for (var i = 0; i < v.length; i++) s.visited[v[i]] = 1;
    function count() { var n = 0, k; for (k in s.visited) if (s.visited.hasOwnProperty(k)) n++; return n; }
    function left() { return Math.max(0, cfg.minSeconds - s.secs); }
    function ready() { if (cfg.mode === 'button' || s.blind) return false; return (cfg.mode === 'pages' ? count() >= cfg.pages : s.bottom) && left() === 0; }
    var self = {
      state: s,
      visit: function (i) { if (i >= 0 && i < cfg.pages) s.visited[i] = 1; },
      reachedBottom: function () { s.bottom = true; },
      cannotMeasure: function () { s.blind = true; },
      tick: function () { s.secs++; },
      manual: function () { return !s.done && (cfg.mode === 'button' || s.blind); },
      canPress: function () { return self.manual() && left() === 0; },
      check: function () { if (s.done) return false; if (ready()) { s.done = true; return true; } return false; },
      press: function () { if (!self.canPress()) return false; s.done = true; return true; },
      status: function () {
        if (s.done) return 'Complete. You can keep reading or close this window.';
        var l = left(), tail = l ? ' Please stay for ' + l + ' more second' + (l === 1 ? '' : 's') + '.' : '';
        if (s.blind) return 'This content cannot be tracked automatically. Press "Mark as complete" when you have finished.' + tail;
        if (cfg.mode === 'button') return 'Press "Mark as complete" when you have finished.' + tail;
        if (cfg.mode === 'pages') return 'Pages visited: ' + Math.min(count(), cfg.pages) + ' of ' + cfg.pages + '.' + tail;
        return (s.bottom ? 'You have reached the end.' : 'Scroll to the end to finish.') + tail;
      },
      save: function () { var out = [], k; for (k in s.visited) if (s.visited.hasOwnProperty(k)) out.push(Number(k)); return { v: out, b: s.bottom ? 1 : 0, s: s.secs, d: s.done ? 1 : 0 }; }
    };
    return self;
  }
  function video(cfg, saved) {
    saved = saved || {};
    var ranges = mergeRanges(saved.r || []), last = null, dur = 0, done = !!saved.d;
    function covered() { var t = 0; for (var i = 0; i < ranges.length; i++) t += ranges[i][1] - ranges[i][0]; return t; }
    var self = {
      duration: function (d) { if (d > 0 && isFinite(d)) dur = d; },
      seek: function () { last = null; },
      time: function (t) { if (last !== null && t >= last && t - last <= 2) ranges = mergeRanges(ranges.concat([[last, t]])); last = t; },
      fraction: function () { return dur ? Math.min(1, covered() / dur) : 0; },
      check: function () { if (done || !dur) return false; if (self.fraction() >= cfg.threshold) { done = true; return true; } return false; },
      done: function () { return done; },
      status: function () { return done ? 'Complete.' : 'Watched ' + Math.floor(self.fraction() * 100) + '%. Watch at least ' + Math.round(cfg.threshold * 100) + '% to finish.'; },
      save: function () { var r = []; for (var i = 0; i < ranges.length && i < 60; i++) r.push([Math.round(ranges[i][0] * 10) / 10, Math.round(ranges[i][1] * 10) / 10]); return { r: r, d: done ? 1 : 0 }; }
    };
    return self;
  }
  function pdf(cfg, saved) {
    saved = saved || {};
    var page = Math.min(Math.max(saved.p || 0, 0), cfg.total - 1), done = !!saved.d;
    var self = {
      page: function () { return page; },
      go: function (n) { page = Math.min(Math.max(n, 0), cfg.total - 1); if (!done && page === cfg.total - 1) { done = true; return true; } return false; },
      done: function () { return done; },
      status: function () { return done ? 'Complete: you have reached the last page.' : 'Go to the last page to finish.'; },
      save: function () { return { p: page, d: done ? 1 : 0 }; }
    };
    return self;
  }
  return { web: web, video: video, pdf: pdf };
})();
`;

const READ_SAVED = String.raw`
  var saved = {}; try { saved = JSON.parse(Lms.data() || '{}') || {}; } catch (e) { saved = {}; }
  if (Lms.isComplete()) saved.d = 1;
  function persist() { try { Lms.data(JSON.stringify(T.save())); Lms.save(); } catch (e) {} }
  window.addEventListener('beforeunload', function () { persist(); Lms.finish(); });
  window.addEventListener('pagehide', function () { persist(); Lms.finish(); });
`;

/** Zipped web content: the content sits in a frame under a thin bar that shows progress and, when needed, a "Mark as complete" button. */
export const WEB_SHELL = String.raw`
(function () {
  var C = window.CONVERT, frame = document.getElementById('c'), msg = document.getElementById('st'), btn = document.getElementById('mk');
  Lms.init();
  var T;
` + READ_SAVED + String.raw`
  T = Track.web(C, saved);
  var root = location.pathname.replace(/[^\/]*$/, '') + 'content/';
  try { root = decodeURIComponent(root); } catch (e) {}
  function show() { msg.textContent = T.status(); btn.hidden = !T.manual(); btn.disabled = !T.canPress(); }
  function finish() { Lms.complete(); persist(); show(); }
  function after() { if (T.check()) finish(); else show(); }
  function pageIndex() {
    var p = frame.contentWindow.location.pathname; try { p = decodeURIComponent(p); } catch (e) {}
    if (p.indexOf(root) !== 0) return -1;
    return C.list.indexOf(p.slice(root.length));
  }
  function watch() {
    try {
      var w = frame.contentWindow, d = w.document, el = d.scrollingElement || d.documentElement;
      var test = function () { if (el.scrollTop + w.innerHeight >= el.scrollHeight - 24) { T.reachedBottom(); after(); } };
      w.addEventListener('scroll', test, { passive: true }); w.addEventListener('resize', test);
      setTimeout(test, 400); setTimeout(test, 2000);
    } catch (e) { T.cannotMeasure(); show(); }
  }
  frame.addEventListener('load', function () {
    var i; try { i = pageIndex(); } catch (e) { T.cannotMeasure(); show(); return; }
    T.visit(i); watch(); after(); persist();
  });
  setInterval(function () { if (document.visibilityState !== 'hidden') { T.tick(); after(); if (T.state.secs % 10 === 0) persist(); } }, 1000);
  btn.addEventListener('click', function () { if (T.press()) finish(); });
  show();
  frame.src = 'content/' + C.launch;
})();`;

/** One video file: complete when enough of it has really been played (skipping ahead does not count). */
export const VIDEO_SHELL = String.raw`
(function () {
  var C = window.CONVERT, v = document.getElementById('v'), msg = document.getElementById('st');
  Lms.init();
  var T;
` + READ_SAVED + String.raw`
  T = Track.video(C, saved);
  var pos = parseFloat(Lms.bookmark()) || 0;
  function show() { msg.textContent = T.status(); }
  v.addEventListener('loadedmetadata', function () {
    T.duration(v.duration);
    if (pos > 0 && pos < v.duration - 2) { try { v.currentTime = pos; } catch (e) {} }
    show();
  });
  v.addEventListener('timeupdate', function () {
    if (!v.seeking && !v.paused) T.time(v.currentTime);
    if (T.check()) { Lms.complete(); persist(); }
    show();
  });
  v.addEventListener('ended', function () { T.time(v.duration); if (T.check()) { Lms.complete(); persist(); } show(); });
  v.addEventListener('seeking', function () { T.seek(); });
  v.addEventListener('pause', function () { T.seek(); persist(); });
  v.addEventListener('play', function () { T.seek(); });
  setInterval(function () { if (!v.paused) { Lms.bookmark(String(Math.floor(v.currentTime))); persist(); } }, 5000);
  show();
})();`;

/** A PDF turned into page pictures: Previous and Next, complete on the last page. */
export const PDF_SHELL = String.raw`
(function () {
  var C = window.CONVERT, img = document.getElementById('pg'), prev = document.getElementById('prev'), next = document.getElementById('next'), cnt = document.getElementById('cnt'), msg = document.getElementById('st');
  Lms.init();
  var T;
` + READ_SAVED + String.raw`
  T = Track.pdf(C, saved);
  var n = T.page();
  function draw() {
    img.src = 'pages/' + C.names[n]; img.alt = 'Page ' + (n + 1) + ' of ' + C.total;
    cnt.textContent = 'Page ' + (n + 1) + ' of ' + C.total; prev.disabled = n === 0; next.disabled = n === C.total - 1;
    if (T.go(n)) Lms.complete();
    msg.textContent = T.status(); Lms.bookmark(String(n)); persist();
    if (n + 1 < C.total) { var pre = new Image(); pre.src = 'pages/' + C.names[n + 1]; }
  }
  prev.addEventListener('click', function () { if (n > 0) { n--; draw(); } });
  next.addEventListener('click', function () { if (n < C.total - 1) { n++; draw(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') prev.click(); else if (e.key === 'ArrowRight') next.click(); });
  draw();
})();`;

export const SHELL_CSS = `*{box-sizing:border-box}html,body{height:100%}body{margin:0;font-family:system-ui,"Segoe UI",Roboto,sans-serif;color:#1E1E1E;background:#F3F1ED;display:flex;flex-direction:column}
header.bar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding:10px 16px;background:#fff;border-bottom:1px solid #E7E2DB}
header.bar strong{font-weight:600}#st{color:#444;font-size:14px;flex:1;min-width:200px}
button{font:inherit;padding:8px 16px;border-radius:3px;border:1px solid #1E1E1E;background:#fff;color:#1E1E1E;cursor:pointer}button:hover:not(:disabled){background:#eee}button.primary{background:#1E1E1E;color:#fff}button:disabled{opacity:.45;cursor:not-allowed}
button:focus-visible,video:focus-visible{outline:2px solid #27455C;outline-offset:2px}
iframe#c{flex:1;width:100%;border:0;background:#fff}
main.media{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px}video{max-width:100%;max-height:75vh;background:#000}
img#pg{max-width:100%;max-height:calc(100vh - 150px);background:#fff;box-shadow:0 1px 6px #0003}footer.nav{display:flex;gap:12px;align-items:center;justify-content:center;padding:10px;background:#fff;border-top:1px solid #E7E2DB}`;
