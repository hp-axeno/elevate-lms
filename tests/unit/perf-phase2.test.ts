/** Phase 2 speed-ups: font pre-connect, server-side token check, timing header. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fontPreconnects } from '@/lib/font-preconnect';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

describe('fontPreconnects', () => {
  it('connects early to Google Fonts and its file host', () => {
    expect(fontPreconnects('https://fonts.googleapis.com/css2?family=Jost')).toEqual([{ href: 'https://fonts.googleapis.com' }, { href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' }]);
  });
  it('connects to any other secure font host only', () => {
    expect(fontPreconnects('https://cdn.example.com/fonts/x.css')).toEqual([{ href: 'https://cdn.example.com' }]);
  });
  it('does nothing for missing, insecure or invalid addresses', () => {
    expect(fontPreconnects(null)).toEqual([]); expect(fontPreconnects('')).toEqual([]); expect(fontPreconnects('http://fonts.googleapis.com/css')).toEqual([]); expect(fontPreconnects('not a url')).toEqual([]);
  });
});

describe('middleware token check', () => {
  const mw = read('src/lib/supabase/middleware.ts');
  it('verifies the token on the server and reports how long that took', () => {
    expect(mw).toMatch(/auth\.getClaims\(/); expect(mw).not.toMatch(/auth\.getUser\(/); expect(mw).toMatch(/Server-Timing/);
  });
  it('still blocks deactivated users, because every request checks the profile status', () => {
    expect(read('src/lib/session.ts')).toMatch(/profile\.status !== 'active'\) return null/);
  });
  it('the timing diagnostic is admin-only and returns timings only', () => {
    const r = read('src/app/api/admin/diagnostics/timing/route.ts');
    expect(r).toMatch(/assertPerm\('audit\.view'\)/); expect(r).toMatch(/median_ms/); expect(r).not.toMatch(/Response\.json\([^)]*(email|password|token)/i);
  });
});
