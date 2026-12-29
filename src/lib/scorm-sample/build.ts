import JSZip from 'jszip';
import { isHex } from '@/lib/branding';
import { css, MAIN_JS, SCORM_JS } from './runtime';
import type { Block, CourseDef, Look } from './types';

/** The Clean look (white page, thin light lines, one indigo accent). Pass a tenant's own colours through BuildOptions.look to brand a package. */
export const CLEAN_LOOK: Look = {
  primary: '#4F46E5', accent: '#4F46E5', bg: '#FAFAFA', surface: '#FFFFFF', surfaceAlt: '#F4F4F5',
  text: '#18181B', muted: '#52525B', border: '#E4E4E7', success: '#1B7F50', danger: '#C53030',
  font: "Inter, system-ui, 'Segoe UI', Roboto, Arial, sans-serif",
};

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JSON that is safe to place inside a <script> element. */
const json = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const idOf = (s: string) => 'C_' + s.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

/** A generated cover in the tenant's colours: soft shapes only, so it never carries meaning. A real picture can replace it (see README.txt). */
export function coverSvg(seed: string, look: Look): string {
  const c = (v: string, d: string) => (isHex(v) ? v : d); const a = c(look.primary, '#4F46E5'), b = c(look.accent, '#4F46E5'), bg = c(look.bg, '#FAFAFA');
  const n = hash(seed), x = 380 + (n % 180), r = 70 + (n % 60);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" preserveAspectRatio="xMidYMid slice" role="presentation"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}" stop-opacity=".75"/></linearGradient></defs>`
    + `<rect width="960" height="360" fill="${bg}"/><circle cx="${x + 300}" cy="60" r="${r + 120}" fill="url(#g)" opacity=".16"/><circle cx="${x}" cy="300" r="${r}" fill="url(#g)" opacity=".22"/>`
    + `<rect x="${x + 120}" y="70" width="230" height="150" rx="18" fill="url(#g)"/><rect x="${x + 160}" y="110" width="230" height="150" rx="18" fill="#fff" opacity=".95"/><circle cx="${x + 215}" cy="160" r="22" fill="${a}" opacity=".85"/><rect x="${x + 255}" y="148" width="100" height="10" rx="5" fill="${a}" opacity=".55"/><rect x="${x + 255}" y="168" width="70" height="10" rx="5" fill="${a}" opacity=".3"/></svg>`;
}

export type BuildOptions = { look?: Look; /** Optional pictures, keyed by the path a hero block names (for example "media/welcome.jpg"). */ media?: Record<string, Uint8Array> };

function prepared(def: CourseDef, look: Look, media: Record<string, Uint8Array>): CourseDef {
  const lessons = def.lessons.map((l) => ({ ...l, blocks: l.blocks.map((b): Block => {
    if (b.t !== 'hero') return b;
    const art = b.imageSlot && media[b.imageSlot] ? `<img src="${xml(b.imageSlot)}" alt="">` : coverSvg(b.cover.seed, look);
    return { ...b, svg: art } as Block;
  }) }));
  return { ...def, lessons };
}

export function buildManifest(def: Pick<CourseDef, 'id' | 'title' | 'passMark'>, files: string[]): string {
  const id = idOf(def.id); const list = files.map((f) => `      <file href="${xml(f)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="${id}" version="1" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">\n`
    + `  <metadata>\n    <schema>ADL SCORM</schema>\n    <schemaversion>1.2</schemaversion>\n  </metadata>\n`
    + `  <organizations default="ORG_${id}">\n    <organization identifier="ORG_${id}">\n      <title>${xml(def.title)}</title>\n      <item identifier="ITEM_${id}" identifierref="RES_${id}" isvisible="true">\n        <title>${xml(def.title)}</title>\n        <adlcp:masteryscore>${Math.round(def.passMark)}</adlcp:masteryscore>\n      </item>\n    </organization>\n  </organizations>\n`
    + `  <resources>\n    <resource identifier="RES_${id}" type="webcontent" adlcp:scormtype="sco" href="index.html">\n${list}\n    </resource>\n  </resources>\n</manifest>\n`;
}

export function buildIndexHtml(def: CourseDef): string {
  return `<!DOCTYPE html>\n<html lang="${xml(def.language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xml(def.title)}</title><link rel="stylesheet" href="lib/main.css"></head>\n`
    + `<body><div id="app"></div><noscript><p style="padding:24px">This course needs JavaScript.</p></noscript><script src="lib/scorm.js"></script><script src="lib/course.js"></script><script src="lib/main.js"></script></body></html>\n`;
}

export async function buildSamplePackage(def: CourseDef, o: BuildOptions = {}): Promise<Uint8Array> {
  const look = o.look ?? CLEAN_LOOK; const media = o.media ?? {}; const course = prepared(def, look, media); const zip = new JSZip();
  zip.file('index.html', buildIndexHtml(def)); zip.file('lib/main.css', css(look)); zip.file('lib/scorm.js', SCORM_JS); zip.file('lib/main.js', MAIN_JS);
  zip.file('lib/course.js', `window.COURSE = ${json(course)};`);
  for (const [p, bytes] of Object.entries(media)) zip.file(p, bytes);
  zip.file('README.txt', `${def.title}\nSCORM 1.2 package, one SCO, pass mark ${def.passMark}%.\n${def.note ? def.note + '\n' : ''}\nTo use your own pictures, name them as the lesson hero asks (for example media/welcome.jpg) and rebuild the package.\nUpload the zip to any SCORM 1.2 LMS.\n`);
  const files = Object.keys(zip.files).filter((f) => !zip.files[f]!.dir && f !== 'README.txt');
  zip.file('imsmanifest.xml', buildManifest(def, ['index.html', ...files.filter((f) => f !== 'index.html')]));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
