import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const files: string[] = []; const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && files.push(p); }); walk('src'); walk('scripts');  // run: npx tsx tests/audit-embeds.ts (needs .env.local)
const re = /\.from\('([a-z_]+)'\)\.select\('([^']*\([^']*)'/g;
(async () => {
  const seen = new Set<string>(); let bad = 0;
  for (const f of files) { const s = readFileSync(f, 'utf8'); let m; while ((m = re.exec(s))) { const k = m[1] + '|' + m[2]; if (seen.has(k)) continue; seen.add(k);
    const { error } = await db.from(m[1]!).select(m[2]!).limit(1); if (error) { bad++; console.log(`${f}: ${m[1]} ${m[2].slice(0, 90)}\n   → ${error.message}`); } } }
  console.log(`checked ${seen.size} embedded selects, ${bad} broken`);
})();
