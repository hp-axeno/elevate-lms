'use client';
// Bridges to the Capacitor Android shell. All calls are no-ops in a normal browser.
import { supabaseBrowser } from './supabase/client';
import { removeAll, safeListen, type ListenerHandle } from './native-listen';
import { pushEnabled } from './push-flag';

type Cap = { isNativePlatform: () => boolean; getPlatform: () => string; Plugins: Record<string, any> };
const cap = (): Cap | undefined => (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: Cap }).Capacitor : undefined);
export const isNative = () => !!cap()?.isNativePlatform?.();

export async function registerPush() {
  try {
    if (!pushEnabled()) return;   // off until Firebase is set up in the APK (see push-flag.ts)
    const c = cap();
    if (!c?.isNativePlatform()) return;
    const Push = c.Plugins.PushNotifications;
    if (!Push) return;
    try { await Push.createChannel?.({ id: 'learning', name: 'Learning', description: 'Reminders, challenges and results', importance: 4, vibration: true }); } catch { /* channel is optional */ }
    const perm = await Push.checkPermissions();
    if (perm.receive !== 'granted' && (await Push.requestPermissions()).receive !== 'granted') return;
    await Push.removeAllListeners?.();
    const handles: ListenerHandle[] = [];
    safeListen(Push, 'registration', async (t: { value: string }) => {
      const { data: { user } } = await supabaseBrowser().auth.getUser();
      if (user) await supabaseBrowser().from('push_tokens').upsert({ token: t.value, user_id: user.id, platform: 'android' });
    }, handles);
    safeListen(Push, 'pushNotificationActionPerformed', (a: { notification: { data?: { link?: string } } }) => {
      const link = a.notification.data?.link; if (link) window.location.href = link;   // NF-32 deep link
    }, handles);
    await Push.register();
  } catch (e) { console.error('[native] push setup failed', (e as Error).message); }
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
  const App = c.Plugins.App; const Network = c.Plugins.Network; const handles: ListenerHandle[] = [];
  safeListen(App, 'backButton', ({ canGoBack }: { canGoBack: boolean }) => {
    if (canGoBack && location.pathname !== '/home') history.back(); else App?.exitApp?.();
  }, handles);
  safeListen(Network, 'networkStatusChange', (s: { connected: boolean }) => onOffline(!s.connected), handles);
  try { c.Plugins.SplashScreen?.hide?.(); } catch { /* ignore */ }
  return () => removeAll(handles);
}
