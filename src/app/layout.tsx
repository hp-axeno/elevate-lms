import './globals.css';
import type { Metadata, Viewport } from 'next';
import { getSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { brandingCss, mergeBranding, type Branding } from '@/lib/branding';
import { ToastHost } from '@/components/ui';
import { SITE_URL } from '@/lib/urls';
import { fontPreconnects } from '@/lib/font-preconnect';

async function resolveBranding(): Promise<Branding> {
  const s = await getSession().catch(() => null);
  if (s) return s.branding;
  try {
    const supabase = await supabaseServer();
    const { data } = await supabase.rpc('public_branding', { p_slug: process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG ?? null });
    return mergeBranding(data as Partial<Branding> | null);
  } catch { return mergeBranding(null); }
}

export async function generateMetadata(): Promise<Metadata> {
  const b = await resolveBranding();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: b.product_name, template: `%s · ${b.product_name}` },
    description: 'Learn. Apply. Challenge. Compete. Excel.',
    applicationName: b.product_name,
    openGraph: { type: 'website', siteName: b.product_name, title: b.product_name, description: 'Learn. Apply. Challenge. Compete. Excel.', url: SITE_URL },
    twitter: { card: 'summary', title: b.product_name },
    manifest: '/manifest.webmanifest',
    icons: b.favicon_url ? [{ url: b.favicon_url }] : [{ url: '/brand/icon.svg' }],
  };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1E1E1E' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const b = await resolveBranding();
  const s = await getSession().catch(() => null);
  const theme = b.dark_mode !== 'user' ? b.dark_mode : s?.profile.preferences?.theme ?? 'system';
  const reduce = b.motion === 'none' || s?.profile.preferences?.reduce_motion;
  return (
    <html lang="en" className={`${theme === 'dark' ? 'dark' : ''} ${reduce ? 'reduce-motion' : ''}`} suppressHydrationWarning>
      <head>
        {fontPreconnects(b.font_css_url).map((p) => <link key={p.href} rel="preconnect" href={p.href} crossOrigin={p.crossOrigin} />)}
        {b.font_css_url && <link rel="stylesheet" href={b.font_css_url} />}
        <style id="brand-tokens" dangerouslySetInnerHTML={{ __html: brandingCss(b) }} />
        {theme === 'system' && (
          <script dangerouslySetInnerHTML={{ __html: `try{if(matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')}catch(e){}` }} />
        )}
      </head>
      <body>
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
