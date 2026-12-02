import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { SITE_URL } from '@/lib/urls';

export const revalidate = 3600;
/** Public pages plus the readable addresses of published learning content (pages themselves require sign-in). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/login`, changeFrequency: 'monthly', priority: 1 },
    { url: `${SITE_URL}/learn`, changeFrequency: 'daily', priority: 0.8 },
  ];
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY; if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return base;
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false } });
    const slug = process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG; const org = slug ? (await db.from('organizations').select('id').eq('slug', slug).maybeSingle()).data?.id : null;
    const list = (table: string) => { const q = db.from(table).select('slug,updated_at').eq('status', 'published'); return org ? q.eq('org_id', org) : q; };
    const [m, c, p] = await Promise.all([list('modules'), list('catalogues'), list('learning_paths')]);
    const entries = (rows: { slug: string; updated_at: string }[] | null, prefix: string, priority: number) =>
      (rows ?? []).filter((r) => r.slug).map((r) => ({ url: `${SITE_URL}${prefix}${r.slug}`, lastModified: r.updated_at, changeFrequency: 'weekly' as const, priority }));
    return [...base, ...entries(p.data, '/learn/paths/', 0.7), ...entries(c.data, '/learn/catalogues/', 0.6), ...entries(m.data, '/learn/courses/', 0.5)];
  } catch { return base; }
}
