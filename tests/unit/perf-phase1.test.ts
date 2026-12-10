/** Guards for the speed-ups: these are source checks, so a later change cannot quietly undo them. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DESIGN, DEFAULT_FIELDS, MERGE_FIELDS } from '@/lib/certificates/design';
import * as render from '@/lib/certificates/render';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

describe('browser bundle', () => {
  it('certificate design defaults live in a file without the PDF library', () => {
    expect(read('src/lib/certificates/design.ts')).not.toMatch(/from 'pdf-lib'/);
    expect(DEFAULT_DESIGN.heading).toBeTruthy(); expect(DEFAULT_FIELDS.length).toBeGreaterThan(0); expect(MERGE_FIELDS.length).toBeGreaterThan(0);
  });
  it('server code can still import the same names from render.ts', () => {
    expect(render.DEFAULT_DESIGN).toBe(DEFAULT_DESIGN); expect(render.DEFAULT_FIELDS).toBe(DEFAULT_FIELDS); expect(typeof render.renderCertificate).toBe('function');
  });
  it('browser pages import design.ts, never render.ts', () => {
    for (const f of ['src/app/(app)/admin/certificates/[id]/designer.tsx', 'src/app/(app)/admin/certificates/certificates-admin.tsx'])
      expect(read(f)).not.toMatch(/certificates\/render'/);
  });
  it('the insights page loads the charts lazily', () => {
    expect(read('src/app/(app)/insights/page.tsx')).toMatch(/charts-lazy/);
    expect(read('src/app/(app)/insights/page.tsx')).not.toMatch(/from '\.\/charts'/);
    expect(read('src/app/(app)/insights/charts-lazy.tsx')).toMatch(/ssr: false/);
  });
});

describe('server wait', () => {
  const session = read('src/lib/session.ts');
  it('never asks Supabase Auth over the network on a normal page request (tokens are verified on the server)', () => {
    expect(session).not.toMatch(/auth\.getUser\(/); expect(session).toMatch(/auth\.getClaims\(/);
    expect(read('src/lib/supabase/middleware.ts')).toMatch(/auth\.getClaims\(/);   // verified locally; deactivation is enforced by the profile status check
  });
  it('branding is cached for a short time, falls back to a normal query, and saving clears the cache', () => {
    expect(session).toMatch(/getCachedBrandingRow/); expect(session).toMatch(/\.catch\(/);
    const cache = read('src/lib/branding-cache.ts'); expect(cache).toMatch(/revalidate: BRANDING_SECONDS/); expect(cache).toMatch(/BRANDING_SECONDS = 60/);
    expect(cache).toMatch(/if \(error\) throw/);   // an error must not be cached as "no branding"
    expect(read('src/app/(app)/admin/branding/branding-studio.tsx')).toMatch(/api\/admin\/branding\/refresh/);
    expect(read('src/app/api/admin/branding/refresh/route.ts')).toMatch(/assertPerm\('branding\.manage'\)/);
  });
});
