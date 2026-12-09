/** Saving files: normal browser keeps downloading; the Android app writes the file and opens the share sheet. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nativeSaveAvailable, safeFilename, saveFile, textToBase64 } from '@/lib/save-file';

/* eslint-disable @typescript-eslint/no-explicit-any */
const g = globalThis as any;
function fakeApp(plugins: any, native = true) { g.window = { Capacitor: { isNativePlatform: () => native, Plugins: plugins } }; }
beforeEach(() => { delete g.window; });
afterEach(() => { delete g.window; });

describe('save-file', () => {
  it('encodes text as base64, keeping accents and large files intact', () => {
    expect(Buffer.from(textToBase64('héllo, ₹'), 'base64').toString('utf8')).toBe('héllo, ₹');
    const big = 'a,b\n'.repeat(200_000); expect(Buffer.from(textToBase64(big), 'base64').toString('utf8')).toBe(big);
  });
  it('cleans file names', () => { expect(safeFilename('Q1/2026: "Team"?.csv')).toBe('Q1-2026- -Team-.csv'); expect(safeFilename('  ')).toBe('download'); });
  it('is only available in the app when both plugins are there', () => {
    expect(nativeSaveAvailable()).toBe(false);
    fakeApp({ Filesystem: { writeFile: async () => ({}) } }); expect(nativeSaveAvailable()).toBe(false);   // older APK
    fakeApp({ Filesystem: { writeFile: async () => ({}) }, Share: { share: async () => ({}) } }); expect(nativeSaveAvailable()).toBe(true);
    fakeApp({ Filesystem: { writeFile: async () => ({}) }, Share: { share: async () => ({}) } }, false); expect(nativeSaveAvailable()).toBe(false);
  });
  it('writes text to the phone then opens the share sheet', async () => {
    const calls: any = {};
    fakeApp({ Filesystem: { writeFile: async (o: any) => { calls.w = o; return { uri: 'file:///cache/t.csv' }; } }, Share: { share: async (o: any) => { calls.s = o; } } });
    await saveFile({ filename: 'team.csv', mime: 'text/csv', text: 'a,b' });
    expect(calls.w).toMatchObject({ path: 'team.csv', directory: 'CACHE' }); expect(Buffer.from(calls.w.data, 'base64').toString()).toBe('a,b');
    expect(calls.s.url).toBe('file:///cache/t.csv');
  });
  it('fetches a file by address (for PDFs and the audit export) before sharing it', async () => {
    const calls: any = {}; const realFetch = g.fetch;
    g.fetch = async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer });
    fakeApp({ Filesystem: { writeFile: async (o: any) => { calls.w = o; return { uri: 'file:///x.pdf' }; } }, Share: { share: async () => undefined } });
    try { await saveFile({ filename: 'c.pdf', mime: 'application/pdf', url: '/api/x' }); } finally { g.fetch = realFetch; }
    expect(Buffer.from(calls.w.data, 'base64').toString()).toBe('%PDF');
  });
  it('explains plainly when the app is too old or the fetch fails', async () => {
    fakeApp({}); await expect(saveFile({ filename: 'a.csv', mime: 'text/csv', text: 'x' })).rejects.toThrow(/latest version of the app/);
    const realFetch = g.fetch; g.fetch = async () => ({ ok: false, status: 403 });
    fakeApp({ Filesystem: { writeFile: async () => ({ uri: 'u' }) }, Share: { share: async () => undefined } });
    try { await expect(saveFile({ filename: 'a.pdf', mime: 'application/pdf', url: '/x' })).rejects.toThrow(/error 403/); } finally { g.fetch = realFetch; }
  });
});
