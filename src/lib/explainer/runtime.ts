// The player that ships inside the SCORM package AND runs inside the app (one implementation). Plain browser JavaScript, no dependencies,
// no localStorage. The pure core (timeline, tracker, SCORM client, controller) is also executed by the unit tests.
export const RUNTIME_JS = String.raw`(function (global) {
'use strict';
var EASE = function (p) { return 1 - Math.pow(1 - p, 3); };
function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
function wordCount(s) { var m = String(s).trim().match(/\S+/g); return m ? m.length : 0; }
function lineDuration(text) { return Math.max(2.2, wordCount(text) / 2.7 + 0.5); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function fmtTime(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + pad(s % 60); }

// ---- timeline: built from the caption text, so editing a caption re-times the scene
function buildTimeline(def) {
  var t = 0, scenes = [];
  def.scenes.forEach(function (s, i) {
    var starts = [], durs = [], acc = 0;
    s.captions.forEach(function (c) { var d = lineDuration(c); starts.push(acc); durs.push(d); acc += d; });
    scenes.push({ index: i, start: t, duration: acc + 1, lineStarts: starts, lineDurs: durs, lines: s.captions.length });
    t += acc + 1;
  });
  return { scenes: scenes, total: t, seconds: Math.ceil(t) };
}
function locate(tl, t) {
  t = clamp(t, 0, tl.total - 0.000001);
  for (var i = tl.scenes.length - 1; i >= 0; i--) {
    var sc = tl.scenes[i];
    if (t >= sc.start) { var local = t - sc.start, line = 0; for (var k = sc.lineStarts.length - 1; k >= 0; k--) if (local >= sc.lineStarts[k]) { line = k; break; } return { scene: i, local: local, line: line }; }
  }
  return { scene: 0, local: 0, line: 0 };
}
// derived state: progress of an element is a pure function of the scene time (so scrubbing is exact)
function elementP(sc, local, l, o, d) { var line = Math.min(l || 0, sc.lines - 1); return EASE(clamp((local - (sc.lineStarts[line] + (o || 0))) / (d || 0.6), 0, 1)); }

// ---- watched seconds: one flag per second
function Tracker(seconds, flags) {
  this.n = seconds; this.f = []; for (var i = 0; i < seconds; i++) this.f.push(flags && flags.charAt(i) === '1' ? 1 : 0);
}
Tracker.prototype.mark = function (t) { var i = Math.floor(t); if (i >= 0 && i < this.n) this.f[i] = 1; };
Tracker.prototype.count = function () { var c = 0; for (var i = 0; i < this.n; i++) c += this.f[i]; return c; };
Tracker.prototype.progress = function () { return this.n ? this.count() / this.n : 0; };
Tracker.prototype.complete = function () { return this.progress() >= 0.9; };
Tracker.prototype.encode = function () { return JSON.stringify({ v: 1, w: this.f.join('') }); };
function parseSuspend(s) { try { var j = JSON.parse(s || ''); return j && j.v === 1 && typeof j.w === 'string' && /^[01]*$/.test(j.w) ? j.w : ''; } catch (e) { return ''; } }

// ---- SCORM: formats and API client (1.2 and 2004; a small mock of the LMS side lives in the tests)
function isoDur(sec) { sec = Math.max(0, Math.round(sec)); return 'PT' + Math.floor(sec / 3600) + 'H' + Math.floor((sec % 3600) / 60) + 'M' + (sec % 60) + 'S'; }
function hms(sec) { sec = Math.max(0, Math.round(sec)); return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor((sec % 3600) / 60)) + ':' + pad(sec % 60) + '.00'; }
function locStr(scene, local) { return 'scene:' + (scene + 1) + '|t:' + Math.floor(local); }
function parseLoc(s) { var m = /^scene:(\d+)\|t:(\d+)$/.exec(s || ''); return m ? { scene: +m[1] - 1, t: +m[2] } : null; }
function findApi(win, name) {
  var w = win, tries = 0;
  while (w && tries++ < 500) { try { if (w[name]) return w[name]; } catch (e) { return null; } if (w.parent && w.parent !== w) w = w.parent; else break; }
  try { if (win.opener && win.opener !== win && win.opener[name]) return win.opener[name]; } catch (e2) { /* cross-origin */ }
  return null;
}
function ScormClient(win, standard) {
  var a2 = findApi(win, 'API_1484_11'), a1 = findApi(win, 'API'); this.api = null; this.v = null; this.ok = false;
  if (standard === '1.2') { this.api = a1; this.v = a1 ? '1.2' : null; }
  else if (standard === '2004') { this.api = a2; this.v = a2 ? '2004' : null; }
  else if (a2) { this.api = a2; this.v = '2004'; } else if (a1) { this.api = a1; this.v = '1.2'; }
  this.K = this.v === '2004' ? { loc: 'cmi.location', status: 'cmi.completion_status', exit: 'cmi.exit', time: 'cmi.session_time', progress: 'cmi.progress_measure', suspend: 'cmi.suspend_data' }
    : { loc: 'cmi.core.lesson_location', status: 'cmi.core.lesson_status', exit: 'cmi.core.exit', time: 'cmi.core.session_time', suspend: 'cmi.suspend_data' };
}
ScormClient.prototype.init = function () { if (!this.api) return false; var r = this.v === '2004' ? this.api.Initialize('') : this.api.LMSInitialize(''); this.ok = (r === 'true' || r === true); return this.ok; };
ScormClient.prototype.get = function (k) { return String((this.v === '2004' ? this.api.GetValue(k) : this.api.LMSGetValue(k)) || ''); };
ScormClient.prototype.set = function (k, val) { return this.v === '2004' ? this.api.SetValue(k, String(val)) : this.api.LMSSetValue(k, String(val)); };
ScormClient.prototype.commit = function () { return this.v === '2004' ? this.api.Commit('') : this.api.LMSCommit(''); };
ScormClient.prototype.read = function () { return { location: this.get(this.K.loc), status: this.get(this.K.status), suspend: this.get(this.K.suspend) }; };
ScormClient.prototype.write = function (o) {
  this.set(this.K.loc, o.loc); this.set(this.K.suspend, o.suspend);
  if (this.v === '2004') { this.set(this.K.progress, o.progress.toFixed(4)); this.set(this.K.time, isoDur(o.sessionSec)); } else this.set(this.K.time, hms(o.sessionSec));
  this.set(this.K.status, o.completed ? 'completed' : 'incomplete');
};
ScormClient.prototype.finish = function (completed) {
  this.set(this.K.exit, completed ? (this.v === '2004' ? 'normal' : '') : 'suspend');   // set exit, commit, then terminate
  this.commit(); if (this.v === '2004') this.api.Terminate(''); else this.api.LMSFinish(''); this.ok = false;
};

// ---- controller: playback clock + tracking + sync rules (every 6 s of playback, and on pause, seek, scene change, completion, end, exit)
function Controller(def, opts) {
  opts = opts || {}; this.def = def; this.tl = buildTimeline(def); this.tracker = new Tracker(this.tl.seconds, opts.flags || ''); this.scorm = opts.scorm || null;
  this.t = 0; this.playing = false; this.speed = 1; this.sinceSync = 0; this.sessionSec = 0; this.completed = !!opts.alreadyCompleted;
  this.sceneIdx = 0; this.finished = false; this.exited = false; this.started = false; this.ls = {};
}
Controller.prototype.on = function (n, f) { (this.ls[n] = this.ls[n] || []).push(f); };
Controller.prototype.emit = function (n, a) { (this.ls[n] || []).forEach(function (f) { f(a); }); };
Controller.prototype.pos = function () { return locate(this.tl, this.t); };
Controller.prototype.play = function () { if (this.t >= this.tl.total - 0.001) { this.t = 0; this.sceneIdx = 0; this.finished = false; } this.playing = true; this.started = true; this.emit('state'); };
Controller.prototype.pause = function () { if (!this.playing) return; this.playing = false; this.sync('pause'); this.emit('state'); };
Controller.prototype.seek = function (t) { this.t = clamp(t, 0, this.tl.total - 0.001); this.sceneIdx = this.pos().scene; this.finished = false; this.sync('seek'); this.emit('seek'); };
Controller.prototype.seekQuiet = function (t) { this.t = clamp(t, 0, this.tl.total - 0.001); this.sceneIdx = this.pos().scene; this.emit('seek'); };
Controller.prototype.resume = function (loc) { var r = parseLoc(loc); if (!r || !this.tl.scenes.length) return false; var sc = this.tl.scenes[clamp(r.scene, 0, this.tl.scenes.length - 1)]; this.t = clamp(sc.start + r.t, sc.start, sc.start + sc.duration - 0.001); this.sceneIdx = sc.index; return true; };
Controller.prototype.tick = function (dt) {
  if (!this.playing) return;
  var step = Math.min(dt, 0.1), adv = step * this.speed;
  this.t = Math.min(this.tl.total, this.t + adv); this.sessionSec += step; this.sinceSync += adv;
  this.tracker.mark(Math.min(this.t, this.tl.total - 0.001));
  var p = this.pos();
  if (p.scene !== this.sceneIdx) { this.sceneIdx = p.scene; this.sync('scene'); this.emit('scene'); }
  if (!this.completed && this.tracker.complete()) { this.completed = true; this.sync('complete'); this.emit('complete'); }
  else if (this.sinceSync >= 6) this.sync('interval');
  if (this.t >= this.tl.total) { this.playing = false; this.finished = true; this.sync('end'); this.emit('state'); }
  this.emit('frame');
};
Controller.prototype.visit = function (i) {          // slide mode (reduced motion): showing a slide counts its seconds as watched
  var sc = this.tl.scenes[clamp(i, 0, this.tl.scenes.length - 1)]; this.t = sc.start; this.sceneIdx = sc.index;
  for (var s = Math.floor(sc.start); s < Math.ceil(sc.start + sc.duration); s++) this.tracker.mark(s);
  this.started = true; this.sync('scene'); if (!this.completed && this.tracker.complete()) { this.completed = true; this.sync('complete'); this.emit('complete'); } this.emit('seek');
};
Controller.prototype.snapshot = function () { var p = this.pos(); return { loc: locStr(p.scene, p.local), suspend: this.tracker.encode(), progress: this.tracker.progress(), sessionSec: this.sessionSec, completed: this.completed }; };
Controller.prototype.sync = function (reason) { this.sinceSync = 0; var s = this.scorm; if (!s || !s.ok) return; s.write(this.snapshot()); s.commit(); this.emit('sync', reason); };
Controller.prototype.exit = function () { if (this.exited) return; this.exited = true; this.playing = false; var s = this.scorm; if (s && s.ok) { s.write(this.snapshot()); s.finish(this.completed); } };

// Voice-over. Some browsers drop a line that is queued straight after cancel() while the speech engine is still starting, so only cancel when
// something is really speaking, wait a moment after a cancel, and keep the utterance referenced. Online voices (for example Chrome's "Google ..."
// voices) connect to a server on first use and can take seconds to start, so a built-in (local) English voice is preferred, the engine can be
// warmed up early with a silent line, and the caller is told when speech has really started.
function createSpeaker(synth, Utt, getRate, timers) {
  var voice = null, cur = null, timer = 0, warmed = false;
  function pick() {
    try {
      var vs = synth.getVoices ? synth.getVoices() : [], any = null;
      for (var i = 0; i < vs.length; i++) { if (!/^en([-_]|$)/i.test(vs[i].lang)) continue; if (vs[i].localService) { voice = vs[i]; return; } if (!any) any = vs[i]; }
      voice = any;
    } catch (e) { /* ignore */ }
  }
  pick(); try { if (synth.addEventListener) synth.addEventListener('voiceschanged', pick); } catch (e) { /* ignore */ }
  function say(text, started) {
    var u = new Utt(text); u.rate = getRate(); u.lang = 'en'; if (voice) u.voice = voice;
    if (started) { var once = false, fire = function () { if (!once) { once = true; started(); } }; u.onstart = fire; u.onerror = fire; }
    cur = u; synth.speak(u);
  }
  function clear() { if (timer) { timers.clear(timer); timer = 0; } }
  return {
    speak: function (text, started) { try { clear(); if (synth.speaking || synth.pending) { synth.cancel(); timer = timers.set(function () { timer = 0; try { say(text, started); } catch (e) { if (started) started(); } }, 60); } else say(text, started); } catch (e) { if (started) started(); } },
    warm: function () { try { if (warmed || synth.speaking || synth.pending) return; warmed = true; var u = new Utt(' '); u.volume = 0; if (voice) u.voice = voice; cur = u; synth.speak(u); } catch (e) { /* ignore */ } },
    stop: function () { try { clear(); cur = null; synth.cancel(); } catch (e) { /* ignore */ } }
  };
}

// Which line has been spoken. This is separate from which caption is on screen: the first caption is drawn before Play is pressed, so without this
// the first line was never spoken and speech only began when the second caption arrived. Pause, stop and restart clear it so the line is spoken again.
function createLineGate() {
  var key = '';
  return { due: function (scene, line, playing) { var k = scene + ':' + line; if (!playing || k === key) return false; key = k; return true; }, reset: function () { key = ''; } };
}

global.ExplainerCore = { createLineGate: createLineGate, createSpeaker: createSpeaker, buildTimeline: buildTimeline, locate: locate, elementP: elementP, lineDuration: lineDuration, wordCount: wordCount, Tracker: Tracker, parseSuspend: parseSuspend, ScormClient: ScormClient, Controller: Controller, isoDur: isoDur, hms: hms, locStr: locStr, parseLoc: parseLoc, findApi: findApi, fmtTime: fmtTime };

// ================= interface (browser only) =================
if (typeof document === 'undefined') return;
function h(tag, attrs, kids) { var e = document.createElement(tag); for (var k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); } (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e; }

function mount(root, def, opts) {
  opts = opts || {};
  var reduce = opts.reduceMotion === true || !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var scorm = new ScormClient(global, opts.standard || 'auto'), st = null;
  if (scorm.init()) st = scorm.read();
  var done = !!(st && (st.status === 'completed' || st.status === 'passed'));
  var c = new Controller(def, { scorm: scorm, flags: st ? parseSuspend(st.suspend) : '', alreadyCompleted: done });
  var resumed = !!(st && st.location && c.resume(st.location));
  var tl = c.tl, shownScene = -1, ccOn = true, voiceOn = true, speeds = [1, 1.25, 1.5], speedIdx = 0, raf = 0, last = 0, lastLine = -1, lastCount = -1, drag = false, hold = false, holdTimer = 0, voiceReady = false, gate = createLineGate();
  var canSpeak = !!(global.speechSynthesis && global.SpeechSynthesisUtterance);
  var speaker = canSpeak ? createSpeaker(global.speechSynthesis, global.SpeechSynthesisUtterance, function () { return c.speed; }, { set: function (f, ms) { return global.setTimeout(f, ms); }, clear: function (t) { global.clearTimeout(t); } }) : null;

  root.className = 'ex' + (reduce ? ' ex-reduce' : ''); root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Quick overview: ' + def.title);
  var stage = h('div', { 'class': 'ex-stage' }), svgHost = h('div', { 'class': 'ex-svg' });
  var big = h('button', { 'class': 'ex-bigplay', type: 'button', 'aria-label': 'Play the quick overview, about ' + Math.round(tl.total / 60 * 10) / 10 + ' minutes' }, [h('span', { 'class': 'ex-bigicon', 'aria-hidden': 'true', text: '\u25B6' }), h('span', { text: resumed ? 'Resume' : 'Play', 'class': 'ex-biglabel' })]);
  stage.appendChild(svgHost); stage.appendChild(big);
  var cap = h('p', { 'class': 'ex-cap', 'aria-live': 'polite' });
  var play = h('button', { 'class': 'ex-btn', type: 'button', 'aria-label': 'Play' , text: '\u25B6' }), restart = h('button', { 'class': 'ex-btn', type: 'button', 'aria-label': 'Restart from the beginning', text: '\u27F2' });
  var strip = h('canvas', { 'class': 'ex-strip', 'aria-hidden': 'true', width: tl.seconds, height: 1 }), fill = h('div', { 'class': 'ex-fill' }), thumb = h('div', { 'class': 'ex-thumb' }), marks = h('div', { 'class': 'ex-marks', 'aria-hidden': 'true' });
  tl.scenes.forEach(function (sc) { if (sc.index > 0) { var m = h('i', {}); m.style.left = (sc.start / tl.total * 100) + '%'; marks.appendChild(m); } });
  var scrub = h('div', { 'class': 'ex-scrub', role: 'slider', tabindex: '0', 'aria-label': 'Playback position', 'aria-valuemin': '0', 'aria-valuemax': String(Math.floor(tl.total)), 'aria-valuenow': '0' }, [strip, fill, marks, thumb]);
  var time = h('span', { 'class': 'ex-time', text: '0:00 / ' + fmtTime(tl.total) });
  var spd = h('button', { 'class': 'ex-btn ex-txt', type: 'button', 'aria-label': 'Playback speed 1 times. Press to change.', text: '1\u00D7' });
  var ccb = h('button', { 'class': 'ex-btn ex-txt', type: 'button', 'aria-pressed': 'true', 'aria-label': 'Captions', text: 'CC' });
  var vob = canSpeak ? h('button', { 'class': 'ex-btn ex-txt', type: 'button', 'aria-pressed': 'true', 'aria-label': 'Voice-over (on)', text: '\uD83D\uDD0A' })
    : h('button', { 'class': 'ex-btn ex-txt', type: 'button', disabled: 'disabled', 'aria-label': 'Voice-over is not available on this device', title: 'Voice-over is not available on this device', text: '\uD83D\uDD07' });
  var canFull = !!opts.fullscreen && !!global.parent && global.parent !== global, fullOn = false;
  var fsb = canFull ? h('button', { 'class': 'ex-btn ex-txt', type: 'button', 'aria-label': 'Full screen', title: 'Full screen', text: '\u26F6' }) : null;
  var trb = h('button', { 'class': 'ex-btn ex-txt', type: 'button', 'aria-expanded': 'false', text: 'Transcript' });
  var bar = h('div', { 'class': 'ex-bar' }, [play, restart, scrub, time, spd, ccb, vob, fsb, trb]);
  var trans = h('div', { 'class': 'ex-trans', hidden: 'hidden' }); def.scenes.forEach(function (s, i) { trans.appendChild(h('h3', { text: (i + 1) + '. ' + s.title })); var ul = h('ul'); s.captions.forEach(function (x) { ul.appendChild(h('li', { text: x })); }); trans.appendChild(ul); trans.appendChild(h('p', { 'class': 'ex-src', text: 'Source: ' + s.source })); });
  var note = h('p', { 'class': 'ex-note', text: (scorm.ok ? 'Your progress is saved to your learning record.' : 'Preview mode: no learning system was found, so progress is not saved.') + (canSpeak ? '' : ' Voice-over is not available on this device; captions are on.') });
  root.appendChild(stage); root.appendChild(cap); root.appendChild(bar); root.appendChild(trans); root.appendChild(note);

  var fx = []; function loadScene(i) {
    shownScene = i; svgHost.innerHTML = def.scenes[i].svg; fx = [].slice.call(svgHost.querySelectorAll('.fx'));
    fx.forEach(function (el) { if (el.classList.contains('fx-draw')) { var p = el.querySelector('path'); var len = 100; try { len = p.getTotalLength(); } catch (e) { /* not rendered */ } el.style.setProperty('--len', String(Math.ceil(len) + 2)); } });
  }
  function paintStrip() {
    var n = c.tracker.count(); if (n === lastCount) return; lastCount = n; var ctx = strip.getContext && strip.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, tl.seconds, 1); ctx.fillStyle = '#4FBF86'; for (var i = 0; i < tl.seconds; i++) if (c.tracker.f[i]) ctx.fillRect(i, 0, 1, 1);
  }
  function release() { hold = false; if (holdTimer) { global.clearTimeout(holdTimer); holdTimer = 0; } }
  function speak(text) {
    if (!voiceOn || !speaker) return;
    if (voiceReady) { speaker.speak(text); return; }
    hold = true; if (holdTimer) global.clearTimeout(holdTimer); holdTimer = global.setTimeout(function () { voiceReady = true; release(); }, 6000);   // never wait more than 6 s for the voice
    speaker.speak(text, function () { voiceReady = true; release(); });
  }
  function render() {
    var p = c.pos(); if (p.scene !== shownScene) { loadScene(p.scene); lastLine = -1; }
    var sc = tl.scenes[p.scene], local = reduce ? sc.duration : p.local;
    fx.forEach(function (el) { el.style.setProperty('--p', reduce ? '1' : elementP(sc, local, +el.getAttribute('data-l'), +el.getAttribute('data-o'), +el.getAttribute('data-d') || 0.6).toFixed(4)); });
    if (p.line !== lastLine || reduce) { lastLine = p.line; cap.textContent = reduce ? def.scenes[p.scene].captions.join(' ') : def.scenes[p.scene].captions[p.line]; }
    if (!reduce && gate.due(p.scene, p.line, c.playing)) speak(def.scenes[p.scene].captions[p.line]);
    var pct = c.t / tl.total * 100; fill.style.width = pct + '%'; thumb.style.left = pct + '%'; time.textContent = fmtTime(c.t) + ' / ' + fmtTime(tl.total);
    scrub.setAttribute('aria-valuenow', String(Math.floor(c.t))); scrub.setAttribute('aria-valuetext', 'Scene ' + (p.scene + 1) + ' of ' + tl.scenes.length + ', ' + def.scenes[p.scene].title + ', ' + fmtTime(c.t));
    cap.style.display = ccOn ? '' : 'none'; paintStrip();
  }
  function buttons() {
    var started = c.started; big.style.display = started || reduce ? 'none' : '';
    play.textContent = c.playing ? '\u275A\u275A' : (c.finished ? '\u21BB' : '\u25B6'); play.setAttribute('aria-label', c.playing ? 'Pause' : (c.finished ? 'Replay' : 'Play'));
  }
  function loop(ts) { if (!c.playing) { raf = 0; return; } var dt = last ? (ts - last) / 1000 : 0.016; last = ts; if (!hold) c.tick(dt); render(); raf = global.requestAnimationFrame(loop); }
  function go() { if (!raf) { last = 0; raf = global.requestAnimationFrame(loop); } }
  c.on('state', function () { buttons(); if (c.playing) go(); else { gate.reset(); release(); if (speaker) speaker.stop(); render(); } });
  c.on('seek', function () { render(); buttons(); });
  function toggle() { if (reduce) return; if (c.playing) c.pause(); else c.play(); }
  big.addEventListener('click', function () { toggle(); play.focus(); }); play.addEventListener('click', toggle);
  restart.addEventListener('click', function () { c.seek(0); lastLine = -1; gate.reset(); if (!reduce) c.play(); });
  spd.addEventListener('click', function () { speedIdx = (speedIdx + 1) % speeds.length; c.speed = speeds[speedIdx]; spd.textContent = speeds[speedIdx] + '\u00D7'; spd.setAttribute('aria-label', 'Playback speed ' + speeds[speedIdx] + ' times. Press to change.'); });
  ccb.addEventListener('click', function () { ccOn = !ccOn; ccb.setAttribute('aria-pressed', String(ccOn)); render(); });
  if (vob) vob.addEventListener('click', function () { voiceOn = !voiceOn; vob.setAttribute('aria-pressed', String(voiceOn)); vob.setAttribute('aria-label', 'Voice-over (' + (voiceOn ? 'on' : 'off') + ')'); vob.textContent = voiceOn ? '\uD83D\uDD0A' : '\uD83D\uDD07'; if (!voiceOn && speaker) { release(); speaker.stop(); } else if (c.playing) speak(def.scenes[c.pos().scene].captions[c.pos().line]); });
  function warm() { if (speaker) speaker.warm(); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (n) { global.document.addEventListener(n, warm, { once: true, passive: true }); });
  global.addEventListener('message', function (e) { if (e.source === global.parent && e.data && e.data.explainer === 'warm') warm(); });
  function setFull(on) {
    fullOn = !!on; root.classList.toggle('ex-full', fullOn);
    if (fsb) { fsb.textContent = fullOn ? '\u2715' : '\u26F6'; var l = fullOn ? 'Exit full screen' : 'Full screen'; fsb.setAttribute('aria-label', l); fsb.setAttribute('title', l); fsb.setAttribute('aria-pressed', String(fullOn)); }
  }
  function askFull() { try { global.parent.postMessage({ explainer: 'fullscreen', toggle: true }, '*'); } catch (e) { /* ignore */ } }
  if (fsb) fsb.addEventListener('click', askFull);
  root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && fullOn) { e.preventDefault(); askFull(); } });
  global.addEventListener('message', function (e) { if (e.source === global.parent && e.data && e.data.explainer === 'fullscreen' && typeof e.data.on === 'boolean') setFull(e.data.on); });
  trb.addEventListener('click', function () { var open = trans.hasAttribute('hidden'); if (open) trans.removeAttribute('hidden'); else trans.setAttribute('hidden', 'hidden'); trb.setAttribute('aria-expanded', String(open)); });
  function fromEvent(e) { var r = scrub.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * tl.total; }
  scrub.addEventListener('pointerdown', function (e) { if (reduce) return; drag = true; try { scrub.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } c.seekQuiet(fromEvent(e)); });
  scrub.addEventListener('pointermove', function (e) { if (drag) c.seekQuiet(fromEvent(e)); });
  scrub.addEventListener('pointerup', function () { if (drag) { drag = false; c.seek(c.t); } });
  scrub.addEventListener('keydown', function (e) {
    var p = c.pos(), k = e.key, handled = true;
    if (k === 'ArrowRight' || k === 'ArrowUp') c.seek(c.t + 5); else if (k === 'ArrowLeft' || k === 'ArrowDown') c.seek(c.t - 5);
    else if (k === 'Home') c.seek(0); else if (k === 'End') c.seek(tl.total - 0.01);
    else if (k === 'PageDown') c.seek(tl.scenes[Math.min(p.scene + 1, tl.scenes.length - 1)].start); else if (k === 'PageUp') c.seek(tl.scenes[Math.max(p.scene - (p.local > 1 ? 0 : 1), 0)].start);
    else handled = false;
    if (handled) e.preventDefault();
  });
  root.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'k') && !/^(BUTTON|INPUT|A)$/.test(e.target.tagName) && e.target !== scrub) { e.preventDefault(); toggle(); } });

  if (reduce) {                                         // reduced motion: captioned, click-through slides with every element revealed
    var idx = c.pos().scene, prev = h('button', { 'class': 'ex-btn ex-txt', type: 'button', text: 'Previous' }), next = h('button', { 'class': 'ex-btn ex-txt', type: 'button', text: 'Next' }), cnt = h('span', { 'class': 'ex-time' });
    var show = function (i) { idx = clamp(i, 0, tl.scenes.length - 1); c.visit(idx); cnt.textContent = 'Slide ' + (idx + 1) + ' of ' + tl.scenes.length; prev.disabled = idx === 0; next.disabled = idx === tl.scenes.length - 1; };
    prev.addEventListener('click', function () { show(idx - 1); }); next.addEventListener('click', function () { show(idx + 1); });
    root.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(idx + 1); if (e.key === 'ArrowLeft') show(idx - 1); });
    bar.innerHTML = ''; bar.appendChild(prev); bar.appendChild(cnt); bar.appendChild(next); bar.appendChild(ccb); if (fsb) bar.appendChild(fsb); bar.appendChild(trb); show(idx);
  } else { render(); buttons(); }
  if (global.IntersectionObserver) new global.IntersectionObserver(function (en) { if (!en[0].isIntersecting && c.playing) c.pause(); }, { threshold: 0.2 }).observe(root);
  global.document.addEventListener('visibilitychange', function () { if (document.hidden && c.playing) c.pause(); });
  if (global.parent && global.parent !== global && global.ResizeObserver) { var post = function () { try { global.parent.postMessage({ explainer: 'height', h: Math.ceil(document.body.scrollHeight) }, '*'); } catch (e) { /* ignore */ } }; new global.ResizeObserver(post).observe(document.body); post(); }
  var bye = function () { c.exit(); }; global.addEventListener('pagehide', bye); global.addEventListener('beforeunload', bye);
  return { controller: c, exit: bye };
}
global.ExplainerPlayer = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
`;

export const RUNTIME_CSS = String.raw`
.ex{--ex-bg:#0F1A22;--ex-panel:#16242F;--ex-line:#34495A;--ex-ink:#fff;--ex-muted:#B8C2CC;--ex-hi:#7FB8E3;max-width:960px;margin:0 auto;color:var(--ex-ink);font-family:'Hanken Grotesk',system-ui,'Segoe UI',Roboto,sans-serif;background:var(--ex-bg);border-radius:4px;overflow:hidden}
.ex-stage{position:relative;aspect-ratio:16/9;background:var(--ex-bg)}
.ex-svg,.ex-svg svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.fx{--p:0}
.fx-fade{opacity:var(--p);transform:translateY(calc((1 - var(--p)) * 16px))}
.fx-pop{opacity:var(--p);transform:scale(calc(.55 + .45 * var(--p)));transform-box:fill-box;transform-origin:center}
.fx-draw{--len:200;stroke-dasharray:var(--len);stroke-dashoffset:calc(var(--len) * (1 - var(--p)))}
.ex-bigplay{position:absolute;inset:0;margin:auto;width:min(60%,300px);height:84px;display:flex;align-items:center;justify-content:center;gap:14px;background:rgba(15,26,34,.88);color:#fff;border:3px solid var(--ex-hi);border-radius:4px;font:600 22px 'Jost',system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.ex-bigicon{font-size:26px;color:var(--ex-hi)}
@media (max-width:520px){.ex-bigplay{height:56px;width:min(70%,220px);font-size:17px;gap:10px;border-width:2px}.ex-bigicon{font-size:20px}}
.ex-full{max-width:none;height:100vh;height:100dvh;display:flex;flex-direction:column;border-radius:0}
.ex-full .ex-stage{aspect-ratio:auto;flex:1 1 auto;min-height:0}
.ex-full .ex-trans{max-height:28vh}
.ex-cap{margin:0;padding:12px 16px;min-height:3.4em;background:var(--ex-panel);color:#fff;font-size:17px;line-height:1.4;border-top:1px solid var(--ex-line)}
.ex-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--ex-panel);border-top:1px solid var(--ex-line);flex-wrap:wrap}
.ex-btn{min-width:40px;height:40px;padding:0 10px;background:transparent;color:#fff;border:2px solid var(--ex-line);border-radius:4px;font:600 15px 'Hanken Grotesk',system-ui,sans-serif;cursor:pointer}
.ex-btn:hover:not(:disabled){border-color:var(--ex-hi)} .ex-btn:disabled{opacity:.45;cursor:not-allowed} .ex-btn[aria-pressed=true],.ex-btn[aria-expanded=true]{background:rgba(127,184,227,.18);border-color:var(--ex-hi)}
.ex-scrub{position:relative;flex:1 1 220px;min-width:160px;height:40px;cursor:pointer;touch-action:none}
.ex-scrub:before{content:'';position:absolute;left:0;right:0;top:17px;height:6px;background:#2A3C4B;border-radius:3px}
.ex-strip{position:absolute;left:0;top:17px;width:100%;height:6px;image-rendering:pixelated;border-radius:3px;opacity:.55}
.ex-fill{position:absolute;left:0;top:17px;height:6px;background:var(--ex-hi);border-radius:3px;pointer-events:none}
.ex-marks i{position:absolute;top:13px;width:2px;height:14px;background:#fff;opacity:.7}
.ex-thumb{position:absolute;top:10px;width:20px;height:20px;margin-left:-10px;background:#fff;border:3px solid var(--ex-hi);border-radius:50%;pointer-events:none}
.ex-time{font-variant-numeric:tabular-nums;font-size:14px;color:var(--ex-muted);min-width:5.5em;text-align:center}
.ex-txt{font-size:14px}
.ex-trans{padding:12px 16px;background:var(--ex-bg);border-top:1px solid var(--ex-line);max-height:260px;overflow:auto;font-size:15px;line-height:1.45}
.ex-trans h3{margin:10px 0 4px;font:500 15px 'Jost',system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}.ex-trans ul{margin:0 0 4px;padding-left:20px}.ex-src{margin:0 0 6px;font-size:12px;color:var(--ex-muted)}
.ex-note{margin:0;padding:8px 16px 12px;background:var(--ex-panel);font-size:12px;color:var(--ex-muted)}
.ex :focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px var(--ex-hi)}
.ex-reduce .fx{opacity:1!important;transform:none!important;stroke-dashoffset:0!important}
@media (prefers-reduced-motion:reduce){.fx{transition:none}}
`;
