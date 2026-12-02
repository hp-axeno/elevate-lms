// Vanilla JS that ships inside every SCORM package. Kept dependency-free and ES5-safe for old LMS players.
export const SCORM_WRAPPER = String.raw`
var Scorm = (function () {
  var api = null, v = null, start = new Date();
  function find(w, name) { var n = 0; while (w && n < 12) { if (w[name]) return w[name]; if (w.parent && w.parent !== w) w = w.parent; else break; n++; } return null; }
  function locate() {
    var w = window; api = find(w, 'API_1484_11') || (w.opener && find(w.opener, 'API_1484_11'));
    if (api) { v = '2004'; return; }
    api = find(w, 'API') || (w.opener && find(w.opener, 'API')); if (api) v = '1.2';
  }
  function fmt12(ms) { var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; function p(n) { return (n < 10 ? '0' : '') + n; } return p(h) + ':' + p(m) + ':' + p(x); }
  function fmt04(ms) { var s = Math.round(ms / 1000); return 'PT' + Math.floor(s / 3600) + 'H' + Math.floor((s % 3600) / 60) + 'M' + (s % 60) + 'S'; }
  function set(k12, k04, val) { if (!api) return; if (v === '1.2' && k12) api.LMSSetValue(k12, String(val)); if (v === '2004' && k04) api.SetValue(k04, String(val)); }
  function get(k12, k04) { if (!api) return ''; return v === '1.2' ? api.LMSGetValue(k12) : api.GetValue(k04); }
  function commit() { if (!api) return; v === '1.2' ? api.LMSCommit('') : api.Commit(''); }
  return {
    init: function () { locate(); if (!api) return false; var ok = v === '1.2' ? api.LMSInitialize('') : api.Initialize('');
      var st = get('cmi.core.lesson_status', 'cmi.completion_status');
      if (st === 'not attempted' || st === 'unknown' || st === '') { set('cmi.core.lesson_status', 'cmi.completion_status', 'incomplete'); }
      return String(ok) === 'true'; },
    version: function () { return v; },
    location: function (loc) { if (loc === undefined) return get('cmi.core.lesson_location', 'cmi.location'); set('cmi.core.lesson_location', 'cmi.location', loc); commit(); },
    suspend: function (d) { if (d === undefined) return get('cmi.suspend_data', 'cmi.suspend_data'); set('cmi.suspend_data', 'cmi.suspend_data', d); commit(); },
    score: function (raw, max, passMark) {
      var pct = max ? Math.round((raw / max) * 100) : 100, passed = pct >= passMark;
      set('cmi.core.score.raw', 'cmi.score.raw', pct); set('cmi.core.score.min', 'cmi.score.min', 0); set('cmi.core.score.max', 'cmi.score.max', 100);
      set(null, 'cmi.score.scaled', (pct / 100).toFixed(2));
      set('cmi.core.lesson_status', 'cmi.success_status', passed ? 'passed' : 'failed');
      set(null, 'cmi.completion_status', 'completed');
      commit(); return { pct: pct, passed: passed };
    },
    interaction: function (i, id, type, response, correct) {
      set('cmi.interactions.' + i + '.id', 'cmi.interactions.' + i + '.id', id);
      set('cmi.interactions.' + i + '.type', 'cmi.interactions.' + i + '.type', type);
      set('cmi.interactions.' + i + '.student_response', 'cmi.interactions.' + i + '.learner_response', response);
      set('cmi.interactions.' + i + '.result', 'cmi.interactions.' + i + '.result', correct ? 'correct' : (v === '1.2' ? 'wrong' : 'incorrect'));
    },
    finish: function () { if (!api) return; var ms = new Date() - start; set('cmi.core.session_time', 'cmi.session_time', v === '1.2' ? fmt12(ms) : fmt04(ms));
      set('cmi.core.exit', 'cmi.exit', 'suspend'); commit(); v === '1.2' ? api.LMSFinish('') : api.Terminate(''); api = null; }
  };
})();`;

export const PLAYER = String.raw`
(function () {
  var D = window.COURSE, scenes = D.content.scenes, qs = D.content.quiz.questions, i = 0, root = document.getElementById('app');
  var connected = Scorm.init();
  var saved = Scorm.location(); if (saved) { for (var k = 0; k < scenes.length; k++) if (scenes[k].id === saved) i = k; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function scene(s) {
    var h = '<div class="scene a-' + (s.animation || 'rise') + '">';
    if (s.type === 'title') h += '<p class="eyebrow">Module</p><h1>' + esc(s.title) + '</h1><p class="lead">' + esc(s.body) + '</p>';
    else if (s.type === 'bullets') { h += '<h2>' + esc(s.title) + '</h2><ol class="pts">'; (s.bullets || []).forEach(function (b, n) { h += '<li style="animation-delay:' + (n * 120) + 'ms"><span>' + (n + 1) + '</span>' + esc(b) + '</li>'; }); h += '</ol>'; }
    else if (s.type === 'callout') h += '<div class="callout"><p class="eyebrow">' + esc(s.title) + '</p><p>' + esc(s.body) + '</p></div>';
    else if (s.type === 'stat' && s.stat) h += '<p class="eyebrow">' + esc(s.title) + '</p><p class="stat">' + esc(s.stat.value) + '</p><p class="lead">' + esc(s.stat.label) + '</p>';
    else if (s.type === 'comparison') { h += '<h2>' + esc(s.title) + '</h2><div class="cols">'; (s.columns || []).forEach(function (c) { h += '<div class="card"><h3>' + esc(c.heading) + '</h3><ul>' + c.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>'; }); h += '</div>'; }
    else if (s.type === 'scenario') { h += '<p class="eyebrow">' + esc(s.title || 'Scenario') + '</p><p class="lead">' + esc(s.body) + '</p>'; (s.choices || []).forEach(function (c) { h += '<button class="opt" data-best="' + (c.best ? 1 : 0) + '" data-fb="' + esc(c.feedback) + '">' + esc(c.text) + '</button>'; }); h += '<p id="fb" class="fb"></p>'; }
    else if (s.type === 'image') h += '<img src="' + esc(s.image_url) + '" alt=""><p>' + esc(s.title) + '</p>';
    else if (s.type === 'video') h += '<h2>' + esc(s.title) + '</h2><video src="' + esc(s.media_url) + '" controls style="width:100%"></video>';
    else if (s.type === 'flipcards') { h += '<h2>' + esc(s.title) + '</h2><p class="hint">Tap each card to turn it over.</p><div class="flips">'; (s.cards || []).forEach(function (c) { h += '<button class="flip"><span class="f">' + esc(c.front) + '</span><span class="b">' + esc(c.back) + '</span></button>'; }); h += '</div>'; }
    else if (s.type === 'accordion') { h += '<h2>' + esc(s.title) + '</h2>'; (s.cards || []).forEach(function (c) { h += '<details class="acc"><summary>' + esc(c.front) + '</summary><p>' + esc(c.back) + '</p></details>'; }); }
    else if (s.type === 'steps' || s.type === 'timeline') { h += '<h2>' + esc(s.title) + '</h2><ol class="steps">'; (s.cards || []).forEach(function (c, n) { h += '<li><b>' + (s.type === 'steps' ? (n + 1) + '. ' : '') + esc(c.front) + '</b><span>' + esc(c.back) + '</span></li>'; }); h += '</ol>'; }
    else if (s.type === 'hotspot') { h += '<h2>' + esc(s.title) + '</h2><div class="hs"><img src="' + esc(s.image_url) + '" alt="">'; (s.hotspots || []).forEach(function (p, n) { h += '<button class="spot" style="left:' + p.x + '%;top:' + p.y + '%" data-d="' + esc(p.label + ': ' + p.detail) + '">' + (n + 1) + '</button>'; }); h += '</div><p id="fb" class="fb"></p>'; }
    else if (s.type === 'knowledge_check' && s.check) { h += '<p class="eyebrow">Quick check</p><h2>' + esc(s.check.prompt) + '</h2>'; s.check.options.forEach(function (o) { h += '<button class="opt" data-best="' + (o.correct ? 1 : 0) + '" data-fb="' + esc(o.feedback || (o.correct ? 'Correct.' : 'Not quite.')) + '">' + esc(o.text) + '</button>'; }); h += '<p id="fb" class="fb"></p>'; }
    else h += '<h2>' + esc(s.title) + '</h2><p class="lead pre">' + esc(s.body) + '</p>';
    return h + '</div>';
  }
  function lesson() {
    var s = scenes[i];
    root.innerHTML = '<div class="bar"><div style="width:' + ((i + 1) / (scenes.length + 1) * 100) + '%"></div></div><main>' + scene(s) + '</main><nav><button id="prev" ' + (i ? '' : 'disabled') + '>Back</button><span>' + (i + 1) + ' / ' + scenes.length + '</span><button id="next" class="primary">' + (i === scenes.length - 1 ? 'Start quiz' : 'Next') + '</button></nav>';
    document.getElementById('prev').onclick = function () { i--; lesson(); };
    document.getElementById('next').onclick = function () { if (i === scenes.length - 1) return quiz(); i++; lesson(); };
    var opts = root.querySelectorAll('.opt'); for (var n = 0; n < opts.length; n++) opts[n].onclick = function () { for (var m = 0; m < opts.length; m++) { opts[m].disabled = true; if (opts[m].getAttribute('data-best') === '1') opts[m].className += ' ok'; } if (this.getAttribute('data-best') !== '1') this.className += ' bad'; document.getElementById('fb').textContent = this.getAttribute('data-fb'); };
    var fl = root.querySelectorAll('.flip'); for (var q = 0; q < fl.length; q++) fl[q].onclick = function () { this.className = this.className.indexOf(' on') >= 0 ? 'flip' : 'flip on'; };
    var sp = root.querySelectorAll('.spot'); for (var q2 = 0; q2 < sp.length; q2++) sp[q2].onclick = function () { this.className = 'spot seen'; document.getElementById('fb').textContent = this.getAttribute('data-d'); };
    Scorm.location(s.id); Scorm.suspend(JSON.stringify({ scene: i }));
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function grade(q, r) { if (r == null) return false; if (q.type === 'multi') return same((r || []).slice().sort(), q.correct.slice().sort()); if (q.type === 'match' || q.type === 'ordering') return same(r, q.correct); return r === q.correct[0]; }
  function quiz() {
    var n = 0, raw = 0, max = 0, combo = 0, answers = {};
    function show() {
      var q = qs[n]; if (!q) return result();
      var h = '<div class="quiz"><div class="qhead"><span>' + (n + 1) + ' / ' + qs.length + '</span><span>' + (combo > 1 ? '🔥 Combo x' + combo + ' · ' : '') + raw + ' pts</span></div><h2>' + esc(q.prompt) + '</h2><div class="opts">';
      if (q.type === 'multi') { (q.options || []).forEach(function (o) { h += '<label class="opt"><input type="checkbox" value="' + o.id + '"> ' + esc(o.text) + '</label>'; }); h += '</div><button id="lock" class="primary">Lock in</button>'; }
      else if (q.type === 'match') { (q.left_options || []).forEach(function (l) { h += '<label class="opt">' + esc(l.text) + ' <select data-l="' + l.id + '"><option value="">Choose…</option>' + q.right_options.map(function (r) { return '<option value="' + r.id + '">' + esc(r.text) + '</option>'; }).join('') + '</select></label>'; }); h += '</div><button id="lock" class="primary">Lock in</button>'; }
      else if (q.type === 'ordering') { h += '<p class="hint">Type the order as numbers, e.g. 2,1,3</p>'; (q.options || []).forEach(function (o, k) { h += '<div class="opt">' + (k + 1) + '. ' + esc(o.text) + '</div>'; }); h += '<input id="ord" class="inp"></div><button id="lock" class="primary">Lock in</button>'; }
      else { (q.options || []).forEach(function (o) { h += '<button class="opt" data-id="' + o.id + '">' + esc(o.text) + '</button>'; }); h += '</div>'; }
      root.innerHTML = h + '<p id="fb" class="fb"></p></div>';
      function commit(r) {
        var ok = grade(q, r), pts = q.points || 10; max += pts; if (ok) { raw += pts; combo++; } else combo = 0; answers[q.id] = r;
        Scorm.interaction(n, q.id, q.type === 'true_false' ? 'true-false' : q.type === 'match' ? 'matching' : q.type === 'ordering' ? 'sequencing' : 'choice', JSON.stringify(r), ok);
        var fb = document.getElementById('fb'); fb.className = 'fb ' + (ok ? 'ok' : 'bad'); fb.textContent = (ok ? 'Correct! ' : 'Not quite. ') + (q.explanation || '');
        var b = root.querySelectorAll('button.opt'); for (var m = 0; m < b.length; m++) { b[m].disabled = true; if (q.correct.indexOf(b[m].getAttribute('data-id')) >= 0) b[m].className += ' ok'; }
        setTimeout(function () { n++; show(); }, 1500);
      }
      var bs = root.querySelectorAll('button.opt'); for (var m = 0; m < bs.length; m++) bs[m].onclick = function () { if (this.getAttribute('data-id') && !this.disabled) { this.className += ' picked'; commit(this.getAttribute('data-id')); } };
      var lock = document.getElementById('lock'); if (lock) lock.onclick = function () {
        lock.disabled = true;
        if (q.type === 'multi') { var c = root.querySelectorAll('input:checked'), r = []; for (var k = 0; k < c.length; k++) r.push(c[k].value); commit(r); }
        else if (q.type === 'match') { var s = root.querySelectorAll('select'), mm = {}; for (var k = 0; k < s.length; k++) mm[s[k].getAttribute('data-l')] = s[k].value; commit(mm); }
        else { var ord = document.getElementById('ord').value.split(',').map(function (x) { var o = q.options[parseInt(x, 10) - 1]; return o ? o.id : null; }); commit(ord); }
      };
    }
    function result() {
      var r = Scorm.score(raw, max, D.pass_mark);
      root.innerHTML = '<div class="result ' + (r.passed ? 'pass' : 'fail') + '"><p class="ring">' + r.pct + '%</p><h1>' + (r.passed ? 'Module complete!' : 'Not quite yet') + '</h1><p class="lead">Pass mark ' + D.pass_mark + '%.' + (connected ? ' Your result has been sent to your LMS.' : ' (No LMS detected — preview mode.)') + '</p>' +
        (r.passed ? '' : '<button id="again" class="primary">Review and retry</button>') + '</div>';
      if (r.passed && window.confetti) window.confetti();
      var a = document.getElementById('again'); if (a) a.onclick = function () { i = 0; lesson(); };
    }
    show();
  }
  window.addEventListener('beforeunload', function () { Scorm.finish(); });
  window.addEventListener('pagehide', function () { Scorm.finish(); });
  lesson();
})();`;

export const CONFETTI = String.raw`window.confetti=function(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var c=document.createElement('canvas');c.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9';document.body.appendChild(c);var x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;var p=[];for(var i=0;i<120;i++)p.push({x:innerWidth/2,y:innerHeight/3,vx:(Math.random()-.5)*14,vy:-Math.random()*14-4,r:Math.random()*6,c:['#C9A227','#27455C','#7FB8E3','#E7E2DB'][i%4]});var t=0;(function f(){x.clearRect(0,0,c.width,c.height);p.forEach(function(q){q.vy+=.35;q.x+=q.vx;q.y+=q.vy;x.fillStyle=q.c;x.fillRect(q.x,q.y,8,10)});if(++t<160)requestAnimationFrame(f);else c.remove()})()};`;
