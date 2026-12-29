/* Course 6: story-driven compliance. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark, NQ = C.assessment.length;
  var S = fresh(); // { ph: 'intro' | 'story' | 'assess' | 'end', ch: chapter index, a: assessment answers }
  function fresh() { return { ph: 'intro', ch: 0, a: [] }; }
  var saved = Course.load();
  if (saved && typeof saved.ch === 'number' && saved.ch < C.chapters.length && saved.a) S = { ph: saved.ph === 'story' || saved.ph === 'assess' || saved.ph === 'end' ? saved.ph : 'intro', ch: saved.ch, a: saved.a.slice(0, NQ) };
  function persist() { Course.save({ ph: S.ph, ch: S.ch, a: S.a }); }
  function right() { var n = 0; S.a.forEach(function (v, i) { if (v === C.assessment[i].correct) n++; }); return n; }

  function bubble(sc, isNew) {
    var c = C.characters[sc.who] || C.characters.narrator, nar = sc.who === 'narrator';
    return '<li class="msg ' + (nar ? 'nar ' : '') + (isNew ? 'new' : '') + '">' + (nar ? '' : '<span class="av" style="background:' + c.color + '" aria-hidden="true">' + E(c.name.charAt(0)) + '</span>')
      + '<div class="bb">' + (nar ? '' : '<p class="who">' + E(c.name) + (c.role ? ' <span>' + E(c.role) + '</span>' : '') + '</p>') + '<p>' + E(sc.line) + '</p></div></li>';
  }

  function intro() {
    var n = C.intro;
    var cast = '<ul class="cast">'; Object.keys(C.characters).forEach(function (k) { var c = C.characters[k]; if (k === 'narrator') return; cast += '<li><span class="av" style="background:' + c.color + '" aria-hidden="true">' + E(c.name.charAt(0)) + '</span><span><strong>' + E(c.name) + '</strong><br><span class="small">' + E(c.role) + '</span></span></li>'; }); cast += '</ul>';
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p>' + cast + '<p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'story'; persist(); render(); };
  }

  function story() {
    var ch = C.chapters[S.ch], shown = 1, phase = 'lines', picked = -1;
    Scorm.location('chapter-' + (S.ch + 1));
    function draw() {
      var h = Course.head(C.title, ch.title) + '<ul class="chat" aria-live="polite">';
      for (var i = 0; i < shown; i++) h += bubble(ch.scenes[i], i === shown - 1 && picked < 0 && phase === 'lines' || (i === shown - 1 && picked < 0 && phase === 'choice' && shown > 1));
      if (picked >= 0) h += bubble({ who: 'narrator', line: ch.choice.options[picked].outcome }, true);
      h += '</ul>';
      if (phase === 'lines') h += '<div class="actions"><button class="btn" id="c">Continue</button><button class="btn ghost" id="all">Show the rest</button></div>';
      else if (phase === 'choice') { h += '<fieldset class="choices"><legend>' + E(ch.choice.prompt) + '</legend>'; ch.choice.options.forEach(function (o, n) { h += '<button type="button" class="opt" data-i="' + n + '"><span class="k" aria-hidden="true">' + 'AB'.charAt(n) + '</span><span>' + E(o.text) + '</span></button>'; }); h += '</fieldset>'; }
      else h += '<div class="card lesson"><h2 id="h">' + E(ch.lesson.title) + '</h2><p>' + E(ch.lesson.text) + '</p><button class="btn" id="nx">' + (S.ch === C.chapters.length - 1 ? 'Start the assessment' : 'Next chapter') + '</button></div>';
      app.innerHTML = h + '</div>';
      var last = Course.$('.chat li:last-child'); if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest', behavior: Course.reduce ? 'auto' : 'smooth' });
      var c = document.getElementById('c'), all = document.getElementById('all'), nx = document.getElementById('nx');
      if (c) { c.onclick = function () { shown++; if (shown >= ch.scenes.length) phase = 'choice'; draw(); }; }
      if (all) all.onclick = function () { shown = ch.scenes.length; phase = 'choice'; draw(); };
      Course.$$('.opt').forEach(function (b) { b.onclick = function () { picked = +b.getAttribute('data-i'); phase = 'lesson'; draw(); Course.focus(document.getElementById('h')); }; });
      if (nx) nx.onclick = function () { if (S.ch === C.chapters.length - 1) { S.ph = 'assess'; S.a = []; persist(); render(); } else { S.ch++; persist(); story(); } };
    }
    draw();
  }

  function assess() {
    var qi = S.a.length;
    if (qi >= NQ) return finish();
    Scorm.location('assessment-' + (qi + 1));
    app.innerHTML = Course.head(C.title, 'Assessment · question ' + (qi + 1) + ' of ' + NQ) + '<div id="qa"></div></div>';
    Course.question(document.getElementById('qa'), C.assessment[qi], {
      next: qi === NQ - 1 ? 'See my result' : 'Next question',
      onAnswer: function (ok, i) { S.a[qi] = i; Scorm.interaction(qi, 'assessment-' + (qi + 1), 'abcdef'.charAt(i), ok ? 'correct' : 'wrong'); persist(); },
      onNext: function () { assess(); }
    });
  }

  function finish() { S.ph = 'end'; Scorm.score(right(), NQ, pass); persist(); render(); }

  function end() {
    var pct = Math.round(right() / NQ * 100), ok = pct >= pass, r = C.result;
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: right() + ' of ' + NQ + ' correct. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + right() + ' of ' + NQ + ' correct.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S.ph = 'assess'; S.a = []; persist(); render(); };
  }
  function render() { if (S.ph === 'end') end(); else if (S.ph === 'assess') assess(); else if (S.ph === 'story') story(); else intro(); }
  Course.onExit(); render();
})();
