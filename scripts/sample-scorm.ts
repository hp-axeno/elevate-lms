// Builds the sample anti-bribery SCORM 1.2 package: npm run scorm:sample [-- <output folder>]. Writes a zip; changes nothing else.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSamplePackage } from '../src/lib/scorm-sample/build';
import { ANTI_BRIBERY } from '../src/lib/scorm-sample/anti-bribery';

async function main() {
  const dir = process.argv[2] || 'out';
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'anti-bribery-sample-scorm12.zip');
  writeFileSync(file, await buildSamplePackage(ANTI_BRIBERY));
  console.log(`Wrote ${file}`);
}
main().catch((e) => { console.error('Could not build the sample package:', e instanceof Error ? e.message : e); process.exit(1); });
