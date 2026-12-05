/** Voice-over start-up: the first line must be spoken at once, without a cancel() that some browsers turn into silence. */
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { RUNTIME_JS } from '@/lib/explainer/runtime';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ctx: any = vm.createContext({}); vm.runInContext(RUNTIME_JS, ctx); const make = ctx.ExplainerCore.createSpeaker;

function rig(voices: { lang: string; name: string }[] = []) {
  const log: string[] = []; let timer: (() => void) | null = null;
  const synth: any = { speaking: false, pending: false, getVoices: () => voices, listeners: {} as Record<string, () => void>,
    addEventListener(n: string, f: () => void) { this.listeners[n] = f; },
    cancel() { log.push('cancel'); this.speaking = false; },
    speak(u: any) { log.push('speak:' + u.text + (u.voice ? ':' + u.voice.name : '')); this.speaking = true; } };
  class Utt { text: string; rate = 1; lang = ''; voice: any; constructor(t: string) { this.text = t; } }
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
});
