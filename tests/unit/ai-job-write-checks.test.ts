import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const job = readFileSync('src/lib/ai/job.ts', 'utf8');

describe('every database write in the AI job runner has its error checked', () => {
  it('logs a failed progress update without stopping the job', () => {
    expect(job).toMatch(/const \{ error \} = await db\.from\('ai_jobs'\)\.update\(\{ status, progress, timings, \.\.\.extra \}\)/);
    expect(job).toMatch(/if \(error\) console\.error\('\[ai\] could not save job progress/);
  });
  it('fails the job with a clear message when the draft cannot be linked', () => {
    expect(job).toMatch(/const \{ error: lke \} = await db\.from\('modules'\)\.update\(\{ draft_version_id/);
    expect(job).toMatch(/if \(lke\) throw new Error\(`The course was created but its draft could not be linked/);
  });
  it('fails the job with a clear message when the catalogue cannot be updated', () => {
    expect(job).toMatch(/const \{ error: ce \} = await db\.from\('catalogue_modules'\)\.insert/);
    expect(job).toMatch(/if \(ce\) throw new Error\(`The course was saved as a draft but could not be added to the catalogue/);
  });
  it('logs when the error state itself cannot be saved, keeping the original error', () => {
    expect(job).toMatch(/const \{ error: ee \} = await db\.from\('ai_jobs'\)\.update\(\{ status: 'error'/);
    expect(job).toMatch(/if \(ee\) console\.error\('\[ai\] could not record the job error:', ee\.message, '\| original error:'/);
  });
  it('leaves no bare awaited write in the runner', () => {
    const bare = job.split('\n').filter((l) => /^\s*await db\.from\(.*\)\.(update|insert|upsert|delete)\(/.test(l));
    expect(bare).toEqual([]);
  });
});
