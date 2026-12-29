/* Shared SCORM wrapper for every demo course. ES5 only, no dependencies.
   Talks to window.API (SCORM 1.2) or window.API_1484_11 (SCORM 2004) if an LMS provides one.
   With no LMS it runs in preview mode: nothing is sent anywhere and resume data stays in this browser tab. */
var Scorm = (function () {
  var api = null, ver = null, started = new Date(), finished = false, mem = {};

  function find(w, name) {
    var n = 0;
    while (w && n < 12) {
      try { if (w[name]) return w[name]; } catch (e) { return null; }
      if (w.parent && w.parent !== w) w = w.parent; else break;
      n++;
    }
    return null;
  }
  function locate() {
    var w = window, o = null;
    try { o = w.opener || null; } catch (e) { o = null; }
    api = find(w, 'API_1484_11') || (o && find(o, 'API_1484_11'));
    if (api) { ver = '2004'; return; }
    api = find(w, 'API') || (o && find(o, 'API'));
    if (api) ver = '1.2';
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function t12(ms) { var s = Math.round(ms / 1000); return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60); }
  function t04(ms) { var s = Math.round(ms / 1000); return 'PT' + Math.floor(s / 3600) + 'H' + Math.floor((s % 3600) / 60) + 'M' + (s % 60) + 'S'; }

  function set(k12, k04, val) {
    if (!api) { mem[k12 || k04] = String(val); return; }
    try { if (ver === '1.2' && k12) api.LMSSetValue(k12, String(val)); else if (ver === '2004' && k04) api.SetValue(k04, String(val)); } catch (e) { /* an LMS that throws must not break the course */ }
  }
  function get(k12, k04) {
    if (!api) return mem[k12 || k04] || '';
    try { return String(ver === '1.2' ? api.LMSGetValue(k12) : api.GetValue(k04)); } catch (e) { return ''; }
  }
  function commit() { if (!api) return; try { if (ver === '1.2') api.LMSCommit(''); else api.Commit(''); } catch (e) { /* ignore */ } }

  return {
    /** Connects to the LMS. Returns true when a SCORM API was found. */
    init: function () {
      locate();
      if (!api) { try { mem['cmi.suspend_data'] = sessionStorage.getItem('scormdemo.s') || ''; mem['cmi.core.lesson_location'] = sessionStorage.getItem('scormdemo.l') || ''; } catch (e) { /* ignore */ } return false; }
      var ok;
      try { ok = ver === '1.2' ? api.LMSInitialize('') : api.Initialize(''); } catch (e) { api = null; return false; }
      if (String(ok) !== 'true') { api = null; return false; }
      var st = get('cmi.core.lesson_status', 'cmi.completion_status');
      if (st === 'not attempted' || st === 'unknown' || st === '') set('cmi.core.lesson_status', 'cmi.completion_status', 'incomplete');
      return true;
    },
    connected: function () { return !!api; },
    version: function () { return ver; },
    /** The pass mark (0 to 100) the LMS asks for, or null when it gives none. */
    mastery: function () {
      var m = parseFloat(get('cmi.student_data.mastery_score', 'cmi.scaled_passing_score'));
      if (isNaN(m)) return null; return ver === '2004' ? Math.round(m * 100) : m;
    },
    location: function (loc) {
      if (loc === undefined) return get('cmi.core.lesson_location', 'cmi.location');
      set('cmi.core.lesson_location', 'cmi.location', loc); commit();
      if (!api) { try { sessionStorage.setItem('scormdemo.l', String(loc)); } catch (e) { /* ignore */ } }
    },
    suspend: function (data) {
      if (data === undefined) return get('cmi.suspend_data', 'cmi.suspend_data');
      set('cmi.suspend_data', 'cmi.suspend_data', data); commit();
      if (!api) { try { sessionStorage.setItem('scormdemo.s', String(data)); } catch (e) { /* ignore */ } }
    },
    /** Records the final score as a percentage. Returns { pct, passed }. */
    score: function (raw, max, passMark) {
      var pct = max > 0 ? Math.round((raw / max) * 100) : 0, passed = pct >= passMark;
      set('cmi.core.score.raw', 'cmi.score.raw', pct); set('cmi.core.score.min', 'cmi.score.min', 0); set('cmi.core.score.max', 'cmi.score.max', 100);
      set(null, 'cmi.score.scaled', (pct / 100).toFixed(2));
      set('cmi.core.lesson_status', 'cmi.success_status', passed ? 'passed' : 'failed');
      set(null, 'cmi.completion_status', 'completed');
      commit(); return { pct: pct, passed: passed };
    },
    /** For courses with no score: mark them completed. */
    complete: function () { set('cmi.core.lesson_status', 'cmi.completion_status', 'completed'); set(null, 'cmi.success_status', 'passed'); commit(); },
    /** result: 'correct' | 'wrong' | 'neutral'. response: a short string such as 'b'. */
    interaction: function (n, id, response, result) {
      var p = 'cmi.interactions.' + n + '.';
      set(p + 'id', p + 'id', id); set(p + 'type', p + 'type', 'choice');
      set(p + 'student_response', p + 'learner_response', response);
      set(p + 'result', p + 'result', result === 'wrong' && ver === '2004' ? 'incorrect' : result);
      commit();
    },
    finish: function () {
      if (!api || finished) return; finished = true;
      var ms = new Date() - started;
      set('cmi.core.session_time', 'cmi.session_time', ver === '1.2' ? t12(ms) : t04(ms));
      set('cmi.core.exit', 'cmi.exit', 'suspend'); commit();
      try { if (ver === '1.2') api.LMSFinish(''); else api.Terminate(''); } catch (e) { /* ignore */ }
      api = null;
    }
  };
})();
