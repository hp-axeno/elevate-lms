/** The phone's text-to-speech: used only inside the Android app, never throws, and the player talks to it through the page around it. */
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RUNTIME_JS } from '@/lib/explainer/runtime';
import { buildHtml } from '@/lib/explainer/package';
import { renderDefinition } from '@/lib/explainer/visuals';
import { DPS_EXPLAINER } from '../../scripts/explainer-dps';
import { nativeSpeak, nativeStop, nativeVoiceAvailable } from '@/lib/native-speech';

/* eslint-disable @typescript-eslint/no-explicit-any */
const g = globalThis as any;
function fakeApp(tts: any, native = true) { g.window = { Capacitor: { isNativePlatform: () => native, Plugins: { TextToSpeech: tts } } }; }
beforeEach(() => { delete g.window; });
afterEach(() => { delete g.window; });

describe('native-speech', () => {
  it('is unavailable in a normal browser and when the plugin is missing', () => {
    expect(nativeVoiceAvailable()).toBe(false);                      // no window at all (server)
    g.window = {}; expect(nativeVoiceAvailable()).toBe(false);        // no Capacitor
    fakeApp(undefined); expect(nativeVoiceAvailable()).toBe(false);   // app without the plugin (an older APK)
    fakeApp({ speak: async () => undefined, stop: async () => undefined }, false); expect(nativeVoiceAvailable()).toBe(false);   // not the native app
  });
  it('is available in the app when the plugin is there', () => { fakeApp({ speak: async () => undefined, stop: async () => undefined }); expect(nativeVoiceAvailable()).toBe(true); });
  it('speaks with the rate limited to a safe range and flushes the previous line', async () => {
    const calls: any[] = []; fakeApp({ speak: async (o: any) => { calls.push(o); }, stop: async () => undefined });
    await nativeSpeak('Hello', 1.25); await nativeSpeak('Fast', 99); await nativeSpeak('Slow', 0);
    expect(calls.map((c) => [c.text, c.rate, c.queueStrategy])).toEqual([['Hello', 1.25, 0], ['Fast', 2, 0], ['Slow', 1, 0]]);
  });
  it('never throws if the engine fails, and ignores empty text', async () => {
    let n = 0; fakeApp({ speak: async () => { n++; throw new Error('no engine'); }, stop: async () => { throw new Error('x'); } });
    await expect(nativeSpeak('Hello')).resolves.toBeUndefined(); await expect(nativeStop()).resolves.toBeUndefined(); await nativeSpeak(''); expect(n).toBe(1);
  });
});

describe('player side', () => {
  const ctx: any = vm.createContext({}); vm.runInContext(RUNTIME_JS, ctx); const make = ctx.ExplainerCore.createNativeSpeaker;
  it('asks the page to speak with the current speed, and is told when speech started (once)', () => {
    const sent: any[] = []; const sp = make({ postMessage: (m: any) => sent.push(m) }, () => 1.5); let n = 0;
    sp.speak('One', () => n++); expect(sent).toEqual([{ explainer: 'speak', text: 'One', rate: 1.5 }]);
    sp.started(); sp.started(); expect(n).toBe(1);
  });
  it('stop tells the page and drops a waiting "started" callback', () => {
    const sent: any[] = []; const sp = make({ postMessage: (m: any) => sent.push(m) }, () => 1); let n = 0;
    sp.speak('One', () => n++); sp.stop(); sp.started(); expect(n).toBe(0); expect(sent[1]).toEqual({ explainer: 'speak-stop' });
  });
  it('releases the caller if the page cannot be reached', () => {
    const sp = make({ postMessage: () => { throw new Error('gone'); } }, () => 1); let n = 0; sp.speak('One', () => n++); expect(n).toBe(1);
  });
  it('the host switches it on only when asked', () => {
    const r = renderDefinition(DPS_EXPLAINER);
    expect(buildHtml(r, { standard: '2004', inline: true, nativeVoice: true })).toContain('nativeVoice:true');
    expect(buildHtml(r, { standard: '2004', inline: true })).toContain('nativeVoice:false');
  });
});
