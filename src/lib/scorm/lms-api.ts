// The LMS side of the SCORM run-time: window.API (SCORM 1.2) and window.API_1484_11 (SCORM 2004).
// Pure TypeScript with no DOM dependency so it is unit-tested in isolation; the player mounts it on window.

export type ScormVersion = '1.2' | '2004';
export type Cmi = Record<string, string>;
export type Rollup = {
  completion: 'completed' | 'incomplete' | 'unknown'; success: 'passed' | 'failed' | 'unknown';
  score_raw: number | null; score_min: number | null; score_max: number | null; score_scaled: number | null;
  location: string; suspend_data: string;
  interactions: { id: string; type: string; response: string; result: string }[];
};
export type LmsOptions = {
  version: ScormVersion; learnerId: string; learnerName: string; entry: 'ab-initio' | 'resume';
  /** Previously stored data model (persistent elements only). */
  stored?: Cmi; masteryScore?: number | null; launchData?: string; credit?: boolean;
  onCommit: (cmi: Cmi, rollup: Rollup, finished: boolean) => void | Promise<void>;
  onNavRequest?: (req: string) => void;
  log?: (msg: string) => void;
};

const E = {
  '1.2': { 0: 'No error', 101: 'General exception', 201: 'Invalid argument error', 202: 'Element cannot have children', 203: 'Element not an array. Cannot have count', 301: 'Not initialized', 401: 'Not implemented error', 402: 'Invalid set value, element is a keyword', 403: 'Element is read only', 404: 'Element is write only', 405: 'Incorrect data type' },
  '2004': { 0: 'No error', 101: 'General exception', 102: 'General initialization failure', 103: 'Already initialized', 104: 'Content instance terminated', 111: 'General termination failure', 112: 'Termination before initialization', 113: 'Termination after termination', 122: 'Retrieve data before initialization', 123: 'Retrieve data after termination', 132: 'Store data before initialization', 133: 'Store data after termination', 142: 'Commit before initialization', 143: 'Commit after termination', 201: 'General argument error', 301: 'General get failure', 351: 'General set failure', 391: 'General commit failure', 401: 'Undefined data model element', 402: 'Unimplemented data model element', 403: 'Data model element value not initialized', 404: 'Data model element is read only', 405: 'Data model element is write only', 406: 'Data model element type mismatch', 407: 'Data model element value out of range', 408: 'Data model dependency not established' },
} as const;

// ---------------------------------------------------------------- data model definitions
type Rule = { ro?: boolean; wo?: boolean; vocab?: string[]; num?: [number, number]; max?: number; time?: 'hms' | 'iso'; persist?: boolean };
const V12_STATUS = ['passed', 'completed', 'failed', 'incomplete', 'browsed', 'not attempted'];
const V12_ITYPES = ['true-false', 'choice', 'fill-in', 'matching', 'performance', 'sequencing', 'likert', 'numeric'];
const V12_RESULT = ['correct', 'wrong', 'unanticipated', 'neutral'];
const V04_ITYPES = ['true-false', 'choice', 'fill-in', 'long-fill-in', 'matching', 'performance', 'sequencing', 'likert', 'numeric', 'other'];

const R12: Record<string, Rule> = {
  'cmi.core.student_id': { ro: true }, 'cmi.core.student_name': { ro: true }, 'cmi.core.credit': { ro: true }, 'cmi.core.entry': { ro: true },
  'cmi.core.total_time': { ro: true }, 'cmi.core.lesson_mode': { ro: true }, 'cmi.launch_data': { ro: true }, 'cmi.student_data.mastery_score': { ro: true },
  'cmi.student_data.max_time_allowed': { ro: true }, 'cmi.student_data.time_limit_action': { ro: true },
  'cmi.core.lesson_location': { max: 255, persist: true }, 'cmi.core.lesson_status': { vocab: V12_STATUS, persist: true },
  'cmi.core.score.raw': { num: [0, 100], persist: true }, 'cmi.core.score.min': { num: [0, 100], persist: true }, 'cmi.core.score.max': { num: [0, 100], persist: true },
  'cmi.core.exit': { wo: true, vocab: ['time-out', 'suspend', 'logout', ''] }, 'cmi.core.session_time': { wo: true, time: 'hms' },
  'cmi.suspend_data': { max: 4096, persist: true }, 'cmi.comments': { max: 4096, persist: true }, 'cmi.comments_from_lms': { ro: true },
  'cmi.student_preference.audio': { num: [-1, 100], persist: true }, 'cmi.student_preference.language': { max: 255, persist: true },
  'cmi.student_preference.speed': { num: [-100, 100], persist: true }, 'cmi.student_preference.text': { num: [-1, 1], persist: true },
};
const R12_ARRAY: Record<string, Record<string, Rule>> = {
  'cmi.objectives': { id: { max: 255, persist: true }, 'score.raw': { num: [0, 100], persist: true }, 'score.min': { num: [0, 100], persist: true }, 'score.max': { num: [0, 100], persist: true }, status: { vocab: V12_STATUS, persist: true } },
  'cmi.interactions': { id: { wo: true, max: 255, persist: true }, time: { wo: true, persist: true }, type: { wo: true, vocab: V12_ITYPES, persist: true }, weighting: { wo: true, persist: true },
    student_response: { wo: true, persist: true }, result: { wo: true, persist: true }, latency: { wo: true, persist: true } },
};
const R04: Record<string, Rule> = {
  'cmi.learner_id': { ro: true }, 'cmi.learner_name': { ro: true }, 'cmi.credit': { ro: true }, 'cmi.entry': { ro: true }, 'cmi.mode': { ro: true },
  'cmi.total_time': { ro: true }, 'cmi.launch_data': { ro: true }, 'cmi.scaled_passing_score': { ro: true }, 'cmi.completion_threshold': { ro: true },
  'cmi.max_time_allowed': { ro: true }, 'cmi.time_limit_action': { ro: true },
  'cmi.location': { max: 1000, persist: true }, 'cmi.completion_status': { vocab: ['completed', 'incomplete', 'not attempted', 'unknown'], persist: true },
  'cmi.success_status': { vocab: ['passed', 'failed', 'unknown'], persist: true }, 'cmi.progress_measure': { num: [0, 1], persist: true },
  'cmi.score.scaled': { num: [-1, 1], persist: true }, 'cmi.score.raw': { num: [-Infinity, Infinity], persist: true }, 'cmi.score.min': { num: [-Infinity, Infinity], persist: true }, 'cmi.score.max': { num: [-Infinity, Infinity], persist: true },
  'cmi.exit': { wo: true, vocab: ['time-out', 'suspend', 'logout', 'normal', ''] }, 'cmi.session_time': { wo: true, time: 'iso' },
  'cmi.suspend_data': { max: 64000, persist: true },
  'cmi.learner_preference.audio_level': { num: [0, Infinity], persist: true }, 'cmi.learner_preference.language': { max: 250, persist: true },
  'cmi.learner_preference.delivery_speed': { num: [0, Infinity], persist: true }, 'cmi.learner_preference.audio_captioning': { vocab: ['-1', '0', '1'], persist: true },
  'adl.nav.request': { vocab: ['continue', 'previous', 'exit', 'exitAll', 'abandon', 'abandonAll', 'suspendAll', '_none_'] },
};
const R04_ARRAY: Record<string, Record<string, Rule>> = {
  'cmi.objectives': { id: { max: 4000, persist: true }, 'score.scaled': { num: [-1, 1], persist: true }, 'score.raw': { num: [-Infinity, Infinity], persist: true }, 'score.min': { num: [-Infinity, Infinity], persist: true },
    'score.max': { num: [-Infinity, Infinity], persist: true }, success_status: { vocab: ['passed', 'failed', 'unknown'], persist: true }, completion_status: { vocab: ['completed', 'incomplete', 'not attempted', 'unknown'], persist: true },
    progress_measure: { num: [0, 1], persist: true }, description: { max: 250, persist: true } },
  'cmi.interactions': { id: { max: 4000, persist: true }, type: { vocab: V04_ITYPES, persist: true }, timestamp: { persist: true }, weighting: { num: [-Infinity, Infinity], persist: true },
    learner_response: { persist: true }, result: { persist: true }, latency: { persist: true }, description: { max: 250, persist: true } },
  'cmi.comments_from_learner': { comment: { max: 4000, persist: true }, location: { max: 250, persist: true }, timestamp: { persist: true } },
  'cmi.comments_from_lms': { comment: { ro: true }, location: { ro: true }, timestamp: { ro: true } },
};
// nested arrays inside an interaction: correct_responses.n.pattern, objectives.n.id
const NESTED = { correct_responses: 'pattern', objectives: 'id' } as const;

const CHILDREN: Record<string, string> = {
  'cmi.core._children': 'student_id,student_name,lesson_location,credit,lesson_status,entry,score,total_time,lesson_mode,exit,session_time',
  'cmi.core.score._children': 'raw,min,max', 'cmi.student_data._children': 'mastery_score,max_time_allowed,time_limit_action',
  'cmi.student_preference._children': 'audio,language,speed,text',
  'cmi.objectives._children': 'id,score,status', 'cmi.interactions._children': 'id,objectives,time,type,correct_responses,weighting,student_response,result,latency',
  'cmi._children': 'comments_from_learner,comments_from_lms,completion_status,completion_threshold,credit,entry,exit,interactions,launch_data,learner_id,learner_name,learner_preference,location,max_time_allowed,mode,objectives,progress_measure,scaled_passing_score,score,session_time,success_status,suspend_data,time_limit_action,total_time',
  'cmi.score._children': 'scaled,raw,min,max', 'cmi.learner_preference._children': 'audio_level,language,delivery_speed,audio_captioning',
  'cmi.comments_from_learner._children': 'comment,location,timestamp', 'cmi.comments_from_lms._children': 'comment,location,timestamp',
};

// ---------------------------------------------------------------- time helpers
export function parseHms(s: string): number | null {
  const m = /^(\d{2,4}):(\d{2}):(\d{2})(\.\d{1,2})?$/.exec(s); if (!m) return null;
  const mm = +m[2]!, ss = +m[3]!; if (mm > 59 || ss > 59) return null;
  return +m[1]! * 3600 + mm * 60 + ss + (m[4] ? +m[4] : 0);
}
export function parseIso(s: string): number | null {
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d{1,2})?)S)?)?$/.exec(s);
  if (!m || s === 'P' || s.endsWith('T')) return null;
  const [, y, mo, d, h, mi, se] = m; return (+(y ?? 0)) * 31536000 + (+(mo ?? 0)) * 2592000 + (+(d ?? 0)) * 86400 + (+(h ?? 0)) * 3600 + (+(mi ?? 0)) * 60 + (+(se ?? 0));
}
export const fmtHms = (sec: number) => { const s = Math.max(0, Math.round(sec)); const p = (n: number) => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600)).padStart(4, '0')}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };
export const fmtIso = (sec: number) => { const s = Math.max(0, Math.round(sec)); return `PT${Math.floor(s / 3600)}H${Math.floor((s % 3600) / 60)}M${s % 60}S`; };

// ---------------------------------------------------------------- runtime
export class LmsApi {
  readonly version: ScormVersion;
  private cmi: Cmi = {};
  private state: 'not_initialized' | 'running' | 'terminated' = 'not_initialized';
  private err = 0;
  private sessionSec: number | null = null;
  private dirty = false;
  constructor(private o: LmsOptions) {
    this.version = o.version;
    const v12 = o.version === '1.2';
    const total = Number(o.stored?.['__total_sec'] ?? 0);
    for (const [k, val] of Object.entries(o.stored ?? {})) if (!k.startsWith('__') && this.isPersistent(k)) this.cmi[k] = val;
    const ro: Cmi = v12 ? {
      'cmi.core.student_id': o.learnerId, 'cmi.core.student_name': o.learnerName, 'cmi.core.credit': o.credit === false ? 'no-credit' : 'credit',
      'cmi.core.entry': o.entry === 'resume' ? 'resume' : 'ab-initio', 'cmi.core.total_time': fmtHms(total), 'cmi.core.lesson_mode': 'normal',
      'cmi.launch_data': o.launchData ?? '', 'cmi.student_data.mastery_score': o.masteryScore != null ? String(o.masteryScore) : '',
      'cmi.student_data.max_time_allowed': '', 'cmi.student_data.time_limit_action': 'continue,no message', 'cmi.comments_from_lms': '',
    } : {
      'cmi.learner_id': o.learnerId, 'cmi.learner_name': o.learnerName, 'cmi.credit': o.credit === false ? 'no-credit' : 'credit',
      'cmi.entry': o.entry === 'resume' ? 'resume' : 'ab-initio', 'cmi.mode': 'normal', 'cmi.total_time': fmtIso(total), 'cmi.launch_data': o.launchData ?? '',
      'cmi.scaled_passing_score': o.masteryScore != null ? String(o.masteryScore / 100) : '', 'cmi.completion_threshold': '', 'cmi.max_time_allowed': '', 'cmi.time_limit_action': 'continue,no message',
    };
    Object.assign(this.cmi, ro);
    if (v12 && !this.cmi['cmi.core.lesson_status']) this.cmi['cmi.core.lesson_status'] = 'not attempted';
    if (!v12) { this.cmi['cmi.completion_status'] ??= 'unknown'; this.cmi['cmi.success_status'] ??= 'unknown'; }
    this.cmi['__total_sec'] = String(total);
  }

  // ------------- SCORM 1.2 surface
  LMSInitialize = (p: string) => this.initialize(p);
  LMSFinish = (p: string) => this.terminate(p);
  LMSGetValue = (k: string) => this.getValue(k);
  LMSSetValue = (k: string, v: string) => this.setValue(k, v);
  LMSCommit = (p: string) => this.commit(p);
  LMSGetLastError = () => String(this.err);
  LMSGetErrorString = (c: string) => this.errorString(c);
  LMSGetDiagnostic = (c: string) => this.errorString(c || String(this.err));
  // ------------- SCORM 2004 surface
  Initialize = (p: string) => this.initialize(p);
  Terminate = (p: string) => this.terminate(p);
  GetValue = (k: string) => this.getValue(k);
  SetValue = (k: string, v: string) => this.setValue(k, v);
  Commit = (p: string) => this.commit(p);
  GetLastError = () => String(this.err);
  GetErrorString = (c: string) => this.errorString(c);
  GetDiagnostic = (c: string) => this.errorString(c || String(this.err));

  get isTerminated() { return this.state === 'terminated'; }
  get isDirty() { return this.dirty; }
  snapshot(): Cmi { return { ...this.cmi }; }

  private errorString(c: string) { return (E[this.version] as Record<number, string>)[Number(c)] ?? ''; }
  private fail(code: number, ret: string = 'false') { this.err = code; return ret; }
  private ok(ret = 'true') { this.err = 0; return ret; }
  private log(m: string) { this.o.log?.(m); }

  private initialize(param: string): string {
    if (param !== '' && param != null) return this.fail(201);
    if (this.state === 'running') return this.fail(this.version === '1.2' ? 101 : 103);
    if (this.state === 'terminated') return this.fail(this.version === '1.2' ? 101 : 104);
    this.state = 'running'; this.log('Initialize');
    if (this.version === '1.2' && this.cmi['cmi.core.lesson_status'] === 'not attempted') this.cmi['cmi.core.lesson_status'] = 'incomplete';
    return this.ok();
  }

  private terminate(param: string): string {
    if (param !== '' && param != null) return this.fail(201);
    if (this.state === 'not_initialized') return this.fail(this.version === '1.2' ? 301 : 112);
    if (this.state === 'terminated') return this.fail(this.version === '1.2' ? 101 : 113);
    this.flush(true); this.state = 'terminated'; this.log('Terminate');
    const nav = this.cmi['adl.nav.request'];
    if (nav && nav !== '_none_') this.o.onNavRequest?.(nav);
    return this.ok();
  }

  private commit(param: string): string {
    if (param !== '' && param != null) return this.fail(201);
    if (this.state === 'not_initialized') return this.fail(this.version === '1.2' ? 301 : 142);
    if (this.state === 'terminated') return this.fail(this.version === '1.2' ? 101 : 143);
    this.flush(false); return this.ok();
  }

  /** Accumulates session time into total time and hands the data to the persistence callback. */
  private flush(finished: boolean) {
    const total = Number(this.cmi['__total_sec'] ?? 0) + (finished && this.sessionSec ? this.sessionSec : 0);
    if (finished) { this.cmi['__total_sec'] = String(total); this.sessionSec = null; }
    const persisted: Cmi = {}; for (const [k, v] of Object.entries(this.cmi)) if (k === '__total_sec' || this.isPersistent(k)) persisted[k] = v;
    this.dirty = false;
    void this.o.onCommit(persisted, this.rollup(), finished);
  }

  // ------------- key resolution
  private parse(k: string): { rule?: Rule; array?: string; index?: number; field?: string; kind: 'scalar' | 'array' | 'count' | 'children' | 'unknown' } {
    if (CHILDREN[k] !== undefined) return { kind: 'children' };
    const arrays = this.version === '1.2' ? R12_ARRAY : R04_ARRAY;
    for (const a of Object.keys(arrays)) {
      if (k === `${a}._count`) return { kind: 'count', array: a };
      if (k === `${a}._children`) return { kind: 'children' };
      if (k.startsWith(a + '.')) {
        const rest = k.slice(a.length + 1); const m = /^(\d+)\.(.+)$/.exec(rest);
        if (!m) return { kind: 'unknown' };
        const index = +m[1]!; const field = m[2]!;
        // interactions.n.correct_responses.m.pattern / interactions.n.objectives.m.id
        const nested = /^(correct_responses|objectives)\.(?:(_count)|(\d+)\.(\w+))$/.exec(field);
        if (a === 'cmi.interactions' && nested) {
          if (nested[2]) return { kind: 'count', array: `${a}.${index}.${nested[1]}` };
          if (nested[4] !== NESTED[nested[1] as keyof typeof NESTED]) return { kind: 'unknown' };
          return { kind: 'array', array: `${a}.${index}.${nested[1]}`, index: +nested[3]!, field: nested[4], rule: { wo: this.version === '1.2', persist: true } };
        }
        if (/^score\._children$/.test(field) || field === 'correct_responses._children' || field === 'objectives._children') return { kind: 'children' };
        const rule = arrays[a]![field]; if (!rule) return { kind: 'unknown' };
        return { kind: 'array', array: a, index, field, rule };
      }
    }
    const rule = (this.version === '1.2' ? R12 : R04)[k];
    return rule ? { kind: 'scalar', rule } : { kind: 'unknown' };
  }
  private isPersistent(k: string) { const p = this.parse(k); return !!p.rule?.persist; }
  private count(array: string) { let n = 0; while (Object.keys(this.cmi).some((k) => k.startsWith(`${array}.${n}.`))) n++; return n; }

  private getValue(k: string): string {
    const v12 = this.version === '1.2';
    if (this.state === 'not_initialized') return this.fail(v12 ? 301 : 122, '');
    if (this.state === 'terminated') return this.fail(v12 ? 101 : 123, '');
    if (!k) return this.fail(v12 ? 201 : 301, '');
    const p = this.parse(k);
    if (p.kind === 'children') return CHILDREN[k] !== undefined ? this.ok(CHILDREN[k]) : this.ok(childrenFor(k, this.version));
    if (p.kind === 'count') return this.ok(String(this.count(p.array!)));
    if (p.kind === 'unknown') {
      if (v12 && /\._(children|count)$/.test(k)) return this.fail(k.endsWith('_count') ? 203 : 202, '');
      return this.fail(v12 ? 201 : 401, '');
    }
    if (p.rule?.wo) return this.fail(v12 ? 404 : 405, '');
    const v = this.cmi[k];
    if (v === undefined) {
      if (p.kind === 'array' && p.index! >= this.count(p.array!)) return this.fail(v12 ? 201 : 301, '');
      return v12 ? this.ok('') : this.fail(403, '');
    }
    return this.ok(v);
  }

  private setValue(k: string, raw: string): string {
    const v12 = this.version === '1.2'; const v = raw == null ? '' : String(raw);
    if (this.state === 'not_initialized') return this.fail(v12 ? 301 : 132);
    if (this.state === 'terminated') return this.fail(v12 ? 101 : 133);
    if (!k) return this.fail(v12 ? 201 : 351);
    const p = this.parse(k);
    if (p.kind === 'children' || p.kind === 'count') return this.fail(v12 ? 402 : 404);
    if (p.kind === 'unknown') return this.fail(v12 ? 201 : 401);
    const r = p.rule!;
    if (r.ro) return this.fail(v12 ? 403 : 404);
    if (p.kind === 'array') {
      const n = this.count(p.array!);
      if (p.index! > n) return this.fail(v12 ? 201 : 351);   // arrays fill sequentially
      if (!v12 && p.index === n && p.field !== 'id' && (p.array === 'cmi.interactions' || p.array === 'cmi.objectives')) return this.fail(408);
    }
    if (r.vocab && !r.vocab.includes(v)) {
      if (!(v12 && k.endsWith('.result') && /^-?\d+(\.\d+)?$/.test(v))) return this.fail(v12 ? 405 : 406);
    }
    if (p.field === 'result' && !v12 && !['correct', 'incorrect', 'unanticipated', 'neutral'].includes(v) && !/^-?\d+(\.\d+)?$/.test(v)) return this.fail(406);
    if (p.field === 'result' && v12 && !V12_RESULT.includes(v) && !/^-?\d+(\.\d+)?$/.test(v)) return this.fail(405);
    if (r.num) {
      if (v === '' && v12 && k.includes('score')) { /* 1.2 allows blank scores */ }
      else { const n = Number(v); if (v.trim() === '' || !Number.isFinite(n)) return this.fail(v12 ? 405 : 406); if (n < r.num[0] || n > r.num[1]) return this.fail(v12 ? 405 : 407); }
    }
    if (r.max && v.length > r.max) { if (v12) return this.fail(405); }
    if (r.time) {
      const sec = r.time === 'hms' ? parseHms(v) : parseIso(v);
      if (sec == null) return this.fail(v12 ? 405 : 406);
      this.sessionSec = sec;
    }
    if (k === 'cmi.core.lesson_status' && v === 'not attempted') return this.fail(405);
    if (k === 'cmi.core.lesson_status' && this.o.masteryScore != null && this.o.credit !== false) { /* LMS applies mastery at rollup */ }
    this.cmi[k] = v; this.dirty = true;
    return this.ok();
  }

  /** Normalised result used for reporting, completion and certificates. */
  rollup(): Rollup {
    const c = this.cmi; const v12 = this.version === '1.2';
    const num = (k: string) => (c[k] === undefined || c[k] === '' ? null : Number(c[k]));
    let completion: Rollup['completion']; let success: Rollup['success'];
    const raw = num(v12 ? 'cmi.core.score.raw' : 'cmi.score.raw'); const max = num(v12 ? 'cmi.core.score.max' : 'cmi.score.max');
    const min = num(v12 ? 'cmi.core.score.min' : 'cmi.score.min');
    let scaled = v12 ? (raw != null ? raw / (max || 100) : null) : num('cmi.score.scaled');
    if (scaled == null && raw != null) scaled = raw / (max || 100);
    if (v12) {
      const st = c['cmi.core.lesson_status'] ?? 'not attempted';
      completion = ['completed', 'passed', 'failed'].includes(st) ? 'completed' : st === 'not attempted' ? 'unknown' : 'incomplete';
      success = st === 'passed' ? 'passed' : st === 'failed' ? 'failed' : 'unknown';
      // SCORM 1.2 RTE 3.4.4: with a mastery score and credit, the LMS decides pass/fail from the raw score.
      if (this.o.masteryScore != null && raw != null && completion === 'completed') success = raw >= this.o.masteryScore ? 'passed' : 'failed';
    } else {
      completion = (c['cmi.completion_status'] as Rollup['completion']) === 'completed' ? 'completed' : c['cmi.completion_status'] === 'incomplete' ? 'incomplete' : 'unknown';
      success = (c['cmi.success_status'] as Rollup['success']) ?? 'unknown';
      const pm = num('cmi.progress_measure');
      if (completion === 'unknown' && pm != null) completion = pm >= 1 ? 'completed' : 'incomplete';
      if (this.o.masteryScore != null && scaled != null) success = scaled >= this.o.masteryScore / 100 ? 'passed' : 'failed';
    }
    const interactions: Rollup['interactions'] = [];
    for (let i = 0; i < this.count('cmi.interactions'); i++) {
      const id = c[`cmi.interactions.${i}.id`]; if (!id) continue;
      interactions.push({ id, type: c[`cmi.interactions.${i}.type`] ?? '', response: c[`cmi.interactions.${i}.${v12 ? 'student_response' : 'learner_response'}`] ?? '',
        result: (c[`cmi.interactions.${i}.result`] ?? '').replace('wrong', 'incorrect') });
    }
    return { completion, success, score_raw: raw, score_min: min, score_max: max, score_scaled: scaled == null ? null : Math.max(-1, Math.min(1, scaled)),
      location: c[v12 ? 'cmi.core.lesson_location' : 'cmi.location'] ?? '', suspend_data: c['cmi.suspend_data'] ?? '', interactions };
  }
}

function childrenFor(k: string, v: ScormVersion): string {
  if (/interactions\.\d+\.objectives\._children$/.test(k)) return 'id';
  if (/interactions\.\d+\.correct_responses\._children$/.test(k)) return 'pattern';
  if (/objectives\.\d+\.score\._children$/.test(k)) return v === '1.2' ? 'raw,min,max' : 'scaled,raw,min,max';
  return '';
}

/** Combines several SCOs into one course result: complete when every SCO is complete. */
export function combineRollups(list: Rollup[]): Rollup {
  if (list.length === 1) return list[0]!;
  const scaled = list.map((r) => r.score_scaled).filter((x): x is number => x != null);
  return {
    completion: list.every((r) => r.completion === 'completed') ? 'completed' : list.some((r) => r.completion !== 'unknown') ? 'incomplete' : 'unknown',
    success: list.some((r) => r.success === 'failed') ? 'failed' : list.every((r) => r.success === 'passed') ? 'passed' : 'unknown',
    score_scaled: scaled.length ? scaled.reduce((a, b) => a + b, 0) / scaled.length : null,
    score_raw: scaled.length ? Math.round((scaled.reduce((a, b) => a + b, 0) / scaled.length) * 100) : null, score_min: 0, score_max: 100,
    location: list.map((r) => r.location).filter(Boolean).at(-1) ?? '', suspend_data: '', interactions: list.flatMap((r) => r.interactions),
  };
}
