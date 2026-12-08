// Builds the SCORM content object for a quick overview: imsmanifest.xml (SCORM 1.2 or 2004 4th ed.), overview.html, overview.js, captions.vtt.
// The same HTML is used inline inside the app (an iframe that finds the app's SCORM API like any LMS would).
import JSZip from 'jszip';
import { RUNTIME_CSS, RUNTIME_JS } from './runtime';
import { lineDuration, type ExplainerDef, type RenderedDef } from './types';
import { renderDefinition } from './visuals';

export type Std = '1.2' | '2004';
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');   // safe inside <script>

export function buildHtml(def: ExplainerDef | RenderedDef, o: { standard: Std | 'auto'; inline?: boolean; reduceMotion?: boolean; fullscreen?: boolean; nativeVoice?: boolean }): string {
  const rendered: RenderedDef = 'svg' in def.scenes[0]! ? (def as RenderedDef) : renderDefinition(def as ExplainerDef);
  const boot = `(function(){var d=JSON.parse(document.getElementById('ex-def').textContent);window.__ex=ExplainerPlayer.mount(document.getElementById('app'),d,{standard:${json(o.standard)},reduceMotion:${o.reduceMotion ? 'true' : 'false'},fullscreen:${o.fullscreen ? 'true' : 'false'},nativeVoice:${o.nativeVoice ? 'true' : 'false'}});})();`;
  return `<!DOCTYPE html>\n<html lang="${rendered.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xml(rendered.title)}</title>`
    + `<style>html,body{margin:0;background:#0F1A22}${RUNTIME_CSS}</style></head><body><div id="app"></div>`
    + `<script type="application/json" id="ex-def">${json(rendered)}</script>`
    + (o.inline ? `<script>${RUNTIME_JS}</script>` : `<script src="overview.js"></script>`) + `<script>${boot}</script></body></html>`;
}

const ts = (s: number) => { const ms = Math.round(s * 1000); const p = (n: number, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
/** WebVTT captions: one cue per caption line, timed exactly like the player's timeline. */
export function buildVtt(def: Pick<ExplainerDef, 'scenes'>): string {
  let t = 0, n = 1; const out = ['WEBVTT', ''];
  for (const s of def.scenes) { let local = 0; for (const c of s.captions) { const d = lineDuration(c); out.push(String(n++), `${ts(t + local)} --> ${ts(t + local + d)}`, c, ''); local += d; } t += local + 1; }
  return out.join('\n');
}

export function buildManifest(def: Pick<ExplainerDef, 'title'>, std: Std, id = 'elevate-overview'): string {
  const ident = `OVERVIEW-${id.replace(/[^A-Za-z0-9_-]/g, '')}`; const title = xml(def.title);
  const files = ['overview.html', 'overview.js', 'captions.vtt'].map((f) => `      <file href="${f}"/>`).join('\n');
  const body = (st: string) => `  <organizations default="ORG-1">\n    <organization identifier="ORG-1">\n      <title>${title}</title>\n      <item identifier="ITEM-1" identifierref="RES-1" isvisible="true">\n        <title>${title}</title>\n      </item>\n    </organization>\n  </organizations>\n  <resources>\n    <resource identifier="RES-1" type="webcontent" adlcp:${st}="sco" href="overview.html">\n${files}\n    </resource>\n  </resources>\n</manifest>\n`;
  if (std === '1.2') return `<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="${ident}" version="1" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">\n  <metadata>\n    <schema>ADL SCORM</schema>\n    <schemaversion>1.2</schemaversion>\n  </metadata>\n${body('scormtype')}`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="${ident}" version="1" xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3" xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3" xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3" xmlns:imsss="http://www.imsglobal.org/xsd/imsss" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">\n  <metadata>\n    <schema>ADL SCORM</schema>\n    <schemaversion>2004 4th Edition</schemaversion>\n  </metadata>\n${body('scormType')}`;
}

export async function buildExplainerPackage(def: ExplainerDef, std: Std, id?: string): Promise<Uint8Array> {
  const rendered = renderDefinition(def); const zip = new JSZip();
  zip.file('imsmanifest.xml', buildManifest(def, std, id)); zip.file('overview.html', buildHtml(rendered, { standard: std })); zip.file('overview.js', RUNTIME_JS); zip.file('captions.vtt', buildVtt(def));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
