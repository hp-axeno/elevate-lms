/* Course 3: interactive walkaround. Four drawn views, hotspots, then a quiz. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, NV = C.views.length, NH = C.hotspots.length, NQ = C.quiz.length;
  var S = fresh(); // { ph: 'intro' | 'walk' | 'quiz' | 'end', v: current view, seen: [ids], a: quiz answers }
  function fresh() { return { ph: 'intro', v: 0, seen: [], a: [] }; }
  var saved = Course.load();
  if (saved && saved.seen && saved.a) S = { ph: ['walk', 'quiz', 'end'].indexOf(saved.ph) >= 0 ? saved.ph : 'intro', v: Math.min(+saved.v || 0, NV - 1), seen: saved.seen, a: saved.a.slice(0, NQ) };
  function persist() { Course.save({ ph: S.ph, v: S.v, seen: S.seen, a: S.a }); }
  function right() { var n = 0; S.a.forEach(function (v, i) { if (v === C.quiz[i].correct) n++; }); return n; }
  function seenIn(vi) { return C.hotspots.filter(function (h) { return h.view === C.views[vi].id && S.seen.indexOf(h.id) >= 0; }).length; }
  function totalIn(vi) { return C.hotspots.filter(function (h) { return h.view === C.views[vi].id; }).length; }

  // Four original drawings of a generic SUV (simple shapes only), 640 x 360.
  var ART = {
    front: '<rect y="290" width="640" height="70" class="gd"/><path d="M120 290 L150 120 Q320 60 490 120 L520 290 Z" class="bd"/><path d="M178 128 Q320 84 462 128 L478 204 H162 Z" class="gl"/><rect x="108" y="208" width="104" height="40" rx="14" class="lt"/><rect x="428" y="208" width="104" height="40" rx="14" class="lt"/><rect x="230" y="228" width="180" height="56" rx="12" class="pn"/><circle cx="320" cy="256" r="12" class="sn"/><rect x="100" y="270" width="64" height="62" rx="10" class="ty"/><rect x="476" y="270" width="64" height="62" rx="10" class="ty"/>',
    side: '<rect y="296" width="640" height="64" class="gd"/><path d="M70 270 Q70 222 124 214 L200 130 Q232 96 290 96 H420 Q470 96 500 138 L552 206 Q584 214 586 250 V270 Z" class="bd"/><path d="M214 134 Q236 108 290 108 H340 V204 H196 Z" class="gl"/><path d="M356 108 H420 Q452 108 472 140 L498 204 H356 Z" class="gl"/><rect x="334" y="214" width="34" height="8" rx="4" class="hn"/><rect x="100" y="210" width="62" height="34" rx="10" class="pt"/><path d="M118 226 h30" class="ln"/><circle cx="170" cy="274" r="48" class="ty2"/><circle cx="170" cy="274" r="24" class="rm"/><circle cx="486" cy="274" r="48" class="ty2"/><circle cx="486" cy="274" r="24" class="rm"/>',
    rear: '<rect y="290" width="640" height="70" class="gd"/><path d="M120 290 L142 116 Q320 70 498 116 L520 290 Z" class="bd"/><path d="M180 124 Q320 92 460 124 L470 190 H170 Z" class="gl"/><rect x="104" y="196" width="76" height="30" rx="10" class="tl"/><rect x="460" y="196" width="76" height="30" rx="10" class="tl"/><rect x="250" y="236" width="140" height="42" rx="6" class="pl"/><circle cx="320" cy="214" r="9" class="sn"/><rect x="100" y="270" width="64" height="62" rx="10" class="ty"/><rect x="476" y="270" width="64" height="62" rx="10" class="ty"/>',
    inside: '<rect width="640" height="360" class="gd2"/><path d="M0 120 Q320 60 640 120 V250 H0 Z" class="ds"/><rect x="96" y="132" width="150" height="62" rx="10" class="dc"/><rect x="232" y="150" width="30" height="0"/><circle cx="170" cy="226" r="58" class="sw"/><circle cx="170" cy="226" r="40" class="sw2"/><rect x="316" y="146" width="190" height="104" rx="12" class="sc"/><path d="M336 176 h110 M336 200 h150 M336 224 h80" class="ln2"/><rect x="520" y="176" width="70" height="14" rx="7" class="vt"/><rect x="520" y="204" width="70" height="14" rx="7" class="vt"/><rect x="60" y="290" width="520" height="70" rx="20" class="cs"/>'
  };

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'walk'; persist(); render(); };
  }

  function walk() {
    Scorm.location('view-' + C.views[S.v].id);
    var cur = null;
    function draw(keepFocus) {
      var v = C.views[S.v], h = Course.head(C.title, S.seen.length + ' of ' + NH + ' hotspots visited');
      h += '<div class="tabs" role="group" aria-label="Views">'; C.views.forEach(function (w, i) { h += '<button type="button" class="tab' + (i === S.v ? ' on' : '') + '" data-v="' + i + '" aria-pressed="' + (i === S.v) + '">' + E(w.name) + ' <span class="small">' + seenIn(i) + '/' + totalIn(i) + '</span></button>'; }); h += '</div>';
      h += '<div class="stage" id="stage"><div class="car v-' + v.id + '"><svg viewBox="0 0 640 360" role="img" aria-label="' + E(v.name) + ' view of the car">' + ART[v.id] + '</svg>';
      C.hotspots.forEach(function (p) { if (p.view !== v.id) return; var s = S.seen.indexOf(p.id) >= 0; h += '<button type="button" class="hs' + (s ? ' seen' : '') + (cur === p.id ? ' open' : '') + '" data-id="' + p.id + '" style="left:' + p.x + '%;top:' + p.y + '%" aria-label="' + E(p.title) + (s ? ' (visited)' : '') + '"><span aria-hidden="true">' + (s ? '✓' : '+') + '</span></button>'; });
      h += '</div></div><div class="turn"><button type="button" class="btn ghost" id="tl">◀ Turn left</button><button type="button" class="btn ghost" id="tr">Turn right ▶</button></div>';
      var p = cur && C.hotspots.filter(function (x) { return x.id === cur; })[0];
      h += '<div class="info card" id="info" tabindex="-1" aria-live="polite">' + (p ? '<h2>' + E(p.title) + '</h2><p>' + E(p.text) + '</p>' : '<p class="small">Select a hotspot (+) on the car to read about it.</p>') + '</div>';
      var all = S.seen.length === NH;
      h += '<div class="gate">' + (all ? '<button class="btn" id="quiz">Start the quiz</button>' : '<button class="btn" id="quiz" disabled aria-describedby="why">Start the quiz</button><p class="small" id="why">Visit all ' + NH + ' hotspots to unlock the quiz (' + (NH - S.seen.length) + ' to go).</p>') + '</div></div>';
      app.innerHTML = h; bind();
      if (keepFocus) { var f = Course.$(keepFocus); if (f) f.focus(); }
    }
    function turn(d) { S.v = (S.v + d + NV) % NV; cur = null; persist(); Scorm.location('view-' + C.views[S.v].id); draw('#' + (d < 0 ? 'tl' : 'tr')); Course.say(C.views[S.v].name + ' view'); }
    function bind() {
      Course.$$('.tab').forEach(function (b) { b.onclick = function () { S.v = +b.getAttribute('data-v'); cur = null; persist(); draw('.tab.on'); Course.say(C.views[S.v].name + ' view'); }; });
      document.getElementById('tl').onclick = function () { turn(-1); }; document.getElementById('tr').onclick = function () { turn(1); };
      Course.$$('.hs').forEach(function (b) { b.onclick = function () {
        var id = b.getAttribute('data-id'); cur = id; if (S.seen.indexOf(id) < 0) S.seen.push(id); persist();
        var p = C.hotspots.filter(function (x) { return x.id === id; })[0]; draw('.hs[data-id="' + id + '"]'); Course.say(p.title + '. ' + p.text);
      }; });
      var q = document.getElementById('quiz'); q.onclick = function () { S.ph = 'quiz'; S.a = []; persist(); render(); };
      // drag the picture to turn it
      var st = document.getElementById('stage'), x0 = null;
      st.onpointerdown = function (ev) { if (ev.target.closest && ev.target.closest('.hs')) return; x0 = ev.clientX; };
      st.onpointerup = function (ev) { if (x0 == null) return; var dx = ev.clientX - x0; x0 = null; if (Math.abs(dx) > 50) turn(dx > 0 ? -1 : 1); };
      st.onpointercancel = function () { x0 = null; };
    }
    draw();
  }

  function quiz() {
    var qi = S.a.length; if (qi >= NQ) return finish();
    Scorm.location('quiz-' + (qi + 1));
    app.innerHTML = Course.head(C.title, 'Quiz · question ' + (qi + 1) + ' of ' + NQ) + '<div id="qa"></div></div>';
    Course.question(document.getElementById('qa'), C.quiz[qi], { next: qi === NQ - 1 ? 'See my result' : 'Next question',
      onAnswer: function (ok, i) { S.a[qi] = i; Scorm.interaction(qi, 'quiz-' + (qi + 1), 'abcdef'.charAt(i), ok ? 'correct' : 'wrong'); persist(); }, onNext: function () { quiz(); } });
  }
  function finish() { S.ph = 'end'; Scorm.score(right(), NQ, pass); persist(); render(); }
  function end() {
    var pct = Math.round(right() / NQ * 100), ok = pct >= pass, r = C.result;
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: 'All ' + NH + ' hotspots visited. ' + right() + ' of ' + NQ + ' quiz answers correct. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + right() + ' of ' + NQ + ' correct.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S.ph = 'quiz'; S.a = []; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'quiz') quiz(); else if (S.ph === 'walk') walk(); else intro(); }
  Course.onExit(); render();
})();
