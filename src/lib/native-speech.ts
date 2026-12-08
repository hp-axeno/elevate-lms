'use client';
// The phone's own text-to-speech, used by the Quick overview voice-over inside the Android app (whose built-in browser has no speech engine).
// Everything here is a no-op anywhere the Capacitor text-to-speech plugin is missing: a normal browser, or an app built before the plugin was added.
type Tts = { speak: (o: { text: string; lang?: string; rate?: number; pitch?: number; volume?: number; queueStrategy?: number }) => Promise<void>; stop: () => Promise<void> };
type Cap = { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> };
const plugin = (): Tts | undefined => {
  if (typeof window === 'undefined') return undefined;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  if (!c?.isNativePlatform?.()) return undefined;
  const t = c.Plugins?.TextToSpeech as Tts | undefined;
  return t && typeof t.speak === 'function' ? t : undefined;
};

export const nativeVoiceAvailable = () => !!plugin();

/** Speaks one caption, replacing whatever is being spoken. Never throws: a failure just means no sound. */
export async function nativeSpeak(text: string, rate = 1): Promise<void> {
  const t = plugin(); if (!t || !text) return;
  try { await t.speak({ text: text.slice(0, 600), lang: 'en-US', rate: Math.min(2, Math.max(0.5, rate || 1)), pitch: 1, volume: 1, queueStrategy: 0 }); }
  catch { /* no speech engine, or it was stopped: stay silent */ }
}

export async function nativeStop(): Promise<void> {
  const t = plugin(); if (!t) return;
  try { await t.stop(); } catch { /* nothing was speaking */ }
}
