/* Course 4: drag-and-drop troubleshooting lab. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark;
  var steps = {}; C.order.steps.forEach(function (s) { steps[s.id] = s; });
  var correctOrder = C.order.steps.map(function (s) { return s.id; });
  var maxPts = correctOrder.length * C.points.perStepInPlace + C.points.part;
  var S = fresh(); // { ph: 'intro' | 'order' | 'checked' | 'part' | 'done' | 'end', order, seq, part }
  function fresh() { return { ph: 'intro', order: C.order.initial.slice(), seq: null, part: null }; }
  var saved = Course.load();
  if (saved && saved.order && saved.order.length === correctOrder.length) S = { ph: ['order', 'checked', 'part', 'done', 'end'].indexOf(saved.ph) >= 0 ? saved.ph : 'intro', order: saved.order, seq: saved.seq == null ? null : saved.seq, part: saved.part || null };
  if (S.ph === 'order' && S.seq != null) S.ph = 'checked';
  function persist() { Course.save({ ph: S.ph, order: S.order, seq: S.seq, part: S.part }); }
  function seqPoints() { var n = 0; S.order.forEach(function (id, i) { if (id === correctOrder[i]) n += C.points.perStepInPlace; }); return n; }
  function partPoints() { return S.part === C.part.correct ? C.points.part : 0; }
  function total() { return (S.seq || 0) + partPoints(); }

  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'order'; persist(); render(); };
  }

  // ---- Part 1: ordering
  function order() {
    Scorm.location('part-1');
    app.innerHTML = Course.head(C.title, 'Part 1 of 2') + '<h2 id="h">' + E(C.order.heading) + '</h2><p>' + E(C.order.help) + '</p><ol class="steps" id="list"></ol><button class="btn" id="chk">Check my order</button></div>';
    Course.focus(document.getElementById('h'));
    var dragFrom = -1;
    function draw(focusId, focusDir) {
      var h = '';
      S.order.forEach(function (id, i) {
        h += '<li class="sq" draggable="true" data-i="' + i + '"><span class="grip" aria-hidden="true">⋮⋮</span><span class="n" aria-hidden="true">' + (i + 1) + '</span><span class="t">' + E(steps[id].text) + '</span>'
          + '<span class="mv"><button type="button" class="mb" data-id="' + id + '" data-d="-1" aria-label="Move up: ' + E(steps[id].text) + '"' + (i === 0 ? ' disabled' : '') + '>▲</button>'
          + '<button type="button" class="mb" data-id="' + id + '" data-d="1" aria-label="Move down: ' + E(steps[id].text) + '"' + (i === S.order.length - 1 ? ' disabled' : '') + '>▼</button></span></li>';
      });
      var list = document.getElementById('list'); list.innerHTML = h;
      Course.$$('.mb', list).forEach(function (b) { b.onclick = function () { move(b.getAttribute('data-id'), +b.getAttribute('data-d')); }; });
      Course.$$('.sq', list).forEach(function (li) {
        li.ondragstart = function (ev) { dragFrom = +li.getAttribute('data-i'); li.className += ' drag'; try { ev.dataTransfer.setData('text/plain', String(dragFrom)); ev.dataTransfer.effectAllowed = 'move'; } catch (x) { /* ignore */ } };
        li.ondragend = function () { li.className = 'sq'; };
        li.ondragover = function (ev) { ev.preventDefault(); li.className = 'sq over'; };
        li.ondragleave = function () { li.className = 'sq'; };
        li.ondrop = function (ev) { ev.preventDefault(); var to = +li.getAttribute('data-i'); if (dragFrom >= 0 && dragFrom !== to) { var id = S.order.splice(dragFrom, 1)[0]; S.order.splice(to, 0, id); persist(); draw(); Course.say('Moved to position ' + (to + 1)); } dragFrom = -1; };
      });
      if (focusId) { var t = Course.$('.mb[data-id="' + focusId + '"][data-d="' + focusDir + '"]:not([disabled])', list) || Course.$('.mb[data-id="' + focusId + '"]:not([disabled])', list); if (t) t.focus(); }
    }
    function move(id, d) { var i = S.order.indexOf(id), j = i + d; if (j < 0 || j >= S.order.length) return; S.order.splice(i, 1); S.order.splice(j, 0, id); persist(); draw(id, d); Course.say('Moved to position ' + (j + 1) + ' of ' + S.order.length); }
    draw();
    document.getElementById('chk').onclick = function () {
      S.seq = seqPoints(); S.ph = 'checked';
      Scorm.interaction(0, 'sequence', S.order.map(function (id) { return id.replace('s', ''); }).join(','), S.seq === correctOrder.length * C.points.perStepInPlace ? 'correct' : S.seq > 0 ? 'neutral' : 'wrong'); persist(); render();
    };
  }

  function checked() {
    var h = Course.head(C.title, 'Part 1 result') + '<h2 id="h">Your order, checked</h2><ol class="steps res">';
    S.order.forEach(function (id, i) { var ok = id === correctOrder[i]; h += '<li class="sq ' + (ok ? 'ok' : 'no') + '"><span class="n" aria-hidden="true">' + (i + 1) + '</span><span class="t">' + E(steps[id].text) + '</span><span class="chip ' + (ok ? 'good' : 'bad') + '">' + (ok ? 'Right place' : 'Wrong place') + '</span></li>'; });
    h += '</ol><p><strong>' + S.seq + ' of ' + correctOrder.length * C.points.perStepInPlace + ' points</strong> for the order.</p>';
    if (S.seq < correctOrder.length) { h += '<h3>' + E(C.result.correctOrder) + '</h3><ol class="plain">'; C.order.steps.forEach(function (s) { h += '<li>' + E(s.text) + '</li>'; }); h += '</ol>'; }
    app.innerHTML = h + '<button class="btn" id="nx">Go to part 2</button></div>';
    Course.say('Order checked. ' + S.seq + ' points.'); Course.focus(document.getElementById('h'));
    document.getElementById('nx').onclick = function () { S.ph = 'part'; persist(); render(); };
  }

  // ---- Part 2: pick the faulty part
  function part() {
    Scorm.location('part-2');
    var sel = S.part;
    var h = Course.head(C.title, 'Part 2 of 2') + '<h2 id="h">' + E(C.part.heading) + '</h2><div class="two"><div><h3>Findings</h3><ul class="finds">';
    C.part.findings.forEach(function (f) { h += '<li>' + E(f) + '</li>'; });
    h += '</ul></div><div><p>' + E(C.part.prompt) + '</p><div id="zone" class="zone" tabindex="0" role="group" aria-label="Faulty part drop area"><span id="zt">Drop the faulty part here</span></div>'
      + '<div class="tray" role="group" aria-label="Parts">';
    C.part.parts.forEach(function (p) { h += '<button type="button" class="part" draggable="true" data-id="' + p.id + '" aria-pressed="false"><strong>' + E(p.name) + '</strong><span class="small">' + E(p.note) + '</span></button>'; });
    h += '</div><button class="btn" id="place" disabled>Place the part</button></div></div></div>';
    app.innerHTML = h; Course.focus(document.getElementById('h'));
    var parts = Course.$$('.part'), zone = document.getElementById('zone'), zt = document.getElementById('zt'), place = document.getElementById('place');
    function choose(id) { sel = id; parts.forEach(function (b) { var on = b.getAttribute('data-id') === id; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.className = 'part' + (on ? ' on' : ''); }); var p = C.part.parts.filter(function (x) { return x.id === id; })[0]; zt.textContent = 'Selected: ' + p.name; zone.className = 'zone has'; place.disabled = false; Course.say('Selected ' + p.name); }
    parts.forEach(function (b) { b.onclick = function () { choose(b.getAttribute('data-id')); }; b.ondragstart = function (ev) { try { ev.dataTransfer.setData('text/plain', b.getAttribute('data-id')); } catch (x) { /* ignore */ } }; });
    zone.ondragover = function (ev) { ev.preventDefault(); zone.className = 'zone over'; };
    zone.ondragleave = function () { zone.className = sel ? 'zone has' : 'zone'; };
    zone.ondrop = function (ev) { ev.preventDefault(); var id = ''; try { id = ev.dataTransfer.getData('text/plain'); } catch (x) { id = ''; } if (id) choose(id); };
    place.onclick = function () { S.part = sel; S.ph = 'done'; Scorm.interaction(1, 'faulty-part', sel === 'battery' ? 'a' : sel === 'starter' ? 'b' : sel === 'alternator' ? 'c' : sel === 'fuses' ? 'd' : 'e', sel === C.part.correct ? 'correct' : 'wrong'); persist(); render(); };
  }

  function done() {
    var ok = S.part === C.part.correct, p = C.part.parts.filter(function (x) { return x.id === S.part; })[0];
    app.innerHTML = Course.head(C.title, 'Part 2 result') + '<div class="card"><h2 id="h"><span class="chip ' + (ok ? 'good' : 'bad') + '">' + (ok ? 'Correct' : 'Not the faulty part') + '</span> You chose: ' + E(p.name) + '</h2><p>' + E(C.part.explain) + '</p><button class="btn" id="nx">See my result</button></div></div>';
    Course.say(ok ? 'Correct.' : 'Not the faulty part.'); Course.focus(document.getElementById('h'));
    document.getElementById('nx').onclick = function () { S.ph = 'end'; Scorm.score(total(), maxPts, pass); persist(); render(); };
  }

  function end() {
    var pct = Math.round(total() / maxPts * 100), ok = pct >= pass, r = C.result;
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: total() + ' of ' + maxPts + ' points (order ' + S.seq + ', part ' + partPoints() + '). Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + total() + ' of ' + maxPts + ' points.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'order'; persist(); render(); };
  }
  function render() { ({ intro: intro, order: order, checked: checked, part: part, done: done, end: end })[S.ph](); }
  Course.onExit(); render();
})();
