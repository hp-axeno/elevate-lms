// Parses imsmanifest.xml of SCORM 1.2 and SCORM 2004 (2nd–4th edition) content packages.
import { XMLParser } from 'fast-xml-parser';

export type ScoEntry = { identifier: string; title: string; href: string; parameters?: string; mastery?: number | null };
export type ParsedManifest = { version: '1.2' | '2004'; edition: string; title: string; scos: ScoEntry[]; launch: string; mastery: number | null };

export type Node = Record<string, unknown>;
export const arr = <T,>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
/** Strip any namespace prefix: "imscp:item" → "item". */
const local = (k: string) => k.slice(k.lastIndexOf(':') + 1);
export function child(n: Node | undefined, name: string): unknown {
  if (!n) return undefined;
  for (const k of Object.keys(n)) if (local(k) === name) return n[k];
  return undefined;
}
export const text = (v: unknown): string => (v == null ? '' : typeof v === 'object' ? String((v as Node)['#text'] ?? '') : String(v)).trim();
export const attr = (n: Node | undefined, name: string): string => {
  if (!n) return '';
  for (const k of Object.keys(n)) if (k.startsWith('@_') && local(k.slice(2)).toLowerCase() === name.toLowerCase()) return String(n[k]);
  return '';
};

/** Joins xml:base segments and an href into a package-relative path, resolving "./" and "../". */
export function joinPath(...parts: string[]): string {
  const raw = parts.filter(Boolean).join('/').replace(/\\/g, '/');
  const [path, query = ''] = raw.split(/(?=[?#])/);
  const out: string[] = [];
  for (const seg of path!.split('/')) { if (!seg || seg === '.') continue; if (seg === '..') out.pop(); else out.push(seg); }
  return out.join('/') + query;
}

/** SCORM 2004 when the schema version or the namespaces say so; otherwise 1.2. */
export function detectVersion(manifest: Node, schemaversion: string): '1.2' | '2004' {
  const nsBlob = Object.entries(manifest).filter(([k]) => k.startsWith('@_')).map(([, v]) => String(v)).join(' ');
  return /2004|CAM 1\.3/i.test(schemaversion) || /adlcp_v1p3|imsss|adlseq/i.test(nsBlob) ? '2004' : '1.2';
}

export function parseManifest(xml: string): ParsedManifest {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: false, parseTagValue: false, trimValues: true });
  const doc = p.parse(xml) as Node;
  const manifest = child(doc, 'manifest') as Node | undefined;
  if (!manifest) throw new Error('imsmanifest.xml has no <manifest> element');
  const meta = child(manifest, 'metadata') as Node | undefined;
  const schemaversion = text(child(meta, 'schemaversion'));
  const version = detectVersion(manifest, schemaversion);
  const is2004 = version === '2004';

  const resourcesNode = child(manifest, 'resources') as Node | undefined;
  const baseRes = attr(resourcesNode, 'base');
  const resources = new Map<string, { href: string; scormType: string }>();
  for (const r of arr(child(resourcesNode, 'resource') as Node | Node[])) {
    const id = attr(r, 'identifier'); const href = attr(r, 'href');
    resources.set(id, { href: href ? joinPath(attr(manifest, 'base'), baseRes, attr(r, 'base'), href) : '', scormType: (attr(r, 'scormtype') || attr(r, 'scormType')).toLowerCase() });
  }

  const orgsNode = child(manifest, 'organizations') as Node | undefined;
  const orgs = arr(child(orgsNode, 'organization') as Node | Node[]);
  const defId = attr(orgsNode, 'default');
  const org = orgs.find((o) => attr(o, 'identifier') === defId) ?? orgs[0];
  const scos: ScoEntry[] = [];
  const walk = (items: Node[]) => {
    for (const it of items) {
      const ref = attr(it, 'identifierref');
      const res = ref ? resources.get(ref) : undefined;
      if (res?.href && attr(it, 'isvisible') !== 'false') {
        const masteryRaw = text(child(it, 'masteryscore'));
        const seq = child(it, 'sequencing') as Node | undefined;
        const prim = child(child(seq, 'objectives') as Node | undefined, 'primaryObjective') as Node | undefined;
        const mnm = text(child(prim, 'minNormalizedMeasure'));
        const mastery = masteryRaw ? Number(masteryRaw) : mnm && attr(prim, 'satisfiedByMeasure') === 'true' ? Math.round(Number(mnm) * 100) : null;
        scos.push({ identifier: attr(it, 'identifier'), title: text(child(it, 'title')) || res.href, href: res.href, parameters: attr(it, 'parameters') || undefined, mastery: Number.isFinite(mastery) ? mastery : null });
      }
      walk(arr(child(it, 'item') as Node | Node[]));
    }
  };
  walk(arr(child(org, 'item') as Node | Node[]));
  if (!scos.length) {
    // Some packages have resources but no organisation items: launch the first SCO / web resource.
    const first = [...resources.entries()].find(([, r]) => r.href && r.scormType === 'sco') ?? [...resources.entries()].find(([, r]) => r.href);
    if (first) scos.push({ identifier: first[0], title: first[1].href, href: first[1].href, mastery: null });
  }
  if (!scos.length) throw new Error('The package has no launchable content (no SCO with an href)');
  const mastery = scos.find((s) => s.mastery != null)?.mastery ?? null;
  return { version, edition: schemaversion || (is2004 ? '2004' : '1.2'), title: text(child(org, 'title')) || scos[0]!.title, scos, launch: scos[0]!.href, mastery };
}

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', xml: 'application/xml', xsd: 'application/xml', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
  jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'video/mp4',
  webm: 'video/webm', vtt: 'text/vtt', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject', pdf: 'application/pdf',
  swf: 'application/x-shockwave-flash', wasm: 'application/wasm',
};
export const mimeFor = (path: string) => MIME[path.split('?')[0]!.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream';
