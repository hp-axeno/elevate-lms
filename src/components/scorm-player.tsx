'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Clock, Expand, FileArchive, ListTree, LogOut, Minimize, PlayCircle, RotateCcw, Trophy } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { LmsApi, combineRollups, type Cmi, type Rollup } from '@/lib/scorm/lms-api';
import { Confetti } from './confetti';
import { Bar, Spinner, StatusPill, toast } from './ui';
import { cn } from '@/lib/utils';

type Launch = {
  attempt_id: string; attempt_no: number; version: '1.2' | '2004'; package_id: string; launch: string; title: string;
  scos: { identifier: string; title: string; href: string; parameters?: string }[]; mastery_score: number | null; entry: 'resume' | 'ab-initio';
  cmi: { scos?: Record<string, Cmi>; current?: string }; learner_id: string; learner_name: string; passed: boolean;
};
type Mod = { id: string; title: string; description: string; duration_min: number; pass_mark: number; topic: string | null };

declare global { interface Window { API?: LmsApi; API_1484_11?: LmsApi } }

/**
 * Native SCORM 1.2 / 2004 player. Content runs in a same-origin iframe and talks to window.API / window.API_1484_11
 * on this page. Data is committed on Commit/Terminate, every 30 s while dirty, and on page close (keepalive).
 */
export function ScormPlayer({ module: m, preview, celebrations, passed: passedBefore }: { module: Mod; preview: boolean; celebrations: boolean; passed: boolean }) {
  const sb = supabaseBrowser(); const router = useRouter();
  const [launch, setLaunch] = useState<Launch | null>(null); const [busy, setBusy] = useState(false);
  const [sco, setSco] = useState(0); const [src, setSrc] = useState<string | null>(null); const [full, setFull] = useState(false); const [toc, setToc] = useState(false);
  const [status, setStatus] = useState<Rollup | null>(null); const [result, setResult] = useState<{ passed: boolean; xp: number } | null>(null); const [fire, setFire] = useState(0);
  const store = useRef<Record<string, Cmi>>({}); const rollups = useRef<Record<string, Rollup>>({});
  const api = useRef<LmsApi | null>(null); const lastCommit = useRef(Date.now()); const launchRef = useRef<Launch | null>(null); const passedRef = useRef(passedBefore);

  const payload = useCallback((finish: boolean) => {
    const l = launchRef.current!; const all = l.scos.map((s) => rollups.current[s.identifier]).filter(Boolean) as Rollup[];
    const r = all.length === l.scos.length ? combineRollups(all) : { ...combineRollups(all.length ? all : [{ completion: 'incomplete', success: 'unknown', score_raw: null, score_min: null, score_max: null, score_scaled: null, location: '', suspend_data: '', interactions: [] }]), completion: 'incomplete' as const };
    const sec = Math.round((Date.now() - lastCommit.current) / 1000); lastCommit.current = Date.now();
    return { p_attempt: l.attempt_id, p_data: { completion: r.completion, success: r.success, score_raw: r.score_raw, score_min: r.score_min, score_max: r.score_max, score_scaled: r.score_scaled,
      location: r.location, suspend_data: r.suspend_data.slice(0, 64000), interactions: r.interactions.slice(0, 500), raw: { scos: store.current, current: l.scos[sco]?.identifier } }, p_session_sec: Math.min(sec, 14400), p_finish: finish, rollup: r };
  }, [sco]);

  const persist = useCallback(async (finish: boolean) => {
    if (!launchRef.current || preview) return;
    const { rollup, ...args } = payload(finish); setStatus(rollup);
    const { data, error } = await sb.rpc('scorm_commit', args);
    if (error) { toast.error(`Progress not saved: ${error.message}`); return; }
    const d = data as { passed: boolean; xp_earned: number };
    if (d.passed && !passedRef.current) { passedRef.current = true; setResult({ passed: true, xp: d.xp_earned }); if (celebrations) setFire(Date.now()); router.refresh(); }
  }, [payload, sb, preview, celebrations, router]);

  const mount = useCallback((l: Launch, index: number) => {
    const s = l.scos[index]!; const stored = store.current[s.identifier];
    const a = new LmsApi({
      version: l.version, learnerId: l.learner_id, learnerName: l.learner_name, masteryScore: l.mastery_score,
      entry: stored && (stored['cmi.suspend_data'] || stored['cmi.core.lesson_location'] || stored['cmi.location']) ? 'resume' : 'ab-initio', stored, credit: !preview,
      onCommit: (cmi, r) => { store.current[s.identifier] = cmi; rollups.current[s.identifier] = r; void persist(false); },
      onNavRequest: (req) => { if (req === 'continue' && index < l.scos.length - 1) setTimeout(() => open(index + 1), 50); else if (req === 'previous' && index > 0) setTimeout(() => open(index - 1), 50); else if (/exit|suspend/i.test(req)) setTimeout(() => exitPlayer(), 50); },
    });
    api.current = a;
    if (l.version === '1.2') { window.API = a; delete window.API_1484_11; } else { window.API_1484_11 = a; delete window.API; }
    const href = s.href + (s.parameters ? (s.href.includes('?') ? '&' : '?') + s.parameters.replace(/^[?&]/, '') : '');
    setSrc(`/scorm/${l.package_id}/${href.split('/').map((p, i, arr) => (i === arr.length - 1 ? p : encodeURIComponent(p))).join('/')}`);
  }, [persist, preview]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(index: number) {
    const l = launchRef.current; if (!l) return;
    // a SCO that is still running gets a final commit before the next one loads
    if (api.current && !api.current.isTerminated) { try { api.current.Terminate(''); } catch { /* content may already be gone */ } }
    setSco(index); setSrc(null); setTimeout(() => mount(l, index), 30);
  }

  async function start() {
    setBusy(true);
    const { data, error } = await sb.rpc('scorm_launch', { p_module: m.id });
    setBusy(false);
    if (error) return toast.error(error.message);
    const l = data as Launch; launchRef.current = l; setLaunch(l);
    store.current = { ...(l.cmi?.scos ?? {}) };
    const startAt = Math.max(0, l.scos.findIndex((s) => s.identifier === l.cmi?.current));
    setSco(startAt); lastCommit.current = Date.now(); mount(l, startAt);
  }

  function exitPlayer() {
    if (api.current && !api.current.isTerminated) { try { api.current.Terminate(''); } catch { /* ignore */ } }
    setSrc(null); setLaunch(null); launchRef.current = null; setFull(false); delete window.API; delete window.API_1484_11; router.refresh();
  }

  // periodic save while the SCO has unsaved changes, plus a reliable save when the page closes
  useEffect(() => {
    if (!launch) return;
    const t = setInterval(() => { if (api.current?.isDirty) api.current.Commit(''); }, 30000);
    const bye = () => {
      if (!launchRef.current || preview) return;
      const a = api.current; if (a && !a.isTerminated) { const s = launchRef.current.scos[sco]!; store.current[s.identifier] = a.snapshot(); rollups.current[s.identifier] = a.rollup(); }
      const { rollup: _r, ...args } = payload(true); // eslint-disable-line @typescript-eslint/no-unused-vars
      fetch('/api/scorm/commit', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ attempt: args.p_attempt, data: args.p_data, sessionSec: args.p_session_sec, finish: true }) }).catch(() => undefined);
    };
    window.addEventListener('pagehide', bye);
    return () => { clearInterval(t); window.removeEventListener('pagehide', bye); };
  }, [launch, payload, preview, sco]);
  useEffect(() => () => { delete window.API; delete window.API_1484_11; }, []);

  const pct = status ? (status.completion === 'completed' ? 100 : 50) : 0;
  if (!launch) {
    return (
      <div className="grid lg:grid-cols-[1fr_320px] gap-6 animate-rise">
        <Confetti fire={fire} />
        <div className="card overflow-hidden">
          <div className="h-40 md:h-56 game-gradient relative"><div className="absolute inset-0 flex items-end p-6 md:p-8"><div>
            <p className="eyebrow !text-white/70">{m.topic ?? 'Course'} · SCORM</p><h1 className="text-2xl md:text-4xl text-white font-light caps mt-1">{m.title}</h1></div></div></div>
          <div className="p-6 md:p-8">
            <p className="text-muted md:text-lg">{m.description}</p>
            <div className="flex flex-wrap gap-4 mt-6 text-sm"><span className="flex items-center gap-1.5"><Clock className="h-4 w-4 text-muted" />{m.duration_min} min</span><span className="flex items-center gap-1.5"><Trophy className="h-4 w-4 text-muted" />Pass mark {m.pass_mark}%</span></div>
            {result?.passed && <p className="mt-6 chip bg-success/10 text-success h-10 px-4 w-fit"><CheckCircle2 className="h-4 w-4" />Completed{result.xp ? ` · +${result.xp} XP` : ''}</p>}
            <div className="mt-8 flex flex-wrap gap-2">
              {passedBefore || result?.passed ? <><span className="chip bg-success/10 text-success h-12 px-4"><CheckCircle2 className="h-4 w-4" />Completed</span><button className="btn-outline h-12" onClick={start} disabled={busy}>{busy ? <Spinner /> : <RotateCcw className="h-4 w-4" />}Review the course</button></>
                : <button className="btn-primary h-12 px-8" onClick={start} disabled={busy}>{busy ? <Spinner /> : <PlayCircle className="h-5 w-5" />}Launch course</button>}
            </div>
          </div>
        </div>
        <aside className="card p-5 h-fit text-sm space-y-2"><p className="eyebrow flex items-center gap-1"><FileArchive className="h-3.5 w-3.5" />SCORM course</p>
          <p className="text-muted">Opens in the built-in player. Your place is saved automatically, so you can close it and resume later on any device.</p>
          {preview && <p className="chip bg-warning/15 text-warning">Author preview: results are not recorded</p>}</aside>
      </div>
    );
  }
  return (
    <div className={cn('flex flex-col', full ? 'fixed inset-0 z-[80] bg-bg' : 'h-[calc(100vh-9rem)] min-h-[520px]')} style={full ? { paddingTop: 'env(safe-area-inset-top)' } : undefined}>
      <Confetti fire={fire} />
      <div className="flex items-center gap-2 px-3 py-2 border-b border-line bg-surface">
        <button className="btn-ghost btn-sm" onClick={exitPlayer} aria-label="Exit course"><ArrowLeft className="h-4 w-4" /></button>
        <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{m.title}{launch.scos.length > 1 ? ` · ${launch.scos[sco]?.title}` : ''}</p><Bar value={pct} className="mt-1 max-w-xs" /></div>
        {status && <StatusPill status={status.success !== 'unknown' ? status.success : status.completion === 'completed' ? 'completed' : 'in_progress'} />}
        {preview && <span className="chip bg-warning/15 text-warning hidden sm:inline-flex">Preview</span>}
        {launch.scos.length > 1 && <>
          <button className="btn-ghost btn-sm" disabled={sco === 0} onClick={() => open(sco - 1)} aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
          <button className="btn-ghost btn-sm" onClick={() => setToc((v) => !v)} aria-label="Contents"><ListTree className="h-4 w-4" /></button>
          <button className="btn-ghost btn-sm" disabled={sco >= launch.scos.length - 1} onClick={() => open(sco + 1)} aria-label="Next"><ChevronRight className="h-4 w-4" /></button></>}
        <button className="btn-ghost btn-sm" onClick={() => setFull((f) => !f)} aria-label={full ? 'Exit full screen' : 'Full screen'}>{full ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</button>
        <button className="btn-outline btn-sm" onClick={exitPlayer}><LogOut className="h-4 w-4" />Save & exit</button>
      </div>
      <div className="flex-1 flex min-h-0">
        {toc && launch.scos.length > 1 && <ol className="w-64 border-r border-line overflow-auto p-2 bg-surface">{launch.scos.map((s, i) => (
          <li key={s.identifier}><button onClick={() => open(i)} className={cn('w-full text-left px-3 py-2 rounded-brand text-sm flex gap-2', i === sco ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5')}>
            {rollups.current[s.identifier]?.completion === 'completed' ? <CheckCircle2 className="h-4 w-4 text-success shrink-0" /> : <span className="w-4 text-xs opacity-60">{i + 1}</span>}{s.title}</button></li>))}</ol>}
        {src ? <iframe key={src} src={src} title={m.title} className="flex-1 w-full h-full bg-white" allow="autoplay; fullscreen" />
          : <div className="flex-1 flex items-center justify-center"><Spinner className="h-6 w-6" /></div>}
      </div>
    </div>
  );
}
