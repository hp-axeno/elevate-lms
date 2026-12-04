import { describe, expect, it } from 'vitest';
import { removeAll, safeListen, type ListenerHandle } from '../../src/lib/native-listen';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('safeListen', () => {
  it('stores the handle when the plugin returns a promise', async () => {
    const handles: ListenerHandle[] = []; const h = { remove: () => undefined };
    safeListen({ addListener: () => Promise.resolve(h) }, 'x', () => undefined, handles); await tick();
    expect(handles).toEqual([h]);
  });
  it('stores the handle when the plugin returns a plain object (the case that crashed the app)', async () => {
    const handles: ListenerHandle[] = []; const h = { remove: () => undefined };
    expect(() => safeListen({ addListener: () => h }, 'x', () => undefined, handles)).not.toThrow(); await tick();
    expect(handles).toEqual([h]);
  });
  it('copes with nothing returned, a rejection, a throw and a missing plugin', async () => {
    const handles: ListenerHandle[] = [];
    expect(() => safeListen({ addListener: () => undefined }, 'x', () => undefined, handles)).not.toThrow();
    expect(() => safeListen({ addListener: () => Promise.reject(new Error('no')) }, 'x', () => undefined, handles)).not.toThrow();
    expect(() => safeListen({ addListener: () => { throw new Error('boom'); } }, 'x', () => undefined, handles)).not.toThrow();
    expect(() => safeListen(undefined, 'x', () => undefined, handles)).not.toThrow();
    expect(() => safeListen({}, 'x', () => undefined, handles)).not.toThrow();
    await tick();
    expect(handles).toEqual([]);
  });
  it('passes the event name and callback to the plugin', () => {
    const seen: unknown[] = []; const cb = () => undefined;
    safeListen({ addListener: (e, c) => { seen.push(e, c); return undefined; } }, 'backButton', cb, []);
    expect(seen).toEqual(['backButton', cb]);
  });
});

describe('removeAll', () => {
  it('removes every handle, survives bad ones, and empties the list', () => {
    let removed = 0;
    const handles: ListenerHandle[] = [{ remove: () => { removed++; } }, {}, { remove: () => { throw new Error('x'); } }, { remove: () => { removed++; } }];
    expect(() => removeAll(handles)).not.toThrow();
    expect(removed).toBe(2); expect(handles).toHaveLength(0);
  });
});
