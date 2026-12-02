import { supabaseServer } from '@/lib/supabase/server';
import { mergeBranding, type Branding } from '@/lib/branding';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc('public_branding', { p_slug: process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG ?? null });
  const b = mergeBranding(data as Partial<Branding> | null);
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-surface">
      <div className="relative hidden lg:flex flex-col justify-between p-12 bg-primary text-primary-fg overflow-hidden">
        {b.login_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.login_image_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        )}
        <div className="absolute -right-24 -bottom-24 h-96 w-96 rounded-full game-gradient opacity-40 blur-3xl" />
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.logo_dark_url || b.logo_url || '/brand/logo-white.svg'} alt={b.product_name} className="h-8" />
        </div>
        <div className="relative max-w-md">
          <p className="eyebrow !text-primary-fg/60 mb-4">{b.product_name}</p>
          <h1 className="text-5xl font-light caps leading-tight">Learn. Apply.<br />Challenge. Compete.<br />Excel.</h1>
          <p className="mt-6 text-primary-fg/70">Learning that becomes a habit, knowledge that becomes a competitive advantage.</p>
        </div>
        <p className="relative text-xs text-primary-fg/50">Powered by Elevate · Axeno</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm animate-rise">
          <div className="lg:hidden mb-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.logo_url || '/brand/logo.svg'} alt={b.product_name} className="h-8 dark:hidden" />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
