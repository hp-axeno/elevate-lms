export type Preconnect = { href: string; crossOrigin?: 'anonymous' };

/**
 * Which sites the browser should connect to early so web fonts arrive sooner.
 * Only secure addresses are used; Google Fonts also needs its file host (fonts.gstatic.com).
 */
export function fontPreconnects(cssUrl: string | null | undefined): Preconnect[] {
  if (!cssUrl) return [];
  let u: URL;
  try { u = new URL(cssUrl); } catch { return []; }
  if (u.protocol !== 'https:') return [];
  const out: Preconnect[] = [{ href: u.origin }];
  if (u.hostname === 'fonts.googleapis.com') out.push({ href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' });
  return out;
}
