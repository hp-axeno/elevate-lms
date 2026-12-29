/* Course 7: spot the hazard. Text comes from content.js; the workshop picture is drawn here. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark;
  var items = {}, hazards = []; C.items.forEach(function (it) { items[it.id] = it; if (it.kind === 'hazard') hazards.push(it.id); });
  var NH = hazards.length;
  var S = fresh(); // { ph, found: [ids], bad: [safe ids picked], extra: bool, left: seconds }
  function fresh() { return { ph: 'intro', found: [], bad: [], extra: false, left: C.seconds }; }
  var saved = Course.load();
  if (saved && saved.found && saved.bad) S = { ph: saved.ph === 'play' || saved.ph === 'end' ? saved.ph : 'intro', found: saved.found, bad: saved.bad, extra: !!saved.extra, left: +saved.left || C.seconds };
  function persist() { Course.save({ ph: S.ph, found: S.found, bad: S.bad, extra: S.extra, left: S.left }); }
  function points() { return Math.max(0, S.found.length - S.bad.length * C.falseAlarmPenalty); }

  // Each picture: [x, y, w, h] for the hit area, plus the shapes. Original illustrations made of simple shapes.
  var ART = {
    oil: [340, 488, 130, 36, '<ellipse cx="405" cy="506" rx="62" ry="14" class="oil"/><ellipse cx="392" cy="503" rx="20" ry="4" class="oil2"/>'],
    cabinet: [790, 150, 120, 190, '<rect x="796" y="156" width="108" height="180" rx="4" class="cab"/><path d="M850 156 V336" class="line"/><circle cx="842" cy="246" r="4" class="knob"/><circle cx="858" cy="246" r="4" class="knob"/>'],
    grind: [60, 250, 150, 130, '<rect x="60" y="330" width="150" height="14" class="bench"/><rect x="72" y="344" width="8" height="70" class="leg"/><rect x="190" y="344" width="8" height="70" class="leg"/><rect x="98" y="268" width="40" height="64" rx="12" class="shirt"/><circle cx="118" cy="252" r="16" class="skin"/><path d="M102 248 q16 -22 32 0 z" class="hair"/><rect x="132" y="296" width="52" height="10" rx="5" class="shirt"/><circle cx="196" cy="300" r="12" class="wheel"/><path d="M204 292 l14 -10 M206 298 l18 -2 M204 306 l16 6" class="spark"/>'],
    hose: [130, 508, 200, 24, '<path d="M130 522 C190 500 250 540 330 512" class="hose"/>'],
    firstaid: [440, 140, 70, 60, '<rect x="446" y="146" width="58" height="48" rx="6" class="aid"/><path d="M475 156 v28 M461 170 h28" class="cross"/>'],
    jack: [540, 400, 230, 110, '<rect x="548" y="410" width="214" height="46" rx="14" class="car"/><rect x="590" y="388" width="120" height="30" rx="10" class="carTop"/><circle cx="590" cy="476" r="20" class="wheel"/><circle cx="716" cy="476" r="20" class="wheel"/><rect x="560" y="476" width="38" height="24" class="jackb"/><path d="M552 500 h60" class="line2"/><rect x="726" y="476" width="0" height="0"/>'],
    cord: [440, 270, 140, 110, '<rect x="440" y="330" width="220" height="14" class="bench"/><rect x="450" y="344" width="8" height="64" class="leg"/><rect x="640" y="344" width="8" height="64" class="leg"/><rect x="490" y="300" width="56" height="30" rx="8" class="drill"/><rect x="544" y="312" width="22" height="8" class="drill"/><path d="M500 330 C500 356 530 360 540 384" class="cordl"/><path d="M522 366 l8 -12 l2 10 l8 -10" class="spark"/>'],
    shelf: [260, 100, 150, 80, '<rect x="260" y="156" width="150" height="10" class="bench"/><rect x="274" y="166" width="6" height="22" class="leg"/><rect x="390" y="166" width="6" height="22" class="leg"/><rect x="284" y="128" width="46" height="28" class="box"/><rect x="372" y="132" width="56" height="9" rx="4" class="tool" transform="rotate(-18 400 140)"/>'],
    extwall: [690, 150, 50, 110, '<rect x="702" y="164" width="26" height="84" rx="9" class="ext"/><rect x="708" y="152" width="14" height="14" class="extTop"/><path d="M700 200 h30" class="line"/>'],
    can: [214, 408, 80, 80, '<rect x="228" y="432" width="34" height="42" rx="4" class="cabn"/><ellipse cx="245" cy="432" rx="17" ry="5" class="oil"/><path d="M238 420 q-8 -14 2 -22 M252 420 q8 -14 -2 -22" class="fume"/>'],
    boxes: [800, 380, 110, 130, '<rect x="806" y="440" width="96" height="62" class="box"/><rect x="820" y="396" width="70" height="44" class="box"/><rect x="838" y="378" width="30" height="24" rx="6" class="ext"/>'],
    bin: [490, 466, 60, 66, '<rect x="496" y="480" width="48" height="46" rx="3" class="binb"/><rect x="492" y="472" width="56" height="10" rx="3" class="binlid"/>']
  };
  function scene() {
    var g = '';
    C.items.forEach(function (it) {
      var a = ART[it.id], f = S.found.indexOf(it.id) >= 0, b = S.bad.indexOf(it.id) >= 0, ended = S.ph === 'end', missed = ended && it.kind === 'hazard' && !f;
      var cls = 'obj' + (f ? ' found' : '') + (b ? ' fine' : '') + (missed ? ' missed' : '');
      g += '<g class="' + cls + '" data-id="' + it.id + '" role="button" tabindex="' + (ended ? '-1' : '0') + '" aria-label="' + E(it.label) + (f ? ' (hazard found)' : b ? ' (checked, it is safe)' : missed ? ' (missed hazard)' : '') + '">' + a[4]
        + '<rect class="hit" x="' + a[0] + '" y="' + a[1] + '" width="' + a[2] + '" height="' + a[3] + '" rx="6"/></g>';
    });
    return '<svg class="shop" viewBox="0 0 960 540" role="group" aria-label="Workshop scene. Tab between items and press Enter to select."><rect width="960" height="540" class="wall"/><rect y="340" width="960" height="200" class="floor"/>'
      + '<rect x="40" y="40" width="150" height="90" class="win"/><path d="M115 40 V130 M40 85 H190" class="line"/><rect x="560" y="50" width="120" height="70" class="board"/><path d="M574 70 h60 M574 88 h92 M574 104 h40" class="line"/>' + g + '</svg>';
  }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p>'
      + '<label class="chk"><input type="checkbox" id="xt"' + (S.extra ? ' checked' : '') + '> ' + E(n.extraTime) + '</label><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.extra = document.getElementById('xt').checked; S.left = C.seconds * (S.extra ? C.extraTimeFactor : 1); S.found = []; S.bad = []; S.ph = 'play'; persist(); render(); };
  }

  var tm = null;
  function play() {
    Scorm.location('workshop');
    app.innerHTML = Course.head(C.title, 'Find the hazards') + '<div class="hud"><p class="time" id="tm" role="timer" aria-live="off"></p><p class="count" id="ct"></p><button class="btn ghost" id="fin">Finish now</button></div><p class="toast" id="ts" role="status"></p><div id="stage">' + scene() + '</div></div>';
    var tmEl = document.getElementById('tm'), ct = document.getElementById('ct'), ts = document.getElementById('ts');
    function hud() { var m = Math.floor(S.left / 60), s = S.left % 60; tmEl.textContent = 'Time left ' + m + ':' + (s < 10 ? '0' : '') + s; ct.textContent = S.found.length + ' of ' + NH + ' hazards found'; }
    function bind() {
      Course.$$('.obj').forEach(function (g) {
        var go = function () { choose(g.getAttribute('data-id')); };
        g.onclick = go; g.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
      });
    }
    function choose(id) {
      var it = items[id]; if (S.found.indexOf(id) >= 0 || S.bad.indexOf(id) >= 0) { ts.textContent = it.why; return; }
      if (it.kind === 'hazard') S.found.push(id); else S.bad.push(id);
      ts.className = 'toast ' + (it.kind === 'hazard' ? 'ok' : 'no'); ts.textContent = (it.kind === 'hazard' ? 'Hazard found. ' : '') + it.why;
      persist(); var keep = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-id');
      document.getElementById('stage').innerHTML = scene(); bind(); if (keep) { var t = Course.$('.obj[data-id="' + keep + '"]'); if (t) t.focus(); }
      hud(); if (S.found.length === NH) stop();
    }
    function stop() { if (tm) tm.stop(); S.ph = 'end'; finish(); }
    tm = Course.timer(S.left, function (l) { S.left = l; hud(); if (l === 30 || l === 10) Course.say(l + ' seconds left'); }, stop);
    document.getElementById('fin').onclick = stop;
    hud(); bind();
  }

  function finish() {
    HZ_DONE = true;
    hazards.forEach(function (id, i) { var f = S.found.indexOf(id) >= 0; Scorm.interaction(i, 'hazard-' + id, f ? 'a' : 'b', f ? 'correct' : 'wrong'); });
    S.ph = 'end'; Scorm.score(points(), NH, pass); persist(); render();
  }
  var HZ_DONE = false;

  function end() {
    var pct = Math.round(points() / NH * 100), ok = pct >= pass, r = C.result;
    var list = function (head, ids, cls) { if (!ids.length) return ''; var h = '<h3>' + E(head) + '</h3><ul class="why">'; ids.forEach(function (id) { h += '<li><span class="chip ' + cls + '">' + E(items[id].label) + '</span><br>' + E(items[id].why) + '</li>'; }); return h + '</ul>'; };
    var missed = hazards.filter(function (id) { return S.found.indexOf(id) < 0; });
    var extra = '<div id="stage" class="endscene">' + scene() + '</div>' + list(r.missed, missed, 'bad') + list(r.found, S.found, 'good') + list(r.alarms, S.bad, 'mid');
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: S.found.length + ' of ' + NH + ' hazards found, ' + S.bad.length + ' safe item' + (S.bad.length === 1 ? '' : 's') + ' wrongly selected. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: extra, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + S.found.length + ' of ' + NH + ' hazards found.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'intro'; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'play') play(); else intro(); }
  Course.onExit(); render();
})();
