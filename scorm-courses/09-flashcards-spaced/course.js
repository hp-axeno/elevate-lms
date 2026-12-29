/* Course 9: flashcards with spaced repetition. State is kept in suspend_data. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, N = C.cards.length, GOAL = C.masteredAfter;
  var S = fresh(); // { ph, b: box per card (0..GOAL), g: a card may return once this many answers are done, l: when last shown, x: wrong count per card, c: correct, w: wrong, n: answers so far, cur: card index or -1 }
  function fresh() { var z = function (v) { var a = []; for (var i = 0; i < N; i++) a.push(v); return a; }; return { ph: 'intro', b: z(0), g: z(0), l: z(-1), x: z(0), c: 0, w: 0, n: 0, cur: -1 }; }
  var saved = Course.load();
  if (saved && saved.b && saved.b.length === N && saved.g && saved.l && saved.x) S = { ph: saved.ph === 'study' || saved.ph === 'end' ? saved.ph : 'intro', b: saved.b, g: saved.g, l: saved.l, x: saved.x, c: saved.c || 0, w: saved.w || 0, n: saved.n || 0, cur: -1 };
  function persist() { Course.save({ ph: S.ph, b: S.b, g: S.g, l: S.l, x: S.x, c: S.c, w: S.w, n: S.n }); }
  function mastered() { var m = 0; S.b.forEach(function (v) { if (v >= GOAL) m++; }); return m; }
  function acc() { return S.c + S.w ? Math.round(S.c / (S.c + S.w) * 100) : 0; }
  // The next card. A missed card comes back after about 3 other cards, and a card you know comes back later and later.
  // Among cards that may return now, missed cards go first, then the card seen least recently. A card never repeats back to back.
  function nextCard() {
    var open = [], all = [];
    for (var i = 0; i < N; i++) if (S.b[i] < GOAL) { all.push(i); if (S.g[i] <= S.n) open.push(i); }
    if (!all.length) return -1;
    if (!open.length) { all.sort(function (a, b) { return S.g[a] - S.g[b] || a - b; }); open = [all[0]]; }   // nothing is due yet: take the soonest
    function missed(i) { return S.b[i] === 0 && S.x[i] > 0 ? 0 : 1; }
    open.sort(function (a, b) { return missed(a) - missed(b) || S.l[a] - S.l[b] || a - b; });
    if (open.length > 1 && open[0] === S.cur) return open[1];
    return open[0];
  }
  function board() {
    var cnt = [0, 0, 0, 0]; S.b.forEach(function (v) { cnt[Math.min(v, 3)]++; });
    var labels = ['New or missed', 'Learning', 'Almost there', 'Mastered'];
    var h = '<div class="boxes" role="group" aria-label="Your deck">'; for (var i = 0; i < 4; i++) h += '<div class="bx b' + i + '"><strong>' + cnt[i] + '</strong><span>' + labels[i] + '</span></div>';
    return h + '</div><div class="meter" role="progressbar" aria-label="Cards mastered" aria-valuemin="0" aria-valuemax="' + N + '" aria-valuenow="' + mastered() + '"><i style="width:' + Math.round(mastered() / N * 100) + '%"></i></div>';
  }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'study'; persist(); render(); };
  }

  function study() {
    var i = nextCard(); if (i < 0 || mastered() === N) return finish();
    S.cur = i; Scorm.location('card-' + (i + 1)); persist();
    var card = C.cards[i], revealed = false;
    function draw() {
      app.innerHTML = Course.head(C.title, 'Card ' + (S.n + 1) + ' · ' + mastered() + ' of ' + N + ' mastered') + board()
        + '<div class="fc"><div class="face' + (revealed ? '' : ' new') + '"><p class="lbl">Term</p><h2 id="h">' + E(card.front) + '</h2>'
        + (revealed ? '<hr><p class="lbl">Meaning</p><p class="ans" id="ans">' + E(card.back) + '</p>' : '') + '</div>'
        + (revealed ? '<p class="ask" id="ask">Did you know it?</p><div class="rate"><button class="btn" id="yes">I knew it</button><button class="btn ghost" id="no">Not yet</button></div>' : '<button class="btn" id="show">Show the answer</button>') + '</div></div>';
      if (!revealed) { Course.focus(document.getElementById('h')); document.getElementById('show').onclick = function () { revealed = true; draw(); Course.say(card.front + '. ' + card.back); var y = document.getElementById('yes'); if (y) y.focus(); }; }
      else { document.getElementById('yes').onclick = function () { answer(true); }; document.getElementById('no').onclick = function () { answer(false); }; }
    }
    function answer(ok) {
      S.n++; S.l[i] = S.n;
      if (ok) { S.c++; S.b[i] = Math.min(GOAL, S.b[i] + 1); S.g[i] = S.n + (S.b[i] === 1 ? 6 : S.b[i] === 2 ? 10 : 0); }
      else { S.w++; S.x[i]++; S.b[i] = 0; S.g[i] = S.n + 3; }
      Scorm.interaction(Math.min(S.n - 1, 99), 'card-' + card.id + '-' + S.n, ok ? 'a' : 'b', ok ? 'correct' : 'wrong');
      persist();
      Course.say(ok ? (S.b[i] >= GOAL ? 'Mastered.' : 'Good. This card will come back later.') : 'Not yet. This card will come back soon.');
      study();
    }
    draw();
  }

  function finish() {
    S.ph = 'end'; Scorm.score(S.c, S.c + S.w, pass); persist(); render();
  }

  function end() {
    var pct = acc(), ok = pct >= pass, r = C.result;
    var hard = []; for (var i = 0; i < N; i++) if (S.x[i] > 0) hard.push(i); hard.sort(function (a, b) { return S.x[b] - S.x[a]; });
    var extra = hard.length ? '<h3>' + E(r.hardest) + '</h3><ul class="hard">' + hard.slice(0, 4).map(function (k) { return '<li><strong>' + E(C.cards[k].front) + '</strong> (missed ' + S.x[k] + (S.x[k] === 1 ? ' time' : ' times') + '): ' + E(C.cards[k].back) + '</li>'; }).join('') + '</ul>' : '<p>You never missed a card.</p>';
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: 'All ' + N + ' cards mastered. ' + S.c + ' of ' + (S.c + S.w) + ' answers marked correct. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: extra, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + pct + ' percent.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'study'; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'study') study(); else intro(); }
  Course.onExit(); render();
})();
