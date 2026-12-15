'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { toast } from '@/components/ui';
import { buildHtml } from '@/lib/explainer/package';
import { nativeSpeak, nativeStop, nativeVoiceAvailable } from '@/lib/native-speech';
import type { RenderedDef } from '@/lib/explainer/types';
import { REWARD_BANNER_MS, XP_CHANGED_EVENT, rewardBanner, type RewardBanner } from '@/lib/explainer/reward';

/** Breathing room kept below the player so its bottom edge is not flush with the window. */
const FIT_BOTTOM_PX = 16;

type Initial = { location: string; suspend: string; status: 'completed' | 'incomplete' | 'unknown' };
/** Plays the quick overview at the top of a course page. The page acts as the learning system (LMS): it exposes the standard SCORM 2004 API object, the
 *  player inside the iframe finds it exactly as it would in any LMS, and every Commit is sent to the server, which decides progress and the reward. */
export function ExplainerHost({ moduleId, def, initial, rewardXp }: { moduleId: string; def: RenderedDef; initial: Initial; rewardXp: number }) {
  const [height, setHeight] = useState(560);
  const reduce = typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion');
  // Inside the Android app the phone's own text-to-speech speaks the captions. This is known only in the browser, so it is set after the page opens.
  const [native, setNative] = useState(false);
  useEffect(() => { setNative(nativeVoiceAvailable()); }, []);
  const srcDoc = useMemo(() => buildHtml(def, { standard: '2004', inline: true, reduceMotion: reduce, fullscreen: true, nativeVoice: native }), [def, reduce, native]);
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const refit = useRef<() => void>(() => undefined);   // asks the player to fit the window again (set once the page is ready)
  /** Full screen: the browser's own full screen where it allows it; otherwise (the Android app, some phones) the player simply covers the whole screen. */
  const setFull = useCallback((on: boolean) => {
    expandedRef.current = on; setExpanded(on);
    frame.current?.contentWindow?.postMessage({ explainer: 'fullscreen', on }, '*');
    if (!on) setTimeout(() => refit.current(), 80);   // the width limit was cleared for full screen; set it again for the page
    try {
      if (on) void wrap.current?.requestFullscreen?.().catch(() => undefined);
      else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    } catch { /* the covering view still works */ }
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    const onFs = () => { if (!document.fullscreenElement && expandedRef.current) setFull(false); };
    window.addEventListener('keydown', onKey); document.addEventListener('fullscreenchange', onFs);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs); };
  }, [expanded, setFull]);
  const [banner, setBanner] = useState<(RewardBanner & { still: boolean }) | null>(null);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), REWARD_BANNER_MS); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const cmi: Record<string, string> = { 'cmi.location': initial.location, 'cmi.suspend_data': initial.suspend, 'cmi.completion_status': initial.status };
    let inflight = false, again = false, started = Date.now(), err = '0';
    async function save(final = false) {
      if (inflight) { again = true; return; } inflight = true;
      try {
        const r = await fetch(`/api/explainer/${moduleId}/progress`, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: final,
          body: JSON.stringify({ location: cmi['cmi.location'] ?? '', suspend_data: cmi['cmi.suspend_data'] ?? '', session_sec: Math.round((Date.now() - started) / 1000) }) });
        const j = await r.json().catch(() => ({}));
        const b = r.ok ? rewardBanner(j, rewardXp) : null;
        if (b) {
          toast.success(b.toast);   // the small toast stays as a backup
          const still = document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
          setBanner({ ...b, still });
          window.dispatchEvent(new CustomEvent(XP_CHANGED_EVENT));   // the header re-reads XP and level
        }
      } catch { /* the next commit retries */ } finally { inflight = false; if (again) { again = false; void save(final); } }
    }
    const api = {
      Initialize: () => { started = Date.now(); err = '0'; return 'true'; }, GetValue: (k: string) => cmi[k] ?? '', SetValue: (k: string, v: string) => { cmi[k] = String(v); return 'true'; },
      Commit: () => { void save(); return 'true'; }, Terminate: () => { void save(true); return 'true'; },
      GetLastError: () => err, GetErrorString: () => '', GetDiagnostic: () => '',
    };
    (window as unknown as { API_1484_11?: unknown }).API_1484_11 = api;
    // Free height on screen for the player: the window height minus the space above the player on the page (measured, so browser zoom is handled).
    let lastFit = 0;
    const sendFit = () => {
      const f = frame.current;
      if (expandedRef.current || !f) return;
      const top = f.getBoundingClientRect().top + window.scrollY;
      const h = Math.max(240, Math.round(window.innerHeight - top - FIT_BOTTOM_PX));
      if (h === lastFit) return;
      lastFit = h; frame.current?.contentWindow?.postMessage({ explainer: 'fit', h }, '*');
    };
    refit.current = () => { lastFit = 0; sendFit(); };
    window.addEventListener('resize', sendFit);
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.explainer === 'height' && typeof e.data.h === 'number' && !expandedRef.current) {
        setHeight(Math.min(1400, Math.max(200, e.data.h)));
        sendFit();   // the player has loaded, so tell it how much height this screen has
      }
      if (e.data?.explainer === 'fullscreen' && e.data.toggle) setFull(!expandedRef.current);
      if (e.data?.explainer === 'speak' && typeof e.data.text === 'string') {
        void nativeSpeak(e.data.text, Number(e.data.rate) || 1);
        frame.current?.contentWindow?.postMessage({ explainer: 'speak-started' }, '*');   // the phone gives no "started" signal, so the player is told straight away
      }
      if (e.data?.explainer === 'speak-stop') void nativeStop();
    };
    window.addEventListener('message', onMsg);
    // The first touch anywhere on the page wakes the voice-over engine inside the player, so it is ready before Play is pressed.
    const warm = () => { try { frame.current?.contentWindow?.postMessage({ explainer: 'warm' }, '*'); } catch { /* the player warms up on Play instead */ } };
    const warmEvents = ['pointerdown', 'keydown', 'touchstart'] as const;
    warmEvents.forEach((n) => window.addEventListener(n, warm, { once: true, passive: true }));
    return () => { void nativeStop(); window.removeEventListener('message', onMsg); window.removeEventListener('resize', sendFit); warmEvents.forEach((n) => window.removeEventListener(n, warm)); delete (window as unknown as { API_1484_11?: unknown }).API_1484_11; };
  }, [moduleId, initial.location, initial.suspend, initial.status, rewardXp, setFull]);
  return (
    <section aria-labelledby="explainer-h" className="card overflow-hidden animate-rise">
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-line">
        <h2 id="explainer-h" className="text-base caps flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" aria-hidden />Watch first: {def.title}</h2>
        <span className="chip border border-line text-muted whitespace-nowrap">{initial.status === 'completed' ? 'Watched' : `+${rewardXp} XP`}</span>
      </div>
      <div ref={wrap} className={expanded ? 'fixed inset-0 z-[120] bg-[#0F1A22]' : 'relative'} style={expanded ? { paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' } : undefined}>
        <iframe ref={frame} title={`Quick overview: ${def.title}`} srcDoc={srcDoc} className="block w-full border-0 bg-[#0F1A22]" style={{ height: expanded ? '100%' : height }} allow="autoplay; fullscreen" allowFullScreen />
        {/* The live region is always on the page, so screen readers announce the text when it appears. */}
        <div role="status" aria-live="polite" className="absolute inset-0 flex items-center justify-center pointer-events-none p-4">
          {banner && (<>
            <div aria-hidden="true" className={`rounded-brand text-white text-center px-10 py-6 ring-2 ring-gold shadow-lift ${banner.still ? '' : 'animate-pop'}`} style={{ background: 'linear-gradient(140deg,#0F1B26,#27455C)' }}>
              <p className="text-5xl md:text-6xl font-light tabular-nums">{banner.headline}</p>
              {banner.detail && <p className="mt-2 text-sm caps flex items-center justify-center gap-2"><Sparkles className="h-4 w-4 text-gold" aria-hidden />{banner.detail}</p>}
            </div>
            <p className="sr-only">{banner.spoken}</p>
          </>)}
        </div>
      </div>
    </section>
  );
}
