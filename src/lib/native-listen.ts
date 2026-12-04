// Safe wrapper for Capacitor plugin listeners. Inside the Android shell, `addListener` may return a promise, a plain handle, or nothing,
// and it can throw. This accepts all of those so a listener problem never crashes the page.
export type ListenerHandle = { remove?: () => unknown };
type Listenable = { addListener?: (event: string, cb: (...a: any[]) => void) => unknown } | null | undefined;

/** Registers a listener and stores its handle (when there is one) in `handles`. Never throws. */
export function safeListen(plugin: Listenable, event: string, cb: (...a: any[]) => void, handles: ListenerHandle[]): void {
  try {
    if (typeof plugin?.addListener !== 'function') return;
    Promise.resolve(plugin.addListener(event, cb))
      .then((h) => { if (h && typeof h === 'object') handles.push(h as ListenerHandle); })
      .catch(() => undefined);
  } catch { /* a missing or broken plugin must not break the page */ }
}

/** Removes every stored listener, ignoring handles that cannot be removed. */
export function removeAll(handles: ListenerHandle[]): void {
  for (const h of handles.splice(0)) { try { void Promise.resolve(h.remove?.()).catch(() => undefined); } catch { /* ignore */ } }
}
