'use client';
// Saves a file for the user. In a normal browser it downloads as before; in the Android app (which cannot save
// files the page makes up, or open new tabs) it writes the file to the phone and opens the share sheet.
import { isNative } from './native';

type Cap = { Plugins: Record<string, any> };
const cap = (): Cap | undefined => (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: Cap }).Capacitor : undefined);

export type SaveSource = { filename: string; mime: string; text: string } | { filename: string; mime: string; url: string };

/** Turns text into base64 (UTF-8 safe, so names with accents survive). */
export function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function bytesToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
/** Removes characters Android does not allow in file names. */
export function safeFilename(name: string): string { return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').trim() || 'download'; }

export function nativeSaveAvailable(): boolean {
  const p = cap()?.Plugins; return isNative() && !!p?.Filesystem?.writeFile && !!p?.Share?.share;
}

/** Saves or shares the file. Throws an Error with a plain-language message when it cannot. */
export async function saveFile(src: SaveSource): Promise<void> {
  const filename = safeFilename(src.filename);
  if (isNative()) {
    const p = cap()?.Plugins;
    if (!p?.Filesystem?.writeFile || !p?.Share?.share) throw new Error('This download needs the latest version of the app. Please update the app and try again.');
    let data: string;
    if ('text' in src) data = textToBase64(src.text);
    else {
      const res = await fetch(src.url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`The file could not be fetched (error ${res.status}).`);
      data = bytesToBase64(await res.arrayBuffer());
    }
    const written = await p.Filesystem.writeFile({ path: filename, data, directory: 'CACHE', recursive: true });
    await p.Share.share({ title: filename, dialogTitle: filename, url: written.uri });
    return;
  }
  const a = document.createElement('a');
  let objectUrl: string | null = null;
  if ('text' in src) { objectUrl = URL.createObjectURL(new Blob([src.text], { type: src.mime })); a.href = objectUrl; } else a.href = src.url;
  a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 10_000);
}
