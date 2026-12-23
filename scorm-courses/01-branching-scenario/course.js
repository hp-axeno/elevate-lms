/* Course 1: branching scenario. All text comes from content.js (built from content.json). ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc;
  var connected = Scorm.init();
  var pass = Scorm.mastery() || C.passMark;
  var maxPts = 0, i;
  for (i = 0; i < C.stages.length; i++) { var best = 0; for (var j = 0; j < C.stages[i].choices.length; j++) best = Math.max(best, C.stages[i].choices[j].points); maxPts += best; }

  var S = fresh(); // { s: stage index, t: trust 0-100, p: points, k: picks, ph: 'intro' | 'ask' | 'fb' | 'end' }
  function fresh() { return { s: 0, t: C.startTrust, p: 0, k: [], ph: 'intro' }; }
  function clamp(n) { return Math.max(0, Math.min(100, n)); }
  function band(t) { return t >= C.bands.highFrom ? 'high' : t >= C.bands.midFrom ? 'mid' : 'low'; }
  function mood(t) { return { high: 'calm', mid: 'uneasy', low: 'angry' }[band(t)]; }
  var BAND_LABEL = { high: 'High', mid: 'Medium', low: 'Low' };

  var saved = Course.load();
  if (saved && typeof saved.s === 'number' && saved.s >= 0 && saved.s < C.stages.length && saved.k && saved.k.length <= C.stages.length) {
    S = { s: saved.s, t: clamp(+saved.t || 0), p: +saved.p || 0, k: saved.k, ph: saved.ph === 'end' || saved.ph === 'fb' || saved.ph === 'ask' ? saved.ph : 'intro' };
  }
  function persist() { Course.save({ s: S.s, t: S.t, p: S.p, k: S.k, ph: S.ph }); }

  // ---- the showroom picture: original shapes only. Daniel's face shows his mood.
  function scene(m) {
    var mouth = m === 'calm' ? 'M80 76 Q90 84 100 76' : m === 'uneasy' ? 'M82 79 L98 79' : 'M80 82 Q90 74 100 82';
    var brows = m === 'angry' ? '<path d="M73 56 L86 61 M107 56 L94 61" class="stroke"/>' : m === 'uneasy' ? '<path d="M74 58 L86 58 M94 58 L106 58" class="stroke"/>' : '<path d="M74 58 Q80 54 86 58 M94 58 Q100 54 106 58" class="stroke"/>';
    return '<svg class="pic" viewBox="0 0 360 220" role="img" aria-label="Daniel looks ' + m + '">'
      + '<rect width="360" height="220" class="wall"/><rect x="0" y="170" width="360" height="50" class="floor"/>'
      + '<rect x="20" y="24" width="120" height="86" rx="4" class="win"/><path d="M80 24 V110 M20 67 H140" class="stroke thin"/>'
      + '<g class="car" transform="translate(-46 0)"><path d="M190 168 q4 -38 36 -44 l34 -20 q10 -6 24 -6 h40 q14 0 24 8 l20 20 q14 4 16 42 z" class="body"/><path d="M236 124 l22 -14 h46 l22 14 z" class="glass"/><circle cx="238" cy="170" r="16" class="tyre"/><circle cx="326" cy="170" r="16" class="tyre"/></g>'
      + '<g class="person"><rect x="68" y="150" width="20" height="40" rx="6" class="legs"/><rect x="92" y="150" width="20" height="40" rx="6" class="legs"/><rect x="52" y="108" width="16" height="52" rx="8" class="shirt"/><rect x="112" y="108" width="16" height="52" rx="8" class="shirt"/><rect x="62" y="100" width="56" height="62" rx="14" class="shirt"/><circle cx="90" cy="68" r="26" class="skin"/><path d="M64 62 q4 -26 26 -26 q22 0 26 26 q-10 -12 -26 -12 q-16 0 -26 12z" class="hair"/>'
      + '<circle cx="80" cy="66" r="2.6" class="eye"/><circle cx="100" cy="66" r="2.6" class="eye"/>' + brows + '<path d="' + mouth + '" class="stroke" fill="none"/></g>'
      + '</svg>';
  }
  function meter() {
    var b = band(S.t);
    return '<div class="trust"><p class="trust-l" id="tl">Daniel’s trust: <strong>' + BAND_LABEL[b] + '</strong> (' + S.t + '%)</p>'
      + '<div class="meter" role="progressbar" aria-labelledby="tl" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + S.t + '"><i style="width:' + S.t + '%"></i></div></div>';
  }
  function head(step) {
    return '<header class="top"><h1>' + E(C.title) + '</h1><p class="step">' + step + '</p></header>' + '<div class="wrap" id="main">' + Course.previewBanner();
  }

  function intro() {
    var n = C.intro;
    app.innerHTML = head(C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'ask'; persist(); render(); };
  }

  function ask() {
    var st = C.stages[S.s], says = st.says[band(S.t)] || st.says.any;
    Scorm.location('decision-' + (S.s + 1));
    var h = head('Decision ' + (S.s + 1) + ' of ' + C.stages.length + ' · ' + E(st.title))
      + '<div class="grid"><div>' + scene(mood(S.t)) + meter() + '</div><div>'
      + '<div class="bubble them"><p class="who">Daniel</p><p id="line">' + E(says) + '</p></div>'
      + '<fieldset class="choices"><legend>How do you respond?</legend>';
    for (var n = 0; n < st.choices.length; n++) h += '<button type="button" class="choice" data-i="' + n + '"><span class="k" aria-hidden="true">' + 'ABC'.charAt(n) + '</span><span>' + E(st.choices[n].text) + '</span></button>';
    app.innerHTML = h + '</fieldset></div></div></div>';
    Course.say('Decision ' + (S.s + 1) + ' of ' + C.stages.length + '. Daniel says: ' + says);
    var bs = Course.$$('.choice');
    for (var q = 0; q < bs.length; q++) bs[q].onclick = function () { pick(+this.getAttribute('data-i')); };
    Course.focus(document.getElementById('line'));
  }

  function pick(n) {
    var st = C.stages[S.s], c = st.choices[n];
    S.p += c.points; S.t = clamp(S.t + c.trust); S.k[S.s] = n; S.ph = 'fb';
    Scorm.interaction(S.s, st.id, 'abc'.charAt(n), c.points === 2 ? 'correct' : c.points === 1 ? 'neutral' : 'wrong');
    persist(); render();
  }

  function feedback() {
    var st = C.stages[S.s], c = st.choices[S.k[S.s]], last = S.s === C.stages.length - 1;
    var rate = c.points === 2 ? ['good', 'Strong response'] : c.points === 1 ? ['mid', 'Acceptable'] : ['bad', 'Weak response'];
    var d = c.trust > 0 ? '+' + c.trust : String(c.trust);
    app.innerHTML = head('Decision ' + (S.s + 1) + ' of ' + C.stages.length + ' · ' + E(st.title))
      + '<div class="grid"><div>' + scene(mood(S.t)) + meter() + '</div><div>'
      + '<div class="bubble you"><p class="who">You</p><p>' + E(c.text) + '</p></div>'
      + '<div class="bubble them"><p class="who">Daniel</p><p>' + E(c.reply) + '</p></div>'
      + '<div class="card fb"><h2 id="h"><span class="chip ' + rate[0] + '">' + rate[1] + '</span> <span class="delta">Trust ' + d + '</span></h2><p>' + E(c.feedback) + '</p>'
      + '<button class="btn" id="next">' + (last ? 'See your result' : 'Next decision') + '</button></div></div></div></div>';
    Course.say(rate[1] + '. ' + c.feedback);
    Course.focus(document.getElementById('h'));
    document.getElementById('next').onclick = function () { if (last) { finish(); } else { S.s++; S.ph = 'ask'; persist(); render(); } };
  }

  function finish() {
    S.ph = 'end'; var r = Scorm.score(S.p, maxPts, pass); S.pct = r.pct; S.ok = r.passed; persist(); render();
  }

  function end() {
    var r = C.result, b = band(S.t), en = C.endings[b], pct = maxPts ? Math.round(S.p / maxPts * 100) : 0, ok = pct >= pass;
    var h = head('Result') + '<div class="card end"><div class="endtop">' + Course.ring(pct, ok) + '<div><h2 id="h">' + E(ok ? 'You passed' : 'Not passed yet') + '</h2>'
      + '<p>' + E(S.p + ' of ' + maxPts + ' points. Pass mark ' + pass + '%.') + '</p><p>' + E(ok ? r.pass : r.fail) + '</p></div></div>'
      + '<div class="outcome"><h3>' + E(en.title) + '</h3><p>' + E(en.text) + '</p></div>'
      + '<h3>' + E(r.reviewHeading) + '</h3><ol class="review">';
    for (var n = 0; n < C.stages.length; n++) {
      var st = C.stages[n], c = st.choices[S.k[n]] || st.choices[0], bestC = st.choices[0];
      for (var m = 1; m < st.choices.length; m++) if (st.choices[m].points > bestC.points) bestC = st.choices[m];
      h += '<li><p class="rt">' + E(st.title) + ' <span class="chip ' + (c.points === 2 ? 'good' : c.points === 1 ? 'mid' : 'bad') + '">' + c.points + ' / 2</span></p><p>You said: “' + E(c.text) + '”</p>'
        + (c.points < 2 ? '<p class="bestline"><strong>' + E(r.best) + ':</strong> “' + E(bestC.text) + '”</p>' : '') + '</li>';
    }
    app.innerHTML = h + '</ol><button class="btn ghost" id="again">' + E(r.retry) + '</button>' + (connected ? '<p class="note">Your result has been recorded. You can close this window.</p>' : '') + '</div></div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + S.p + ' of ' + maxPts + ' points.');
    Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'ask'; persist(); render(); };
  }

  function render() { if (S.ph === 'end') end(); else if (S.ph === 'fb') feedback(); else if (S.ph === 'ask') ask(); else intro(); }
  Course.onExit();
  render();
})();
