/** Voice-over start-up: the first line must be spoken at once, without a cancel() that some browsers turn into silence. */
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { RUNTIME_CSS, RUNTIME_JS } from '@/lib/explainer/runtime';
import { buildHtml } from '@/lib/explainer/package';
import { renderDefinition } from '@/lib/explainer/visuals';
import { DPS_EXPLAINER } from '../../scripts/explainer-dps';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ctx: any = vm.createContext({}); vm.runInContext(RUNTIME_JS, ctx); const make = ctx.ExplainerCore.createSpeaker;

function rig(voices: { lang: string; name: string; localService?: boolean }[] = []) {
  const log: string[] = []; let timer: (() => void) | null = null;
  const synth: any = { speaking: false, pending: false, getVoices: () => voices, listeners: {} as Record<string, () => void>,
    addEventListener(n: string, f: () => void) { this.listeners[n] = f; },
    cancel() { log.push('cancel'); this.speaking = false; },
    speak(u: any) { log.push('speak:' + u.text.trim() + (u.voice ? ':' + u.voice.name : '') + (u.volume === 0 ? ':silent' : '')); this.speaking = true; this.last = u; } };
  class Utt { volume = 1; onstart?: () => void; onerror?: () => void; text: string; rate = 1; lang = ''; voice: any; constructor(t: string) { this.text = t; } }
  const sp = make(synth, Utt, () => 1, { set: (f: () => void) => { timer = f; return 1; }, clear: () => { timer = null; } });
  return { log, synth, sp, fire: () => { const f = timer; timer = null; f?.(); } };
}

describe('voice-over speaker', () => {
  it('speaks the first line immediately with no cancel', () => {
    const r = rig(); r.sp.speak('one'); expect(r.log).toEqual(['speak:one']);
  });
  it('cancels the previous line, then speaks the next after a short wait', () => {
    const r = rig(); r.sp.speak('one'); r.sp.speak('two');
    expect(r.log).toEqual(['speak:one', 'cancel']); r.fire(); expect(r.log).toEqual(['speak:one', 'cancel', 'speak:two']);
  });
  it('only the latest line is spoken when lines change quickly', () => {
    const r = rig(); r.sp.speak('one'); r.sp.speak('two'); r.sp.speak('three'); r.fire();
    expect(r.log.filter((x) => x.startsWith('speak:'))).toEqual(['speak:one', 'speak:three']);
  });
  it('uses an English voice, including one that loads later', () => {
    const vs: { lang: string; name: string }[] = []; const r = rig(vs);
    vs.push({ lang: 'fr-FR', name: 'Fr' }, { lang: 'en-GB', name: 'Uk' }); r.synth.listeners.voiceschanged();
    r.sp.speak('hi'); expect(r.log).toEqual(['speak:hi:Uk']);
  });
  it('stop cancels and drops a waiting line', () => {
    const r = rig(); r.sp.speak('one'); r.sp.speak('two'); r.sp.stop(); r.fire(); expect(r.log.filter((x) => x.startsWith('speak:'))).toEqual(['speak:one']);
  });
  it('never throws if the speech engine fails', () => {
    const r = rig(); r.synth.speak = () => { throw new Error('boom'); }; expect(() => r.sp.speak('x')).not.toThrow();
  });
  it('prefers a built-in English voice over an online one', () => {
    const r = rig([{ lang: 'en-US', name: 'Google', localService: false }, { lang: 'en-GB', name: 'Microsoft', localService: true }]);
    r.sp.speak('hi'); expect(r.log).toEqual(['speak:hi:Microsoft']);
  });
  it('falls back to an online English voice when none is built in', () => {
    const r = rig([{ lang: 'fr-FR', name: 'Fr', localService: true }, { lang: 'en-US', name: 'Google', localService: false }]);
    r.sp.speak('hi'); expect(r.log).toEqual(['speak:hi:Google']);
  });
  it('tells the caller when speech has started, once', () => {
    const r = rig(); let n = 0; r.sp.speak('one', () => n++); r.synth.last.onstart(); r.synth.last.onstart(); expect(n).toBe(1);
  });
  it('tells the caller if speech fails, so playback never waits for ever', () => {
    const r = rig(); let n = 0; r.sp.speak('one', () => n++); r.synth.last.onerror(); expect(n).toBe(1);
    r.synth.speaking = false; r.synth.speak = () => { throw new Error('boom'); }; r.sp.speak('two', () => n++); expect(n).toBe(2);
  });
  it('warm-up speaks one silent line, once, and never over a real line', () => {
    const r = rig(); r.sp.warm(); r.synth.speaking = false; r.sp.warm(); expect(r.log).toEqual(['speak:' + ':silent']);
    const q = rig(); q.sp.speak('one'); q.sp.warm(); expect(q.log).toEqual(['speak:one']);
  });
});

describe('line gate (which line has been spoken)', () => {
  const gate = () => ctx.ExplainerCore.createLineGate();
  it('is not due before Play, even though the first caption is already on screen', () => { const g = gate(); expect(g.due(0, 0, false)).toBe(false); });
  it('is due on the first playing frame of the same line, then not repeated', () => { const g = gate(); g.due(0, 0, false); expect(g.due(0, 0, true)).toBe(true); expect(g.due(0, 0, true)).toBe(false); });
  it('is due again when the line changes, including a new scene with the same line number', () => { const g = gate(); g.due(0, 0, true); expect(g.due(0, 1, true)).toBe(true); expect(g.due(1, 1, true)).toBe(true); });
  it('is due again after a pause or restart clears it', () => { const g = gate(); g.due(2, 1, true); g.reset(); expect(g.due(2, 1, true)).toBe(true); });
});

describe('full screen option', () => {
  const rendered = renderDefinition(DPS_EXPLAINER);
  it('is switched on only when the host page asks for it', () => {
    expect(buildHtml(rendered, { standard: '2004', inline: true, fullscreen: true })).toContain('fullscreen:true');
    expect(buildHtml(rendered, { standard: '2004', inline: true })).toContain('fullscreen:false');
  });
  it('the player ships the full screen styles and phone-size Play button', () => {
    expect(RUNTIME_CSS).toContain('.ex-full'); expect(RUNTIME_CSS).toContain('@media (max-width:520px)');
  });
});

describe('captions as subtitles', () => {
  it('are drawn on the video, and are hidden from sight (not from screen readers) when off', () => {
    expect(RUNTIME_CSS).toContain('.ex-captext'); expect(RUNTIME_CSS).toContain('.ex-cap.ex-sr'); expect(RUNTIME_JS).toContain("ccOn = reduce");
  });
});
