// Builds every demo SCORM course into dist/<course-slug>.zip:  npm run scorm:build [-- <slug> ...]
// Writes only into dist/ (ignored by git).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCourse, listCourses } from './lib/scorm-courses';

async function main() {
  const want = process.argv.slice(2); const all = listCourses();
  const slugs = want.length ? want : all;
  for (const s of slugs) if (!all.includes(s)) throw new Error(`Unknown course "${s}". Known: ${all.join(', ')}`);
  mkdirSync('dist', { recursive: true });
  for (const s of slugs) {
    const b = await buildCourse(s); const file = join('dist', `${s}.zip`);
    writeFileSync(file, b.zip); console.log(`Wrote ${file}  (${(b.zip.length / 1024).toFixed(0)} KB, ${b.files.length} files)`);
  }
}
main().catch((e) => { console.error('Build failed:', e instanceof Error ? e.message : e); process.exit(1); });
