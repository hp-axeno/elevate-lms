// Builds every demo SCORM course into dist/<course-slug>.zip:  npm run scorm:build [-- <slug> ...]
// Writes only into dist/ (ignored by git).
// With --public it also unpacks each course into public/demo-courses/<slug>/ (ignored by git) so the app can show it at /scorm-demos.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import JSZip from 'jszip';
import { join } from 'node:path';
import { buildCourse, listCourses } from './lib/scorm-courses';

async function unpack(zip: Uint8Array, outDir: string) {
  rmSync(outDir, { recursive: true, force: true });
  const z = await JSZip.loadAsync(zip);
  for (const [name, entry] of Object.entries(z.files)) {
    if (entry.dir) continue;
    const target = join(outDir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, await entry.async('uint8array'));
  }
}

async function main() {
  const args = process.argv.slice(2); const toPublic = args.includes('--public'); const want = args.filter((a) => a !== '--public'); const all = listCourses();
  const slugs = want.length ? want : all;
  for (const s of slugs) if (!all.includes(s)) throw new Error(`Unknown course "${s}". Known: ${all.join(', ')}`);
  mkdirSync('dist', { recursive: true });
  for (const s of slugs) {
    const b = await buildCourse(s); const file = join('dist', `${s}.zip`);
    writeFileSync(file, b.zip); console.log(`Wrote ${file}  (${(b.zip.length / 1024).toFixed(0)} KB, ${b.files.length} files)`);
    if (toPublic) await unpack(b.zip, join('public', 'demo-courses', s));
  }
}
main().catch((e) => { console.error('Build failed:', e instanceof Error ? e.message : e); process.exit(1); });
