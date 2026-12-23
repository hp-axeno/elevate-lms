/* Course 5: microlearning bursts. Mobile-first. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, N = C.bursts.length;
  var S = fresh(); // { a: picked option per burst (null = not done), ph }
  function fresh() { return { a: C.bursts.map(function () { return null; }), ph: 'intro' }; }
  var saved = Course.load();
  if (saved && saved.a && saved.a.length === N) S = { a: saved.a, ph: saved.ph === 'end' ? 'end' : saved.ph === 'list' ? 'list' : 'intro' };
  function persist() { Course.save({ a: S.a, ph: S.ph }); }
  function right() { return S.a.filter(function (v, i) { return v === C.bursts[i].check.correct; }).length; }
  function doneCount() { return S.a.filter(function (v) { return v != null; }).length; }
  function nextOpen() { for (var i = 0; i < N; i++) if (S.a[i] == null) return i; return -1; }
  function dots(n, total) { var h = '<p class="dots" role="img" aria-label="Step ' + (n + 1) + ' of ' + total + '">'; for (var i = 0; i < total; i++) h += '<i class="' + (i === n ? 'on' : i < n ? 'was' : '') + '"></i>'; return h + '</p>'; }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn block" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'list'; persist(); burst(0); };
  }

  function list() {
    var nx = nextOpen();
    var h = Course.head(C.title, doneCount() + ' of ' + N + ' bursts') + '<ol class="bursts">';
    C.bursts.forEach(function (b, i) {
      var st = S.a[i] != null ? 'done' : i === nx ? 'open' : 'wait';
      h += '<li class="burst ' + st + '"><span class="num" aria-hidden="true">' + (st === 'done' ? '✓' : i + 1) + '</span><span class="bt"><strong>' + E(b.title) + '</strong><span class="small">' + E(b.time) + (st === 'done' ? (S.a[i] === b.check.correct ? ' · correct' : ' · not quite') : '') + '</span></span>'
        + (st === 'open' ? '<button class="btn" data-b="' + i + '">Start</button>' : st === 'done' ? '<button class="btn ghost" data-b="' + i + '">Review</button>' : '') + '</li>';
    });
    app.innerHTML = h + '</ol></div>';
    Course.say(doneCount() + ' of ' + N + ' bursts complete.'); Course.focus(Course.$('.bursts'));
    Course.$$('button[data-b]').forEach(function (b) { b.onclick = function () { burst(+b.getAttribute('data-b')); }; });
  }

  function burst(bi) {
    var b = C.bursts[bi], card = 0, review = S.a[bi] != null;
    Scorm.location('burst-' + (bi + 1));
    function show() {
      var c = b.cards[card], last = card === b.cards.length - 1;
      app.innerHTML = Course.head('Burst ' + (bi + 1) + ': ' + b.title, 'Card ' + (card + 1) + ' of ' + b.cards.length) + dots(card, b.cards.length + 1)
        + '<div class="card slide"><h2 id="h">' + E(c.title) + '</h2><p class="lead">' + E(c.text) + '</p></div><div class="nav">' + (card ? '<button class="btn ghost" id="bk">Back</button>' : '<span></span>') + '<button class="btn" id="nx">' + (last ? (review ? 'See the check' : 'Check question') : 'Next') + '</button></div></div>';
      Course.focus(document.getElementById('h'));
      var bk = document.getElementById('bk'); if (bk) bk.onclick = function () { card--; show(); };
      document.getElementById('nx').onclick = function () { if (last) check(); else { card++; show(); } };
    }
    function check() {
      app.innerHTML = Course.head('Burst ' + (bi + 1) + ': ' + b.title, 'Check') + dots(b.cards.length, b.cards.length + 1) + '<div id="qa"></div></div>';
      var q = b.check;
      if (review) { app.querySelector('#qa').innerHTML = '<div class="q"><p class="qp">' + E(q.prompt) + '</p><p>Your answer: <strong>' + E(q.options[S.a[bi]]) + '</strong></p><p>Best answer: <strong>' + E(q.options[q.correct]) + '</strong></p><p>' + E(q.explain) + '</p><button class="btn" id="bl">Back to the list</button></div>';
        document.getElementById('bl').onclick = function () { render(); }; return; }
      Course.question(document.getElementById('qa'), q, {
        next: bi === N - 1 ? 'See my result' : 'Finish burst',
        onAnswer: function (ok, i) { S.a[bi] = i; Scorm.interaction(bi, b.id, 'abcdef'.charAt(i), ok ? 'correct' : 'wrong'); persist(); },
        onNext: function () { if (nextOpen() === -1) finish(); else { S.ph = 'list'; persist(); render(); } }
      });
    }
    show();
  }

  function finish() { S.ph = 'end'; Scorm.score(right(), N, pass); persist(); render(); }

  function end() {
    var pct = Math.round(right() / N * 100), ok = pct >= pass, r = C.result;
    var rev = '<h3>Your checks</h3><ul class="rev">'; C.bursts.forEach(function (b, i) { var good = S.a[i] === b.check.correct; rev += '<li><span class="chip ' + (good ? 'good' : 'bad') + '">' + (good ? 'Correct' : 'Not quite') + '</span> ' + E(b.title) + '</li>'; });
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: right() + ' of ' + N + ' correct. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: rev + '</ul>', retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + right() + ' of ' + N + ' correct.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'list'; persist(); burst(0); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'list') list(); else intro(); }
  Course.onExit(); render();
})();
