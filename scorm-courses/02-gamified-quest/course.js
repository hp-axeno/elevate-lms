/* Course 2: gamified quest. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark;
  var total = 0; C.levels.forEach(function (l) { total += l.questions.length; });
  var S = fresh(); // { c: correct count per level (null = not played), ph: 'intro' | 'map' | 'end' }
  function fresh() { return { c: C.levels.map(function () { return null; }), ph: 'intro' }; }
  var saved = Course.load();
  if (saved && saved.c && saved.c.length === C.levels.length) S = { c: saved.c, ph: saved.ph === 'end' ? 'end' : saved.ph === 'map' ? 'map' : 'intro' };
  function persist() { Course.save({ c: S.c, ph: S.ph }); }
  function xp() { var x = 0; S.c.forEach(function (n, i) { if (n != null) { x += n * C.xpPerCorrect; if (n === C.levels[i].questions.length) x += C.xpBonus; } }); return x; }
  function maxXp() { return total * C.xpPerCorrect + C.levels.length * C.xpBonus; }
  function correctTotal() { return S.c.reduce(function (a, n) { return a + (n || 0); }, 0); }
  function unlocked(i) { return i === 0 || S.c[i - 1] != null; }
  function xpBar() { var p = Math.round(xp() / maxXp() * 100); return '<div class="xp"><span class="badge">XP ' + xp() + ' / ' + maxXp() + '</span><div class="meter" role="progressbar" aria-label="Experience points" aria-valuemin="0" aria-valuemax="' + maxXp() + '" aria-valuenow="' + xp() + '"><i style="width:' + p + '%"></i></div></div>'; }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'map'; persist(); render(); };
  }

  function map() {
    var done = S.c.filter(function (n) { return n != null; }).length;
    var h = Course.head(C.title, 'Quest map · ' + done + ' of ' + C.levels.length + ' levels') + xpBar() + '<ol class="map">';
    C.levels.forEach(function (l, i) {
      var st = S.c[i] != null ? 'done' : unlocked(i) ? 'open' : 'locked', n = S.c[i];
      var badge = n != null && n >= 2 ? '<span class="chip good">Badge: ' + E(l.badge) + '</span>' : '';
      h += '<li class="node ' + st + '"><div class="dot" aria-hidden="true">' + (st === 'done' ? '✓' : st === 'locked' ? '🔒' : i + 1) + '</div><div class="nb"><h2>Level ' + (i + 1) + ': ' + E(l.title) + '</h2><p>' + E(l.blurb) + '</p>' + badge
        + (n != null ? '<p class="small">' + n + ' of ' + l.questions.length + ' correct</p>' : '')
        + (st === 'locked' ? '<p class="small">Locked. Finish the previous level first.</p>' : '<button class="btn' + (st === 'done' ? ' ghost' : '') + '" data-l="' + i + '">' + (st === 'done' ? 'Replay level' : 'Start level') + '</button>') + '</div></li>';
    });
    h += '</ol>';
    if (done === C.levels.length) h += '<button class="btn" id="fin">See my result</button>';
    app.innerHTML = h + '</div>';
    Course.say('Quest map. ' + done + ' of ' + C.levels.length + ' levels complete.');
    Course.$$('button[data-l]').forEach(function (b) { b.onclick = function () { play(+b.getAttribute('data-l')); }; });
    var f = document.getElementById('fin'); if (f) f.onclick = function () { S.ph = 'end'; finish(); };
    Course.focus(Course.$('h2'));
  }

  function play(li) {
    var l = C.levels[li], card = 0, qi = 0, right = 0;
    Scorm.location('level-' + (li + 1));
    function brief() {
      var c = l.cards[card];
      app.innerHTML = Course.head('Level ' + (li + 1) + ': ' + l.title, 'Briefing ' + (card + 1) + ' of ' + l.cards.length) + xpBar() + '<div class="card brief"><h2 id="h">' + E(c.title) + '</h2><p class="lead">' + E(c.text) + '</p><button class="btn" id="n">' + (card === l.cards.length - 1 ? 'Start the questions' : 'Next') + '</button></div></div>';
      Course.focus(document.getElementById('h'));
      document.getElementById('n').onclick = function () { if (card === l.cards.length - 1) ask(); else { card++; brief(); } };
    }
    function ask() {
      var q = l.questions[qi];
      app.innerHTML = Course.head('Level ' + (li + 1) + ': ' + l.title, 'Question ' + (qi + 1) + ' of ' + l.questions.length) + xpBar() + '<div id="qa"></div></div>';
      Course.question(document.getElementById('qa'), q, {
        next: qi === l.questions.length - 1 ? 'Finish level' : 'Next question',
        onAnswer: function (ok, i) { if (ok) right++; Scorm.interaction(li * 3 + qi, l.id + '-' + (qi + 1), 'abcdef'.charAt(i), ok ? 'correct' : 'wrong'); },
        onNext: function () { if (qi === l.questions.length - 1) levelDone(); else { qi++; ask(); } }
      });
    }
    function levelDone() {
      S.c[li] = right; persist();
      var perfect = right === l.questions.length, won = right >= 2, last = S.c.every(function (n) { return n != null; });
      app.innerHTML = Course.head('Level ' + (li + 1) + ' complete', l.title) + xpBar() + '<div class="card brief"><h2 id="h">' + (won ? 'Level cleared' : 'Level finished') + '</h2><p class="lead">You answered ' + right + ' of ' + l.questions.length + ' correctly'
        + (perfect ? ' and earned a bonus of ' + C.xpBonus + ' XP.' : '.') + '</p>' + (won ? '<p><span class="chip good">Badge: ' + E(l.badge) + '</span></p>' : '<p>Answer at least 2 correctly to earn this level’s badge. You can replay it from the map.</p>')
        + '<button class="btn" id="n">' + (last ? 'See my result' : 'Back to the map') + '</button></div></div>';
      Course.focus(document.getElementById('h'));
      document.getElementById('n').onclick = function () { if (last) { S.ph = 'end'; finish(); } else { S.ph = 'map'; persist(); render(); } };
    }
    brief();
  }

  function finish() { var r = Scorm.score(correctTotal(), total, pass); persist(); render(); return r; }

  function end() {
    var pct = Math.round(correctTotal() / total * 100), ok = pct >= pass, r = C.result;
    var badges = ''; C.levels.forEach(function (l, i) { if (S.c[i] != null && S.c[i] >= 2) badges += '<li class="chip good">' + E(l.badge) + '</li>'; });
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: correctTotal() + ' of ' + total + ' correct. XP ' + xp() + '. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail,
      extra: '<h3>Badges earned</h3><ul class="chips">' + (badges || '<li>None yet</li>') + '</ul>', retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + correctTotal() + ' of ' + total + ' correct.');
    Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'map'; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'map') map(); else intro(); }
  Course.onExit(); render();
})();
