/* Course 8: live competitive quiz. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, NQ = C.questions.length;
  var S = fresh(); // { ph, q, pts, c, st (streak), bs (best streak), u: {fifty,time,swap}, sp (spares used), a: right-or-wrong per question, extra }
  function fresh() { return { ph: 'intro', q: 0, pts: 0, c: 0, st: 0, bs: 0, u: { fifty: false, time: false, swap: false }, sp: 0, a: [], extra: false }; }
  var saved = Course.load();
  if (saved && typeof saved.q === 'number' && saved.u && saved.a) S = { ph: saved.ph === 'play' || saved.ph === 'end' ? saved.ph : 'intro', q: saved.q, pts: saved.pts || 0, c: saved.c || 0, st: saved.st || 0, bs: saved.bs || 0, u: saved.u, sp: saved.sp || 0, a: saved.a, extra: !!saved.extra };
  function persist() { Course.save({ ph: S.ph, q: S.q, pts: S.pts, c: S.c, st: S.st, bs: S.bs, u: S.u, sp: S.sp, a: S.a, extra: S.extra }); }
  var Q = C.questions.slice(); // the questions in play (a swap replaces one with a spare)
  function limit() { return C.secondsPerQuestion * (S.extra ? C.extraTimeFactor : 1); }

  // The rivals' running scores are worked out from their final scores, so the table moves like a live game.
  function table(afterQ) {
    var rows = C.rivals.map(function (r) { return { name: r.name, pts: Math.round(r.final * afterQ / NQ), me: false }; });
    rows.push({ name: 'You', pts: S.pts, me: true });
    rows.sort(function (a, b) { return b.pts - a.pts || (a.me ? -1 : 1); });
    return rows;
  }
  function board(afterQ) {
    var rows = table(afterQ), h = '<ol class="lb" aria-label="Leaderboard">';
    rows.forEach(function (r, i) { h += '<li class="' + (r.me ? 'me' : '') + '"><span class="pos">' + (i + 1) + '</span><span class="nm">' + E(r.name) + '</span><span class="pt">' + r.pts + '</span></li>'; });
    return h + '</ol>';
  }
  function rank(afterQ) { var rows = table(afterQ); for (var i = 0; i < rows.length; i++) if (rows[i].me) return i + 1; return rows.length; }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p>'
      + '<label class="chk"><input type="checkbox" id="xt"' + (S.extra ? ' checked' : '') + '> ' + E(n.extraTime) + '</label><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { var x = document.getElementById('xt').checked; S = fresh(); S.extra = x; S.ph = 'play'; persist(); render(); };
  }

  var tm = null;
  function play() {
    if (S.q >= NQ) return finish();
    var qi = S.q, lim = limit(), left = lim; Scorm.location('question-' + (qi + 1));
    app.innerHTML = Course.head(C.title, 'Question ' + (qi + 1) + ' of ' + NQ) + '<div class="hud"><p class="time" id="tm" role="timer" aria-live="off"></p><p class="score">Points <strong id="pt">' + S.pts + '</strong></p><p class="streak" id="sk">' + (S.st > 1 ? 'Streak ' + S.st : '') + '</p></div>'
      + '<div class="bar" aria-hidden="true"><i id="tb" style="width:100%"></i></div>'
      + '<div class="live"><div id="qa"></div><aside><h2 class="sh">Leaderboard</h2><div id="lb">' + board(qi) + '</div></aside></div>'
      + '<div class="life" role="group" aria-label="Lifelines"><button class="btn ghost" id="l1"' + (S.u.fifty ? ' disabled' : '') + '>' + E(C.lifelines.fifty) + '</button><button class="btn ghost" id="l2"' + (S.u.time ? ' disabled' : '') + '>' + E(C.lifelines.time) + '</button><button class="btn ghost" id="l3"' + (S.u.swap || S.sp >= C.spares.length ? ' disabled' : '') + '>' + E(C.lifelines.swap) + '</button></div></div>';
    var tmEl = document.getElementById('tm'), tb = document.getElementById('tb'), total = lim, ctl = null, over = false;
    function paint(l) { left = l; tmEl.textContent = 'Time left ' + l + 's'; tb.style.width = Math.min(100, l / total * 100) + '%'; tb.className = l <= 5 ? 'low' : ''; }
    function ask() {
      ctl = Course.question(document.getElementById('qa'), Q[qi], { next: qi === NQ - 1 ? 'See the results' : 'Next question', onAnswer: answered, onNext: function () { S.q++; persist(); play(); } });
    }
    function answered(ok, i, timedOut) {
      over = true; if (tm) tm.stop();
      var gain = 0, parts = '';
      if (ok) {
        S.c++; S.st++; S.bs = Math.max(S.bs, S.st);
        var tbn = Math.floor(left / total * C.timeBonusMax), sb = Math.min(C.streakBonusMax, (S.st - 1) * C.streakBonus);
        gain = C.basePoints + tbn + sb; parts = C.basePoints + ' for the answer' + (tbn ? ', +' + tbn + ' for speed' : '') + (sb ? ', +' + sb + ' for your streak of ' + S.st : '');
      } else S.st = 0;
      S.pts += gain; S.a[qi] = ok ? 1 : 0; persist();
      Scorm.interaction(qi, 'question-' + (qi + 1), i < 0 ? 'x' : 'abcd'.charAt(i), ok ? 'correct' : 'wrong');
      document.getElementById('pt').textContent = S.pts; document.getElementById('sk').textContent = S.st > 1 ? 'Streak ' + S.st : '';
      document.getElementById('lb').innerHTML = board(qi + 1);
      var ex = document.getElementById('qextra'); if (ex) ex.innerHTML = '<p class="gain">' + (ok ? '+' + gain + ' points (' + parts + ').' : (timedOut ? 'No points this time.' : 'No points this time. Your streak is reset.')) + ' You are now ' + ordinal(rank(qi + 1)) + '.</p>';
      Course.say((ok ? 'Plus ' + gain + ' points. ' : 'No points. ') + 'You are now ' + ordinal(rank(qi + 1)) + '.');
      ['l1', 'l2', 'l3'].forEach(function (id) { document.getElementById(id).disabled = true; });
    }
    ask();
    tm = Course.timer(lim, function (l) { paint(l); if (l === 10 || l === 5) Course.say(l + ' seconds'); }, function () { if (!over && ctl) ctl.timeUp(); });
    document.getElementById('l1').onclick = function () { if (over || S.u.fifty) return; S.u.fifty = true; this.disabled = true; var wrong = []; ctl.options.forEach(function (b, k) { if (k !== Q[qi].correct) wrong.push(b); }); wrong.slice(0, 2).forEach(function (b) { b.disabled = true; b.className += ' gone'; b.setAttribute('aria-label', 'Removed by 50:50'); }); persist(); Course.say('Two wrong answers removed'); };
    document.getElementById('l2').onclick = function () { if (over || S.u.time) return; S.u.time = true; this.disabled = true; total += 10; tm.add(10); persist(); Course.say('Ten seconds added'); };
    document.getElementById('l3').onclick = function () { if (over || S.u.swap || S.sp >= C.spares.length) return; S.u.swap = true; Q[qi] = C.spares[S.sp++]; persist(); if (tm) tm.stop(); play(); Course.say('Question swapped'); };
  }
  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }

  function finish() { if (tm) tm.stop(); S.ph = 'end'; Scorm.score(S.c, NQ, pass); persist(); render(); }

  function end() {
    var pct = Math.round(S.c / NQ * 100), ok = pct >= pass, r = C.result, rk = rank(NQ);
    var extra = '<h3>Final leaderboard</h3>' + board(NQ) + '<p>You finished <strong>' + ordinal(rk) + '</strong> of ' + (C.rivals.length + 1) + ' with ' + S.pts + ' points. Best streak: ' + S.bs + '.</p>';
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: S.c + ' of ' + NQ + ' correct. ' + S.pts + ' points. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: extra, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + 'You finished ' + ordinal(rk) + '.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { var x = S.extra; S = fresh(); S.extra = x; S.ph = 'play'; Q = C.questions.slice(); persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'play') play(); else intro(); }
  Course.onExit(); render();
})();
