// "Make it SCORM": turns zipped web content, one video (MP4 or WebM) or one PDF into a SCORM 1.2 / 2004 package.
// Pure logic, no browser access: the screen unzips and reads the files, calls the builders here, and the result is checked by the same validator
// as any uploaded package before it can be imported. PDF pages are drawn to pictures in the browser (see pdf-pages.ts); this file only packs them.
import JSZip from 'jszip';
import type { ScormStandard } from './package';
import { LMS_LITE, PDF_SHELL, SHELL_CSS, VIDEO_SHELL, WEB_SHELL } from './convert-runtime';

// ------------------------------------------------------------------ limits and rules
export const VIDEO_THRESHOLD = 0.95;                 // a video is complete when 95% of it has really been played
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;    // the browser holds the file in memory while it is packed
export const MAX_PDF_PAGES = 100;
export const MAX_PAGES_MODE = 400;                   // "visited every page" is stored in the LMS's small bookmark field
export const MAX_MIN_SECONDS = 3600;

export type WebMode = 'end' | 'pages' | 'button';
export type WebRule = { mode: WebMode; minSeconds: number };
export const WEB_MODES: { key: WebMode; label: string; hint: string }[] = [
  { key: 'end', label: 'Reached the end', hint: 'Complete when the learner has scrolled to the bottom of the page. Best for a single page.' },
  { key: 'pages', label: 'Visited every page', hint: 'Complete when every page of the content has been opened. Every page in the zip counts, so remove pages learners cannot reach.' },
  { key: 'button', label: 'Mark as complete button', hint: 'The learner presses a button when finished. Use this when the content scrolls inside its own box or cannot be measured.' },
];

/** What the author chose, made safe: an unknown mode becomes "end", and the time is a whole number from 0 to an hour. */
export function cleanRule(r: Partial<WebRule> | null | undefined): WebRule {
  const mode: WebMode = r?.mode === 'pages' || r?.mode === 'button' ? r.mode : 'end';
  const n = Math.round(Number(r?.minSeconds)); const minSeconds = Number.isFinite(n) ? Math.min(Math.max(n, 0), MAX_MIN_SECONDS) : 0;
  return { mode, minSeconds };
}

/** Said on the page, in plain words, before anything is converted. */
export const CONVERT_LIMITS = [
  'Zipped web content (with an index page), one MP4 or WebM video, or one PDF can be converted.',
  'Source or project files cannot be converted (Storyline, Captivate, PowerPoint, Word, Keynote). Publish or export them as web content, video or PDF first.',
  'Flash content, audio-only files and xAPI or cmi5 packages are not supported.',
  'The result reports completion only. There is no score or pass mark.',
  'The app cannot know whether someone understood the content. Completion follows the rule you choose.',
];

// ------------------------------------------------------------------ what a chosen file is
export type SourceKind = 'zip' | 'video' | 'pdf';
export type Detected = { ok: true; kind: SourceKind } | { ok: false; reason: string };

const SOURCE_FILES: [RegExp, string][] = [
  [/\.(story|storyline)$/i, 'This is an Articulate Storyline project file. Publish it from Storyline as web content (HTML5), then upload that zip here.'],
  [/\.(cptx|cptl|cpbl|captivate)$/i, 'This is an Adobe Captivate project file. Publish it from Captivate as HTML5, then upload that zip here.'],
  [/\.(pptx?|ppsx?|key|odp)$/i, 'Slide files cannot be converted here. Export the slides as a PDF or as a video, then upload that.'],
  [/\.(docx?|odt|rtf)$/i, 'Word documents cannot be converted here. Save or export the document as a PDF, then upload that.'],
  [/\.(swf|fla|flv)$/i, 'Flash is no longer supported by browsers, so Flash content cannot be converted. Re-create it as HTML5 or video.'],
  [/\.(mov|avi|mkv|wmv|m4v|mpe?g|3gp)$/i, 'This video format is not supported. Convert it to MP4 or WebM, then upload it again.'],
  [/\.(mp3|wav|m4a|ogg|aac|flac)$/i, 'Audio-only files are not supported. Use a video (MP4 or WebM) or a PDF instead.'],
  [/\.(7z|rar|tar|gz|tgz)$/i, 'Only .zip archives are supported. Re-compress the files as a .zip.'],
];

/** Decides from the file name what can be done with a file, or says why it cannot be converted. */
export function detectSource(name: string): Detected {
  const n = name.trim();
  for (const [re, reason] of SOURCE_FILES) if (re.test(n)) return { ok: false, reason };
  if (/\.zip$/i.test(n)) return { ok: true, kind: 'zip' };
  if (/\.(mp4|webm)$/i.test(n)) return { ok: true, kind: 'video' };
  if (/\.pdf$/i.test(n)) return { ok: true, kind: 'pdf' };
  return { ok: false, reason: 'This file type cannot be converted. Choose a .zip, an MP4 or WebM video, or a PDF.' };
}

// ------------------------------------------------------------------ looking inside a zip of web content
export type ZipAnalysis =
  | { ok: true; /** folder the content sits in, with a trailing slash, or "" */ root: string; files: string[]; pages: string[]; launch: string | null; candidates: string[] }
  | { ok: false; reason: string };

const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/i;
const isPage = (p: string) => /\.(html?|xhtml)$/i.test(p);

/** Reads the list of paths in a zip that has no manifest and works out what the web content is and which page starts it. */
export function analyseWebZip(paths: string[]): ZipAnalysis {
  const all = paths.filter((p) => p && !p.endsWith('/') && !JUNK.test(p));
  if (!all.length) return { ok: false, reason: 'The zip is empty.' };
  if (all.some((p) => /(^|\/)\.\.(\/|$)/.test(p) || p.startsWith('/') || /^[a-z]:/i.test(p))) return { ok: false, reason: 'The zip has files with unsafe paths, so it cannot be converted. Re-zip it from the folder that holds the content.' };
  if (all.some((p) => /(^|\/)imsmanifest\.xml$/i.test(p))) return { ok: false, reason: 'This zip has an imsmanifest.xml, but not at the top of the zip (or one folder down), so it cannot be read as a SCORM package. Re-zip it from the folder that holds imsmanifest.xml.' };
  if (all.some((p) => /(^|\/)(tincan|cmi5)\.xml$/i.test(p))) return { ok: false, reason: 'This is an xAPI (Tin Can) or cmi5 package, not SCORM, and it cannot be converted here. Publish it as SCORM from the authoring tool.' };
  // a single folder wrapped around everything is removed, so the start page is at the top
  const firsts = new Set(all.map((p) => p.split('/')[0]!)); const wrapped = firsts.size === 1 && all.every((p) => p.includes('/'));
  const root = wrapped ? `${[...firsts][0]}/` : '';
  const files = all.map((p) => p.slice(root.length));
  const pages = files.filter(isPage);
  if (!pages.length) return { ok: false, reason: 'The zip has no web page (.html) in it. If it holds a video or a PDF, upload that file on its own instead.' };
  const top = pages.filter((p) => !p.includes('/'));
  const index = top.find((p) => /^index\.html?$/i.test(p));
  const launch = index ?? (pages.length === 1 ? pages[0]! : null);
  return { ok: true, root, files, pages, launch, candidates: (top.length ? top : pages).slice(0, 50) };
}

// ------------------------------------------------------------------ building the package
export type ConvertFile = { path: string; data: Uint8Array | string };
export type ConvertSpec =
  | { kind: 'web'; title: string; std: ScormStandard; files: ConvertFile[]; launch: string; rule: WebRule }
  | { kind: 'video'; title: string; std: ScormStandard; fileName: string; data: Uint8Array; threshold?: number }
  | { kind: 'pdf'; title: string; std: ScormStandard; /** one JPEG per page, in order */ pages: Uint8Array[] };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Config written into config.js: "<" is escaped so the file can never close a script tag. */
const js = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
export const cleanTitle = (t: string) => t.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Untitled course';

/** A short, stable identifier from the title and the file list, so converting the same files twice gives the same package id. */
function packageId(title: string, paths: string[]): string {
  let h = 2166136261; for (const ch of `${title}|${paths.join('|')}`) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; }
  return `ELVC${h.toString(16).toUpperCase().padStart(8, '0')}`;
}

/** The imsmanifest.xml for a single-SCO package that launches index.html. Completion only: no pass mark. */
export function convertManifest(a: { id: string; title: string; std: ScormStandard; files: string[] }): string {
  const res = a.files.map((f) => `      <file href="${esc(f)}"/>`).join('\n');
  if (a.std === '1.2') return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${a.id}" version="1"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="ORG_${a.id}">
    <organization identifier="ORG_${a.id}">
      <title>${esc(a.title)}</title>
      <item identifier="ITEM_${a.id}" identifierref="RES_${a.id}" isvisible="true"><title>${esc(a.title)}</title></item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${a.id}" type="webcontent" adlcp:scormtype="sco" href="index.html">
${res}
    </resource>
  </resources>
</manifest>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${a.id}" version="1"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3" xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">
  <metadata><schema>ADL SCORM</schema><schemaversion>2004 4th Edition</schemaversion></metadata>
  <organizations default="ORG_${a.id}">
    <organization identifier="ORG_${a.id}">
      <title>${esc(a.title)}</title>
      <item identifier="ITEM_${a.id}" identifierref="RES_${a.id}" isvisible="true">
        <title>${esc(a.title)}</title>
        <imsss:sequencing><imsss:deliveryControls completionSetByContent="true" objectiveSetByContent="true"/></imsss:sequencing>
      </item>
      <imsss:sequencing><imsss:controlMode choice="true" flow="true"/></imsss:sequencing>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${a.id}" type="webcontent" adlcp:scormType="sco" href="index.html">
${res}
    </resource>
  </resources>
</manifest>`;
}

const PAGE = (title: string, body: string, scripts: string[]) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="shell.css"></head>
<body>${body}${scripts.map((s) => `<script src="${s}"></script>`).join('')}</body></html>`;

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const videoExt = (name: string): 'mp4' | 'webm' => (/\.webm$/i.test(name) ? 'webm' : 'mp4');

/** The files of the package, before the manifest is added. Throws a plain-language error when the input cannot be packed. */
export function packageFiles(spec: ConvertSpec): ConvertFile[] {
  const title = cleanTitle(spec.title);
  const common: ConvertFile[] = [{ path: 'shell.css', data: SHELL_CSS }, { path: 'scorm-lite.js', data: LMS_LITE }];
  if (spec.kind === 'web') {
    const rule = cleanRule(spec.rule);
    if (!spec.files.some((f) => f.path === spec.launch)) throw new Error('The start page is not in the zip. Choose one of the pages in the list.');
    const list = spec.files.map((f) => f.path).filter(isPage);
    if (rule.mode === 'pages' && list.length > MAX_PAGES_MODE) throw new Error(`"Visited every page" works for up to ${MAX_PAGES_MODE} pages, and this content has ${list.length}. Choose another rule.`);
    const cfg = { mode: rule.mode, minSeconds: rule.minSeconds, pages: list.length, list, launch: encodePath(spec.launch) };
    return [...common,
      { path: 'config.js', data: `window.CONVERT = ${js(cfg)};` }, { path: 'shell.js', data: WEB_SHELL },
      { path: 'index.html', data: PAGE(title, `<header class="bar"><strong>${esc(title)}</strong><span id="st" role="status" aria-live="polite"></span><button id="mk" class="primary" hidden>Mark as complete</button></header><iframe id="c" title="${esc(title)}"></iframe>`, ['scorm-lite.js', 'config.js', 'shell.js']) },
      ...spec.files.map((f) => ({ path: `content/${f.path}`, data: f.data }))];
  }
  if (spec.kind === 'video') {
    if (!/\.(mp4|webm)$/i.test(spec.fileName)) throw new Error('Only MP4 and WebM videos can be converted.');
    if (spec.data.byteLength > MAX_VIDEO_BYTES) throw new Error(`This video is ${(spec.data.byteLength / 1048576).toFixed(0)} MB. Videos over ${MAX_VIDEO_BYTES / 1048576} MB are too large to convert in the browser. Compress it and try again.`);
    if (!spec.data.byteLength) throw new Error('The video file is empty.');
    const ext = videoExt(spec.fileName); const threshold = Math.min(Math.max(spec.threshold ?? VIDEO_THRESHOLD, 0.5), 1);
    return [...common,
      { path: 'config.js', data: `window.CONVERT = ${js({ threshold })};` }, { path: 'shell.js', data: VIDEO_SHELL },
      { path: `media/video.${ext}`, data: spec.data },
      { path: 'index.html', data: PAGE(title, `<header class="bar"><strong>${esc(title)}</strong><span id="st" role="status" aria-live="polite"></span></header><main class="media"><video id="v" controls preload="metadata" playsinline><source src="media/video.${ext}" type="video/${ext}">Your browser cannot play this video.</video></main>`, ['scorm-lite.js', 'config.js', 'shell.js']) }];
  }
  if (!spec.pages.length) throw new Error('The PDF has no pages.');
  if (spec.pages.length > MAX_PDF_PAGES) throw new Error(`This PDF has ${spec.pages.length} pages. The limit is ${MAX_PDF_PAGES}. Split it and convert the parts.`);
  const names = spec.pages.map((_, i) => `p${pad(i + 1, 3)}.jpg`);
  return [...common,
    { path: 'config.js', data: `window.CONVERT = ${js({ total: names.length, names })};` }, { path: 'shell.js', data: PDF_SHELL },
    ...spec.pages.map((data, i) => ({ path: `pages/${names[i]}`, data })),
    { path: 'index.html', data: PAGE(title, `<header class="bar"><strong>${esc(title)}</strong><span id="st" role="status" aria-live="polite"></span></header><main class="media"><img id="pg" alt=""></main><footer class="nav"><button id="prev" type="button">Previous</button><span id="cnt" aria-live="polite"></span><button id="next" type="button" class="primary">Next</button></footer>`, ['scorm-lite.js', 'config.js', 'shell.js']) }];
}

const STORED = /\.(mp4|webm|jpe?g|png|gif|webp|zip|woff2?|mp3|m4a|ogg)$/i;

/** Builds the finished zip: the files, the manifest, compressed. */
export async function buildConvertedPackage(spec: ConvertSpec): Promise<Uint8Array> {
  const title = cleanTitle(spec.title); const files = packageFiles(spec);
  const paths = files.map((f) => f.path);
  const zip = new JSZip();
  zip.file('imsmanifest.xml', convertManifest({ id: packageId(title, paths), title, std: spec.std, files: paths }));
  for (const f of files) zip.file(f.path, f.data, { binary: typeof f.data !== 'string', compression: STORED.test(f.path) ? 'STORE' : 'DEFLATE' });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/** A file name for the converted zip: the title, made safe, with "-scorm" so it is easy to tell apart. */
export const convertedFileName = (title: string) => `${cleanTitle(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'course'}-scorm.zip`;
