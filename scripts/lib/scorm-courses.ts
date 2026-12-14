// Builds the demo SCORM 1.2 courses in /scorm-courses into zip packages. Used by scripts/build-scorm.ts and by the tests.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import { JLR_LIGHT } from '../../src/lib/branding';
import { buildManifest } from '../../src/lib/scorm-sample/build';

export const COURSES_DIR = join(__dirname, '..', '..', 'scorm-courses');
const SHARED = join(COURSES_DIR, '_shared');

const Meta = z.object({
  slug: z.string().regex(/^\d{2}-[a-z0-9-]+$/), title: z.string().min(3).max(120), language: z.string().min(2).max(10),
  passMark: z.number().int().min(0).max(100), minutes: z.number().int().min(1).max(30),
}).passthrough();
export type CourseMeta = z.infer<typeof Meta>;

/** Slugs of every course folder, in order. */
export function listCourses(): string[] {
  return readdirSync(COURSES_DIR).filter((n) => /^\d{2}-/.test(n) && statSync(join(COURSES_DIR, n)).isDirectory()).sort();
}

/** The text colour for warnings: the brand warning colour is too light for small text on white, so text uses a darker shade. */
export const WARNING_TEXT = '#7A5200';
/** Same idea for success: the brand green is 4.4:1 on the card colour, just under AA for small text, so text uses a darker green. */
export const SUCCESS_TEXT = '#1F6B43';

/** tokens.css: the app's JLR brand tokens baked in at build time (a package cannot read a tenant's live branding). */
export function tokensCss(): string {
  const c = JLR_LIGHT;
  const v = Object.entries(c).map(([k, val]) => `--c-${k}:${val};`).join('');
  return `:root{${v}--c-warning-text:${WARNING_TEXT};--c-success-text:${SUCCESS_TEXT};--radius:3px;--font-heading:'Jost',system-ui,'Segoe UI',Roboto,sans-serif;--font-body:'Hanken Grotesk',system-ui,'Segoe UI',Roboto,sans-serif}\n`;
}

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p).split(sep).join('/')]; });
}
/** A string that is safe to put inside a <script> element. */
const safeJson = (o: unknown) => JSON.stringify(o, null, 1).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export type BuiltCourse = { slug: string; meta: CourseMeta; zip: Uint8Array; files: string[] };

export async function buildCourse(slug: string): Promise<BuiltCourse> {
  const dir = join(COURSES_DIR, slug);
  if (!existsSync(join(dir, 'content.json'))) throw new Error(`${slug}: content.json is missing`);
  let content: unknown;
  try { content = JSON.parse(readFileSync(join(dir, 'content.json'), 'utf8')); } catch (e) { throw new Error(`${slug}: content.json is not valid JSON (${e instanceof Error ? e.message : e})`); }
  const meta = Meta.parse(content);
  if (meta.slug !== slug) throw new Error(`${slug}: content.json says slug "${meta.slug}"`);
  const zip = new JSZip();
  const tpl = readFileSync(join(SHARED, 'index.template.html'), 'utf8');
  // A course may ship its own scene.js (course 10 does); it loads before course.js.
  const html = tpl.replace(/\{\{title\}\}/g, escHtml(meta.title)).replace(/\{\{lang\}\}/g, escHtml(meta.language));
  zip.file('index.html', existsSync(join(dir, 'scene.js')) ? html.replace('<script src="course.js">', '<script src="scene.js"></script>\n<script src="course.js">') : html);
  zip.file('content.js', `window.CONTENT = ${safeJson(content)};\n`);
  for (const f of walk(dir)) if (f !== 'content.json') zip.file(f, readFileSync(join(dir, f)));
  for (const f of ['scorm-api.js', 'common.js', 'ui.css']) zip.file(`lib/${f}`, readFileSync(join(SHARED, f)));
  zip.file('lib/tokens.css', tokensCss());
  zip.file('README.txt', `${meta.title}\nSCORM 1.2 package, one SCO, about ${meta.minutes} minutes, pass mark ${meta.passMark}%.\nAll text is in content.js (built from content.json). Works offline; with no LMS it runs in preview mode.\n`);
  const files = Object.keys(zip.files).filter((f) => !zip.files[f]!.dir && f !== 'README.txt');
  zip.file('imsmanifest.xml', buildManifest({ id: slug, title: meta.title, passMark: meta.passMark }, ['index.html', ...files.filter((f) => f !== 'index.html')]));
  return { slug, meta, zip: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), files: ['imsmanifest.xml', ...files] };
}
const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
