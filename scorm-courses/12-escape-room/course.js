/* Course 12: escape-room mystery. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, NR = C.rooms.length, MAX = 10;
  var S = fresh(); // { ph, r: room index, p: points per room }
  function fresh() { return { ph: 'intro', r: 0, p: [] }; }
  var saved = Course.load();
  if (saved && typeof saved.r === 'number' && saved.r < NR && saved.p) S = { ph: saved.ph === 'room' || saved.ph === 'end' ? saved.ph : 'intro', r: saved.r, p: saved.p };
  function persist() { Course.save({ ph: S.ph, r: S.r, p: S.p }); }
  function total() { return S.p.reduce(function (a, n) { return a + (n || 0); }, 0); }
  function digits(upTo) { var d = []; for (var i = 0; i < upTo; i++) if (C.rooms[i].digit) d.push(C.rooms[i].digit); return d; }
  function lines(t) { return E(t).replace(/\n/g, '<br>'); }
  function pips() {
    var h = '<ol class="pips" aria-label="Rooms">'; C.rooms.forEach(function (r, i) { h += '<li class="' + (i < S.r ? 'done' : i === S.r ? 'now' : '') + '"><span aria-hidden="true">' + (i < S.r ? '✓' : i === S.r ? i + 1 : '🔒') + '</span><span class="sr">Room ' + (i + 1) + (i < S.r ? ' solved' : i === S.r ? ' current' : ' locked') + '</span></li>'; }); return h + '</ol>';
  }
  function board() { var d = digits(S.r); return '<p class="board">Evidence board: ' + (d.length ? d.map(function (x) { return '<span class="dg">' + x + '</span>'; }).join('') : '<span class="small">nothing yet</span>') + '</p>'; }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'room'; S.r = 0; S.p = []; persist(); render(); };
  }

  function room() {
    var rm = C.rooms[S.r], hinted = false, tries = 0, step = 'puzzle';
    Scorm.location('room-' + (S.r + 1));
    function shell(inner) {
      app.innerHTML = Course.head(C.title, 'Room ' + (S.r + 1) + ' of ' + NR) + pips() + board() + '<div class="room"><h2 id="h">' + E(rm.title) + '</h2><p class="scene">' + lines(rm.scene) + '</p>' + inner + '</div></div>';
      Course.focus(document.getElementById('h'));
    }
    function hintBox() { return '<p class="hintrow"><button class="btn ghost" id="hint">Use a hint (costs a point)</button></p><p class="hint" id="ht" role="status"></p>'; }
    function bindHint(text) { var b = document.getElementById('hint'); if (b) b.onclick = function () { hinted = true; document.getElementById('ht').textContent = 'Hint: ' + text; b.disabled = true; Course.say('Hint: ' + text); }; }
    function earned() { return tries === 0 && !hinted ? 2 : 1; }
    function solved(pts, extraNote) {
      S.p[S.r] = pts; Scorm.interaction(S.r, rm.id, pts === 2 ? 'a' : 'b', pts === 2 ? 'correct' : 'neutral'); persist();
      var last = S.r === NR - 1;
      shell('<div class="card reveal"><p><span class="chip good">Solved</span> ' + E(pts + (pts === 1 ? ' point' : ' points')) + (extraNote ? '. ' + E(extraNote) : '') + '</p><p>' + E(rm.explain) + '</p><p class="rv">' + E(rm.reveal) + '</p><button class="btn" id="nx">' + (last ? 'See the result' : 'Go to the next room') + '</button></div>');
      Course.say('Room solved. ' + rm.reveal); document.getElementById('nx').onclick = function () { if (last) { finish(); } else { S.r++; persist(); room(); } };
    }

    if (rm.type === 'match') {
      var h = '<p class="qp">' + E(rm.prompt) + '</p>';
      rm.items.forEach(function (it, i) { h += '<fieldset class="mrow"><legend>' + E(it.doc) + '</legend>'; rm.options.forEach(function (o, k) { h += '<label class="rad"><input type="radio" name="m' + i + '" value="' + k + '"> ' + E(o) + '</label>'; }); h += '</fieldset>'; });
      shell(h + '<p class="fbk" id="fb" role="status"></p><button class="btn" id="chk">Check my matches</button>' + hintBox());
      bindHint(rm.hint);
      document.getElementById('chk').onclick = function () {
        var good = 0, all = true; rm.items.forEach(function (it, i) { var c = Course.$('input[name="m' + i + '"]:checked'); if (!c) all = false; else if (+c.value === it.correct) good++; });
        var fb = document.getElementById('fb');
        if (!all) { fb.textContent = 'Choose a match for every document first.'; return; }
        if (good === rm.items.length) solved(earned()); else { tries++; fb.textContent = good + ' of ' + rm.items.length + ' are right. The lock does not move. Try again.'; Course.say(fb.textContent); }
      };
    } else if (rm.type === 'choice') {
      var c = '<p class="qp" id="qp">' + E(rm.prompt) + '</p><div class="opts" role="group" aria-labelledby="qp">'; rm.options.forEach(function (o, k) { c += '<button type="button" class="opt" data-i="' + k + '"><span class="k" aria-hidden="true">' + 'ABCDE'.charAt(k) + '</span><span>' + E(o) + '</span></button>'; });
      shell(c + '</div><p class="fbk" id="fb" role="status"></p>' + hintBox()); bindHint(rm.hint);
      Course.$$('.opt').forEach(function (b) { b.onclick = function () {
        var k = +b.getAttribute('data-i');
        if (k === rm.correct) solved(earned()); else { tries++; b.disabled = true; b.className += ' wrong'; document.getElementById('fb').textContent = 'Not that one. Try another answer.'; Course.say('Not that one. Try another answer.'); }
      }; });
    } else { // lock, then a deduction
      var codeOk = 0;
      shell('<p class="qp">' + E(rm.lockHint) + '</p><label class="sr" for="code">Four-digit code</label><input id="code" class="code" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]*"><button class="btn" id="open">Open the cabinet</button><p class="fbk" id="fb" role="status"></p>' + hintBox());
      bindHint(rm.hint);
      document.getElementById('open').onclick = function () {
        var v = document.getElementById('code').value.replace(/\s/g, '');
        if (v === rm.code) { codeOk = tries === 0 && !hinted ? 1 : 0; tries = 0; deduction(); } else { tries++; document.getElementById('fb').textContent = 'The lock does not move. Check the numbers on your evidence board.'; Course.say('The lock does not move.'); }
      };
      function deduction() {
        var c = '<div class="card reveal"><p>' + E(rm.afterLock) + '</p></div><p class="qp" id="qp">' + E(rm.prompt) + '</p><div class="opts" role="group" aria-labelledby="qp">'; rm.options.forEach(function (o, k) { c += '<button type="button" class="opt" data-i="' + k + '"><span class="k" aria-hidden="true">' + 'ABCD'.charAt(k) + '</span><span>' + E(o) + '</span></button>'; });
        shell(c + '</div><p class="fbk" id="fb" role="status"></p>');
        Course.$$('.opt').forEach(function (b) { b.onclick = function () { var k = +b.getAttribute('data-i'); if (k === rm.correct) { solved(codeOk + (tries === 0 ? 1 : 0), codeOk ? '' : 'The code took more than one try'); } else { tries++; b.disabled = true; b.className += ' wrong'; document.getElementById('fb').textContent = 'Not that one. Think about what the dates tell you.'; Course.say('Not that one.'); } }; });
      }
    }
  }

  function finish() { S.ph = 'end'; Scorm.score(total(), MAX, pass); persist(); render(); }

  function end() {
    var pct = Math.round(total() / MAX * 100), ok = pct >= pass, r = C.result;
    var extra = '<div class="card solved"><h3>' + E(C.solved.heading) + '</h3><ul>' + C.solved.lessons.map(function (l) { return '<li>' + E(l) + '</li>'; }).join('') + '</ul></div>';
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: total() + ' of ' + MAX + ' points. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: extra, retry: r.retry, connected: connected }) + '</div>';
    Course.say('Case solved. ' + (ok ? 'You passed. ' : 'Not passed yet. ') + total() + ' of ' + MAX + ' points.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'room'; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'room') room(); else intro(); }
  Course.onExit(); render();
})();
