/* Course 10: interactive video. A silent animated handover that pauses for questions and replays a part after a weak answer.
   If the browser cannot play the video, the same animation runs from scene.js. Text comes from content.js. ES5 only. */
(function () {
  var C = window.CONTENT, app = document.getElementById('app'), E = Course.esc, Q = C.questions, NQ = Q.length;
  var connected = Scorm.init(), pass = Scorm.mastery() || C.passMark;
  var S = fresh(); // { i: question index, pts: [0|1 per question], ph }
  function fresh() { return { i: 0, pts: [], ph: 'intro' }; }
  var saved = Course.load();
  if (saved && typeof saved.i === 'number' && saved.i <= NQ && saved.pts) S = { i: saved.i, pts: saved.pts, ph: saved.ph === 'end' ? 'end' : saved.ph === 'watch' ? 'watch' : 'intro' };
  function persist() { Course.save({ i: S.i, pts: S.pts, ph: S.ph }); }
  function total() { var p = 0; S.pts.forEach(function (x) { p += x || 0; }); return p; }

  /* ---- playback engine: a video element, or the scene clock when video is not available ---- */
  var player = null;
  function makePlayer(stage, onReady) {
    var forceSvg = /#svg/.test(location.hash), vid = document.createElement('video'), mode = 'video', svg = null, clock = 0, running = false, last = 0, raf = 0, ready = false, pending = false;
    function useSvg() {
      if (mode === 'svg') return; mode = 'svg';
      var was = vid.currentTime || clock, wasPlaying = running;
      try { vid.pause(); } catch (e) { /* ignore */ }
      vid.style.display = 'none';
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'scene'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', C.video.label);
      stage.appendChild(svg); clock = was; Scene.render(svg, clock); running = wasPlaying; last = 0; if (wasPlaying) loop(); finish();
    }
    function finish() { if (!ready) { ready = true; onReady(api); } }
    function loop() { cancelAnimationFrame(raf); raf = requestAnimationFrame(function (ts) { if (!running) return; if (last) clock += (ts - last) / 1000; last = ts; Scene.render(svg, clock); if (clock >= Scene.DURATION) { running = false; } else loop(); }); }
    var api = {
      mode: function () { return mode; },
      pos: function () { return mode === 'video' ? vid.currentTime : clock; },
      seek: function (t) {
        if (mode === 'video') {
          try { vid.currentTime = t; } catch (e) { /* ignore */ }
          // A server without byte-range support cannot seek a video. Detect that and switch to the animation.
          pending = true; setTimeout(function () { if (mode === 'video' && pending) { useSvg(); clock = t; Scene.render(svg, t); } }, 700);
        } else { clock = t; Scene.render(svg, clock); }
      },
      play: function () { if (mode === 'video') { var p = vid.play(); if (p && p.catch) p.catch(function () { useSvg(); api.play(); }); } else { running = true; last = 0; loop(); } },
      pause: function () { if (mode === 'video') vid.pause(); else running = false; },
      ended: function () { return mode === 'video' ? vid.ended : clock >= Scene.DURATION; },
      playing: function () { return mode === 'video' ? !vid.paused && !vid.ended : running; }
    };
    if (forceSvg || !(vid.canPlayType && (vid.canPlayType('video/mp4; codecs="avc1.42E01E"') || vid.canPlayType('video/webm; codecs="vp9"')))) { stage.appendChild(vid); useSvg(); return api; }
    vid.className = 'scene'; vid.setAttribute('playsinline', ''); vid.setAttribute('preload', 'auto'); vid.muted = true; vid.setAttribute('aria-label', C.video.label); vid.controls = false;
    vid.innerHTML = '<source src="' + C.video.mp4 + '" type="video/mp4"><source src="' + C.video.webm + '" type="video/webm">';
    stage.appendChild(vid);
    var srcs = vid.getElementsByTagName('source'); srcs[srcs.length - 1].addEventListener('error', useSvg); vid.addEventListener('error', useSvg);
    vid.addEventListener('seeked', function () { pending = false; });
    vid.addEventListener('loadeddata', function () { if (vid.seekable && vid.seekable.length && vid.seekable.end(0) > 5) finish(); else setTimeout(function () { if (vid.seekable && vid.seekable.length && vid.seekable.end(0) > 5) finish(); else useSvg(); }, 800); });
    setTimeout(function () { if (!ready) useSvg(); }, 4000);
    return api;
  }

  /* ---- screens ---- */
  function intro() {
    var n = C.intro;
    app.innerHTML = Course.head(C.title, C.minutes + ' minutes') + '<div class="card intro"><h2 id="h">' + E(n.heading) + '</h2><p>' + E(n.body) + '</p><p>' + E(n.task) + '</p><button class="btn" id="go">' + E(n.start) + '</button></div></div>';
    Course.focus(document.getElementById('h'));
    document.getElementById('go').onclick = function () { S.ph = 'watch'; persist(); render(); };
  }

  function watch() {
    var qi = S.i; if (qi >= NQ) return finish();
    var q = Q[qi], tries = 0, target = q.at, mode = 'play', capsOn = true, raf = 0, awaiting = false, qEl;
    Scorm.location('question-' + (qi + 1));
    var transcript = '<details class="tr"><summary>Transcript</summary><ol>' + C.cues.map(function (c) { return '<li>' + E(c.text) + '</li>'; }).join('') + '</ol></details>';
    app.innerHTML = Course.head(C.title, 'Question ' + (qi + 1) + ' of ' + NQ) + '<div class="stage" id="stage"></div><div class="cap" id="cap" aria-hidden="true"></div>'
      + '<div class="bar"><button type="button" class="btn small" id="pp">Play</button><button type="button" class="btn ghost small" id="cc" aria-pressed="true">Captions on</button><div class="prog" role="progressbar" aria-label="Video progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="pf"></i></div></div>'
      + '<div id="qa"></div>' + transcript + '</div>';
    var stage = document.getElementById('stage'), cap = document.getElementById('cap'), pp = document.getElementById('pp'), cc = document.getElementById('cc'), pf = document.getElementById('pf'), qa = document.getElementById('qa');
    player = makePlayer(stage, function (p) { p.seek(q.segFrom); draw(); });

    function cue(t) { for (var i = 0; i < C.cues.length; i++) if (t >= C.cues[i].from && t < C.cues[i].to) return C.cues[i].text; return ''; }
    function draw() {
      if (!player) return; var t = player.pos();
      cap.textContent = capsOn ? cue(t) : ''; cap.className = 'cap' + (capsOn && cap.textContent ? ' on' : '');
      var segFrom = mode === 'review' ? q.review[0] : q.segFrom, span = Math.max(0.1, target - segFrom), pct = Math.max(0, Math.min(100, (t - segFrom) / span * 100));
      pf.style.width = pct + '%'; pf.parentNode.setAttribute('aria-valuenow', Math.round(pct));
      pp.textContent = player.playing() ? 'Pause' : 'Play';
    }
    function tick() {
      cancelAnimationFrame(raf); raf = requestAnimationFrame(function () {
        if (!player) return; draw();
        if ((player.playing() || player.ended()) && player.pos() >= target - 0.05) { player.pause(); player.seek(target); draw(); arrived(); return; }
        tick();
      });
    }
    function play() { if (awaiting) return; player.play(); tick(); }
    function toggle() { if (awaiting) return; if (player.playing()) { player.pause(); draw(); } else play(); }
    pp.onclick = toggle;
    cc.onclick = function () { capsOn = !capsOn; cc.setAttribute('aria-pressed', capsOn ? 'true' : 'false'); cc.textContent = capsOn ? 'Captions on' : 'Captions off'; draw(); };
    document.onkeydown = function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (e.key === 'c' || e.key === 'C') { cc.onclick(); }
      else if ((e.key === 'k' || e.key === 'K' || (e.key === ' ' && tag !== 'BUTTON' && tag !== 'SUMMARY'))) { e.preventDefault(); toggle(); }
    };

    function arrived() {
      if (mode === 'review') { mode = 'play'; target = q.at; player.seek(q.at); }
      awaiting = true; pp.disabled = true; ask();
    }
    function ask() {
      qa.innerHTML = '<div class="card askcard"><p class="chip">' + (tries ? 'Try again' : 'Your decision') + '</p><div id="qbox"></div></div>';
      qEl = document.getElementById('qbox');
      Course.say('The video has paused. Question: ' + q.prompt);
      Course.question(qEl, q, { onAnswer: function (ok, i) {
        Scorm.interaction(qi, 'q' + (qi + 1), 'abc'.charAt(i), ok ? 'correct' : 'wrong');
        var first = tries === 0; tries++;
        if (ok && first) S.pts[qi] = 1; else if (S.pts[qi] == null) S.pts[qi] = 0;
        persist();
        var box = document.getElementById('qextra'), again = !ok && first;
        box.innerHTML = '<button type="button" class="btn" id="nx">' + (again ? 'Watch that part again' : qi === NQ - 1 ? 'See my result' : 'Continue the video') + '</button>';
        var nx = document.getElementById('nx'); nx.focus();
        nx.onclick = function () {
          qa.innerHTML = '';
          if (again) { mode = 'review'; target = q.review[1]; player.seek(q.review[0]); awaiting = false; pp.disabled = false; play(); }
          else { S.i = qi + 1; persist(); if (S.i >= NQ) finish(); else watch(); }
        };
      } });
    }
    document.getElementById('stage').focus && 0;
  }

  function finish() { S.ph = 'end'; var t = total(); Scorm.score(t, NQ, pass); persist(); render(); }

  function end() {
    var t = total(), pct = Math.round(t / NQ * 100), ok = pct >= pass, r = C.result;
    var rev = '<h3>' + E(r.review) + '</h3><ol class="rev">';
    Q.forEach(function (q, i) { var got = S.pts[i] === 1; rev += '<li><span class="chip ' + (got ? 'good' : 'bad') + '">' + (got ? 'First try' : 'Needed a retry') + '</span> ' + E(q.explain) + '</li>'; });
    app.innerHTML = Course.head(C.title, 'Result') + Course.result({ pct: pct, ok: ok, pass: pass, line: t + ' of ' + NQ + ' questions right on the first try. Pass mark ' + pass + '%.', message: ok ? r.pass : r.fail, extra: rev + '</ol>', retry: r.retry, connected: connected }) + '</div>';
    Course.say((ok ? 'You passed. ' : 'Not passed yet. ') + t + ' of ' + NQ + '.'); Course.focus(document.getElementById('h'));
    document.getElementById('again').onclick = function () { S = fresh(); S.ph = 'watch'; persist(); render(); };
  }
  function render() { document.onkeydown = null; player = null; if (S.ph === 'end') end(); else if (S.ph === 'watch') watch(); else intro(); }
  Course.onExit(); render();
})();
