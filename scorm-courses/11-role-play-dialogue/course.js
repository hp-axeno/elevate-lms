/* Course 11: role-play dialogue trainer (chat style). Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, NT = C.turns.length, max = 0;
  C.turns.forEach(function (t) { var b = 0; t.choices.forEach(function (c) { b = Math.max(b, c.points); }); max += b; });
  var S = fresh(); // { t: turn index, k: chosen index per turn, ph }
  function fresh() { return { t: 0, k: [], ph: 'intro' }; }
  var saved = Course.load();
  if (saved && typeof saved.t === 'number' && saved.t <= NT && saved.k) S = { t: saved.t, k: saved.k, ph: saved.ph === 'end' ? 'end' : saved.ph === 'talk' ? 'talk' : 'intro' };
  function persist() { Course.save({ t: S.t, k: S.k, ph: S.ph }); }
  function pts() { var p = 0; S.k.forEach(function (n, i) { p += C.turns[i].choices[n].points; }); return p; }
  function says(i) { var t = C.turns[i], prev = i ? C.turns[i - 1].choices[S.k[i - 1]].points : 2; return t.says.any || t.says[prev === 2 ? 'good' : prev === 1 ? 'ok' : 'poor']; }
  function msg(who, text, extra, isNew) {
    var me = who === 'you';
    return '<li class="m ' + (me ? 'you' : 'them') + (isNew ? ' new' : '') + '"><div class="b"><p class="w">' + (me ? 'You' : E(C.customer.name)) + '</p><p>' + E(text) + '</p></div>' + (extra || '') + '</li>';
  }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p><strong>' + E(C.customer.name) + '</strong> – ' + E(C.customer.role) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'talk'; persist(); render(); };
  }

  function talk() {
    var ti = S.t; if (ti >= NT) return finish();
    var t = C.turns[ti], log = '';
    Scorm.location('turn-' + (ti + 1));
    var hist = ti ? '<li class="earlier">' + ti + ' earlier ' + (ti === 1 ? 'turn' : 'turns') + ' done. Points so far: ' + pts() + '.</li>' : '';
    function frame(inner, action) {
      app.innerHTML = Course.head(C.title, 'Turn ' + (ti + 1) + ' of ' + NT) + '<div class="chatwrap"><ul class="log" aria-live="polite">' + hist + inner + '</ul></div><div class="act">' + action + '</div></div>';
      var l = Course.$('.log li:last-child'); if (l && l.scrollIntoView) l.scrollIntoView({ block: 'nearest', behavior: Course.reduce ? 'auto' : 'smooth' });
    }
    var opening = msg('them', says(ti), '', true);
    var h = '<fieldset class="choices"><legend>How do you reply?</legend>'; t.choices.forEach(function (c, n) { h += '<button type="button" class="opt" data-i="' + n + '"><span class="k" aria-hidden="true">' + 'ABC'.charAt(n) + '</span><span>' + E(c.text) + '</span></button>'; }); h += '</fieldset>';
    frame(opening, h);
    Course.$$('.opt').forEach(function (b) { b.onclick = function () { pick(+b.getAttribute('data-i')); }; });
    function pick(n) {
      var c = t.choices[n]; S.k[ti] = n; Scorm.interaction(ti, 'turn-' + (ti + 1), 'abc'.charAt(n), c.points === 2 ? 'correct' : c.points === 1 ? 'neutral' : 'wrong'); persist();
      var base = msg('them', says(ti)) + msg('you', c.text, '', true);
      frame(base + '<li class="typing" id="ty"><span class="dotty"><i></i><i></i><i></i></span><span class="sr">' + E(C.customer.name) + ' is typing</span></li>', '');
      setTimeout(function () {
        var tag = c.points === 2 ? ['good', 'Strong reply'] : c.points === 1 ? ['mid', 'Acceptable reply'] : ['bad', 'Weak reply'];
        var coach = '<div class="card coach"><h2 id="h"><span class="chip ' + tag[0] + '">' + tag[1] + '</span> <span class="small">' + c.points + ' of 2 points</span></h2><p>' + E(c.coach) + '</p><button class="btn" id="nx">' + (ti === NT - 1 ? 'See my result' : 'Next turn') + '</button></div>';
        frame(base + msg('them', c.reply, '', true), coach);
        Course.say(tag[1] + '. ' + c.coach); Course.focus(document.getElementById('h'));
        document.getElementById('nx').onclick = function () { S.t = ti + 1; persist(); if (S.t >= NT) finish(); else talk(); };
      }, Course.reduce ? 0 : 900);
    }
  }

  function finish() { S.ph = 'end'; Scorm.score(pts(), max, pass); persist(); render(); }

  function end() {
    var pct = max ? Math.round(pts() / max * 100) : 0, ok = pct >= pass, r = C.result;
    var rev = '<h3>' + E(r.reviewHeading) + '</h3><ol class="rev">';
    C.turns.forEach(function (t, i) { var c = t.choices[S.k[i]] || t.choices[0], bestC = t.choices[0]; t.choices.forEach(function (x) { if (x.points > bestC.points) bestC = x; });
      rev += '<li><span class="chip ' + (c.points === 2 ? 'good' : c.points === 1 ? 'mid' : 'bad') + '">' + c.points + ' / 2</span> ' + E(c.coach) + (c.points < 2 ? '<br><strong>' + E(r.best) + ':</strong> “' + E(bestC.text) + '”' : '') + '</li>'; });
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: pts() + ' of ' + max + ' points. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: rev + '</ol>', retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + pts() + ' of ' + max + ' points.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'talk'; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'talk') talk(); else intro(); }
  Course.onExit(); render();
})();
