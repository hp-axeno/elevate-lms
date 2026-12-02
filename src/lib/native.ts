'use client';
// Bridges to the Capacitor Android shell. All calls are no-ops in a normal browser.
import { supabaseBrowser } from './supabase/client';

type Cap = { isNativePlatform: () => boolean; getPlatform: () => string; Plugins: Record<string, any> };
const cap = (): Cap | undefined => (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: Cap }).Capacitor : undefined);
export const isNative = () => !!cap()?.isNativePlatform?.();

export async function registerPush() {
  const c = cap();
  if (!c?.isNativePlatform()) return;
  const Push = c.Plugins.PushNotifications;
  if (!Push) return;
  await Push.createChannel?.({ id: 'learning', name: 'Learning', description: 'Reminders, challenges and results', importance: 4, vibration: true }).catch(() => undefined);
  const perm = await Push.checkPermissions();
  if (perm.receive !== 'granted' && (await Push.requestPermissions()).receive !== 'granted') return;
  await Push.removeAllListeners?.();
  Push.addListener('registration', async (t: { value: string }) => {
    const { data: { user } } = await supabaseBrowser().auth.getUser();
    if (user) await supabaseBrowser().from('push_tokens').upsert({ token: t.value, user_id: user.id, platform: 'android' });
  });
  Push.addListener('pushNotificationActionPerformed', (a: { notification: { data?: { link?: string } } }) => {
    const link = a.notification.data?.link; if (link) window.location.href = link;   // NF-32 deep link
  });
  await Push.register();
}

export async function haptic(kind: 'light' | 'success' | 'error' = 'light') {
  const c = cap();
  if (c?.isNativePlatform() && c.Plugins.Haptics) {
    if (kind === 'light') await c.Plugins.Haptics.impact({ style: 'LIGHT' });
    else await c.Plugins.Haptics.notification({ type: kind === 'success' ? 'SUCCESS' : 'ERROR' });
  } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(kind === 'error' ? [40, 40, 40] : 25);
}

/** Android back button navigates history; exits from the home screen. Connectivity changes surface as events. */
export function initNativeShell(onOffline: (offline: boolean) => void) {
  const c = cap();
  if (!c?.isNativePlatform()) return () => undefined;
  const App = c.Plugins.App; const Network = c.Plugins.Network; const handles: { remove: () => void }[] = [];
  App?.addListener('backButton', ({ canGoBack }: { canGoBack: boolean }) => {
    if (canGoBack && location.pathname !== '/home') history.back(); else App.exitApp();
  }).then((h: { remove: () => void }) => handles.push(h));
  Network?.addListener('networkStatusChange', (s: { connected: boolean }) => onOffline(!s.connected)).then((h: { remove: () => void }) => handles.push(h));
  c.Plugins.SplashScreen?.hide?.();
  return () => handles.forEach((h) => h.remove());
}
