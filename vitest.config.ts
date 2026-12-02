import { defineConfig } from 'vitest/config';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const env: Record<string, string> = {};
for (const f of ['.env.test', '.env.local']) if (existsSync(f)) for (const line of readFileSync(f, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1]! in env)) env[m[1]!] = m[2]!.replace(/^"|"$/g, '');
}
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'server-only': path.resolve(__dirname, 'tests/server-only-stub.ts') } },
  test: { env, testTimeout: 30000, hookTimeout: 60000, fileParallelism: false, include: ['tests/**/*.test.ts'] },
});
