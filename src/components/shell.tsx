'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LayoutGroup, MotionConfig, motion } from 'framer-motion';
import { Home, Compass, Trophy, Calendar, User, Users, BarChart3, Layers, Sparkles, CheckSquare, Settings, Bell, Flame, LogOut, Flag, Menu, X, ChevronRight, ChevronLeft, ArrowUp } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { cn, relTime } from '@/lib/utils';
import { Avatar } from './ui';
import { GlobalSearch } from './global-search';
import { registerPush, initNativeShell } from '@/lib/native';
import { XP_CHANGED_EVENT, parseProfileStats } from '@/lib/explainer/reward';

const ICONS = { home: Home, compass: Compass, trophy: Trophy, calendar: Calendar, user: User, users: Users, chart: BarChart3, layers: Layers, sparkles: Sparkles, check: CheckSquare, settings: Settings, flag: Flag };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; group: string };
const SIDEBAR_KEY = 'elevate.dockOpen';
type Me = { id: string; name: string; avatar: string | null; xp: number; level: number; streak: number; title: string };
type Notif = { id: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string; kind: string };

export function Shell({ nav, branding, me, perms, children }: { nav: NavItem[]; branding: { product_name: string; logo_url: string | null; logo_dark_url: string | null }; me: Me; perms: string[]; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [offline, setOffline] = useState(false);
  // Desktop dock: icons only by default; the button at the bottom opens it with names. The choice is remembered on the device.
  const [wide, setWide] = useState(false);
  useEffect(() => { try { setWide(window.localStorage.getItem(SIDEBAR_KEY) === '1'); } catch { /* storage blocked: stay on icons only */ } }, []);
  const toggleWide = () => setWide((w) => { const n = !w; try { window.localStorage.setItem(SIDEBAR_KEY, n ? '1' : '0'); } catch { /* not saved, still works for this visit */ } return n; });
  // Small label next to an icon while the sidebar is icons only (fixed, so the scrolling list cannot clip it).
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  // Called as a plain function below (not mounted as a component) so a label change never rebuilds the links and swallows a click.
  const focusTip = (label: string) => (e: React.FocusEvent<HTMLElement>) => { if (e.currentTarget.matches(':focus-visible')) showTip(label)(e); };
  const showTip = (label: string) => (e: React.SyntheticEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ label, top: r.top + r.height / 2 }); };
  useEffect(() => {
    const on = () => setOffline(false); const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const stop = initNativeShell(setOffline);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); stop(); };
  }, []);
  const unread = items.filter((i) => !i.read_at).length;
  const groups = [...new Set(nav.map((n) => n.group))];
  // the most specific matching nav item wins (e.g. /studio/ai highlights "AI course builder", not "Content studio")
  const best = nav.map((n) => n.href).filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0];
  const active = (href: string) => href === best;
  // Top bar states: 'top' relaxed bar at the top of the page; 'hidden' while scrolling down (only round buttons stay); 'peek' slim 40px strip while scrolling up.
  // Small movements are ignored (4px down, 8px up) so it never flickers, and the page is never re-rendered unless the state really changes.
  const [bar, setBar] = useState<'top' | 'hidden' | 'peek'>('top');
  const [backTop, setBackTop] = useState(false);
  useEffect(() => {
    let last = window.scrollY, frame = 0;
    const run = () => {
      frame = 0; const y = window.scrollY; const d = y - last;
      setBackTop((was) => (was ? y > 500 : y > 600));
      if (y <= 8) { setBar('top'); last = y; return; }
      if (d > 4 && y > 120) { setBar('hidden'); last = y; }
      else if (d < -8) { setBar('peek'); last = y; }
      else if (Math.abs(d) > 4) { setBar((was) => (was === 'top' ? 'peek' : was)); last = y; }
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(run); };
    run(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) window.cancelAnimationFrame(frame); };
  }, []);
  const scrolled = bar !== 'top', barHidden = bar === 'hidden';
  const toTop = () => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const pageTitle = nav.find((n) => n.href === best)?.label ?? '';
  const aiHref = nav.find((n) => n.icon === 'sparkles')?.href;

  useEffect(() => {
    const sb = supabaseBrowser();
    const load = () => sb.from('notifications').select('id,title,body,link,read_at,created_at,kind').order('created_at', { ascending: false }).limit(30).then(({ data }) => setItems((data as Notif[]) ?? []));
    load();
    const ch = sb.channel('notif-' + me.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me.id}` }, load).subscribe();
    registerPush().catch(() => undefined);
    return () => { sb.removeChannel(ch); };
  }, [me.id]);
  useEffect(() => { setDrawer(false); setOpen(false); }, [path]);
  // The notifications panel: Esc closes it, and on a phone (where it is full screen) the page behind it does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const phone = window.matchMedia('(max-width: 767px)').matches; const prev = document.body.style.overflow;
    if (phone) document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);
  // The XP / level pill follows the server: it is refreshed with the page, and at once when something on the page (the quick overview reward) says XP changed.
  const [stats, setStats] = useState({ xp: me.xp, level: me.level });
  useEffect(() => { setStats({ xp: me.xp, level: me.level }); }, [me.xp, me.level]);
  useEffect(() => {
    const onXp = async () => {
      try { const { data } = await supabaseBrowser().from('profiles').select('xp,level').eq('id', me.id).maybeSingle(); const s = parseProfileStats(data); if (s) setStats(s); }
      catch { /* offline or a failed request: keep the numbers already shown; the next page load refreshes them */ }
    };
    window.addEventListener(XP_CHANGED_EVENT, onXp); return () => window.removeEventListener(XP_CHANGED_EVENT, onXp);
  }, [me.id]);

  async function markAll() {
    const sb = supabaseBrowser();
    await sb.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    setItems((x) => x.map((i) => ({ ...i, read_at: i.read_at ?? new Date().toISOString() })));
  }
  async function signOut() { await supabaseBrowser().auth.signOut(); router.push('/login'); router.refresh(); }

  const Logo = () => (
    <Link href="/home" className="flex items-center gap-2 shrink-0" aria-label={branding.product_name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {branding.logo_url ? <><img src={branding.logo_url} alt={branding.product_name} className="h-7 w-auto max-w-none shrink-0 dark:hidden" /><img src={branding.logo_dark_url || branding.logo_url} alt="" className="h-7 w-auto max-w-none shrink-0 hidden dark:block" /></>
        : <span className="font-heading caps text-lg">{branding.product_name}</span>}
    </Link>
  );

  /** `rail`: the desktop sidebar. `narrow` = icons only (names show in a small label on hover or focus); otherwise icons with names. */
  const sideNav = ({ rail = false, narrow = false }: { rail?: boolean; narrow?: boolean } = {}) => (
    <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden', rail ? 'px-2 py-2 space-y-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'px-3 py-4 space-y-6')} aria-label="Main">
      {groups.map((g, gi) => (
        <div key={g}>
          {narrow ? (gi > 0 && <div aria-hidden className="mx-2 mb-2 border-t border-line" />) : <p className="eyebrow px-3 mb-2">{g}</p>}
          {nav.filter((n) => n.group === g).map((n) => {
            const I = ICONS[n.icon];
            return (
              <Link key={n.href} href={n.href} aria-current={active(n.href) ? 'page' : undefined} aria-label={narrow ? n.label : undefined}
                onMouseEnter={narrow ? showTip(n.label) : undefined} onFocus={narrow ? focusTip(n.label) : undefined} onMouseLeave={narrow ? () => setTip(null) : undefined} onBlur={narrow ? () => setTip(null) : undefined}
                className={cn('relative flex items-center gap-3 rounded-brand transition', rail ? 'h-10 px-[11px] mb-1 text-[13px] hover:scale-[1.04] motion-reduce:hover:scale-100' : 'px-3 py-2 text-sm', active(n.href) ? (rail ? 'text-white font-medium' : 'bg-ink/[.07] text-ink font-medium') : 'text-ink/70 hover:bg-ink/5 hover:text-ink')}>
                {rail && active(n.href) && <motion.span layoutId="dock-active" aria-hidden className="absolute inset-0 rounded-brand bg-accent shadow-[0_6px_14px_-4px_rgb(var(--c-accent)/.5)]" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}
                <I className={cn('relative shrink-0', rail ? 'h-[18px] w-[18px]' : 'h-4 w-4')} />
                {!narrow && <span className="relative truncate">{n.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen">
      {/* Desktop dock: a floating rounded rail, icons only by default; the button at the bottom opens it with names and moves the page over. */}
      <aside className={cn('hidden lg:flex fixed z-40 left-3.5 top-3.5 bottom-3.5 flex-col overflow-hidden rounded-[18px] border border-line bg-card shadow-[0_10px_30px_-12px_rgb(0_0_0/.18)] transition-[width] duration-200 motion-reduce:transition-none', wide ? 'w-56' : 'w-[58px]')}>
        <div className={cn('h-14 flex items-center shrink-0', wide ? 'px-4' : 'justify-center')}>
          {wide ? <Logo /> : <Link href="/home" aria-label={branding.product_name} className="grid h-9 w-9 place-items-center rounded-[11px] bg-accent text-accent-fg font-heading text-lg">{branding.product_name.slice(0, 1).toUpperCase()}</Link>}
        </div>
        {sideNav({ rail: true, narrow: !wide })}
        {wide && aiHref && (
          <Link href={aiHref} className="mx-2 mb-2 block rounded-card border border-line bg-card p-3 hover:border-ink/30 transition">
            <span className="flex items-center gap-1.5 text-[13px] font-medium"><Sparkles className="h-4 w-4 text-accent" />Get AI help</span>
            <span className="mt-1 block text-xs text-muted">Draft a course from your documents.</span>
          </Link>
        )}
        <div className="p-2 border-t border-line space-y-0.5 shrink-0">
          <button onClick={signOut} aria-label={wide ? undefined : 'Sign out'} onMouseEnter={wide ? undefined : showTip('Sign out')} onFocus={wide ? undefined : focusTip('Sign out')} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}
            className="flex h-9 w-full items-center gap-3 rounded-brand px-3 text-[13px] text-muted hover:bg-ink/5 transition"><LogOut className="h-[18px] w-[18px] shrink-0" />{wide && 'Sign out'}</button>
          <button onClick={toggleWide} aria-expanded={wide} aria-label={wide ? 'Collapse sidebar' : 'Expand sidebar'} onMouseEnter={wide ? undefined : showTip('Expand sidebar')} onMouseLeave={() => setTip(null)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted hover:bg-ink/5 hover:text-ink transition">{wide ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button>
        </div>
      </aside>
      {tip && !wide && <span role="presentation" className="hidden lg:block fixed z-[60] left-[60px] -translate-y-1/2 rounded-brand bg-ink text-bg px-2.5 py-1 text-[11.5px] whitespace-nowrap shadow-lift pointer-events-none" style={{ top: tip.top }}>{tip.label}</span>}

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-card flex flex-col animate-rise" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <div className="h-16 flex items-center justify-between px-5 border-b border-line"><Logo /><button className="btn-ghost btn-sm" onClick={() => setDrawer(false)} aria-label="Close menu"><X className="h-4 w-4" /></button></div>
            {sideNav()}
            <div className="p-3 border-t border-line"><button onClick={signOut} className="btn-ghost w-full justify-start"><LogOut className="h-4 w-4" />Sign out</button></div>
          </aside>
        </div>
      )}

      <div className={cn('min-w-0 flex flex-col min-h-screen transition-[padding] duration-200 motion-reduce:transition-none', wide ? 'lg:pl-[240px]' : 'lg:pl-[78px]')}>
        {/* The wrapper keeps a fixed height so the page never jumps when the bar shrinks; only the bar inside changes size. */}
        <div className="sticky top-0 z-30 h-[calc(3.5rem+env(safe-area-inset-top))] pointer-events-none">
        <header className={cn('absolute inset-x-0 top-0 flex items-center px-4 md:px-8 border-b transition-[height,background-color,border-color] duration-150 motion-reduce:transition-none', barHidden ? 'pointer-events-none justify-end gap-2 h-[calc(3.5rem+env(safe-area-inset-top))] bg-transparent border-transparent' : cn('pointer-events-auto justify-between', bar === 'peek' ? 'h-[calc(2.5rem+env(safe-area-inset-top))] bg-card border-line' : 'h-[calc(3.5rem+env(safe-area-inset-top))] bg-transparent border-transparent'))} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className={cn('flex items-center gap-3', barHidden && 'pointer-events-auto gap-2 [&_button]:h-10 [&_button]:w-10 [&_button]:justify-center [&_button]:rounded-full [&_button]:border [&_button]:border-line [&_button]:bg-card [&_button]:p-0 [&_button]:shadow-lift')}>
            <button className="btn-ghost btn-sm lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <div className={cn('lg:hidden', barHidden && 'hidden')}><Logo /></div>
            {bar === 'peek' && pageTitle && <h2 className="hidden lg:block text-sm font-semibold normal-case tracking-normal pr-1">{pageTitle}</h2>}
            <GlobalSearch perms={perms} compact={scrolled} />
          </div>
          <div className={cn('flex items-center gap-2 md:gap-4', barHidden && 'pointer-events-auto gap-2')}>
            <Link href="/me" className={cn('hidden items-center gap-3 text-xs', !barHidden && 'sm:flex')}>
              <span className="chip bg-warning/15 text-warning" title="Daily streak"><Flame className="h-3.5 w-3.5" />{me.streak}</span>
              <span className="chip bg-accent/10 text-accent" title="Level and XP">L{stats.level} · {stats.xp.toLocaleString()} XP</span>
            </Link>
            <div className="md:relative">
              <button className={cn('btn-ghost btn-sm relative', barHidden && 'h-10 w-10 rounded-full border border-line bg-card p-0 shadow-lift')} onClick={() => setOpen((o) => !o)} aria-label={`Notifications, ${unread} unread`}>
                <Bell className="h-5 w-5" />
                {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-danger text-white text-[10px] flex items-center justify-center px-1 animate-pop">{unread > 9 ? '9+' : unread}</span>}
              </button>
            </div>
            <Link href="/me" className={cn('flex items-center gap-2', barHidden && 'rounded-full shadow-lift')} aria-label="My profile">
              <Avatar name={me.name} url={me.avatar} size={34} />
              <span className={cn('hidden text-sm leading-tight', !barHidden && 'md:block')}><span className="block font-medium">{me.name}</span><span className="block text-[11px] text-muted max-w-[180px] truncate">{me.title}</span></span>
            </Link>
          </div>
        </header>
        </div>
        {backTop && <button type="button" onClick={toTop} className="fixed bottom-20 right-4 lg:bottom-6 lg:right-8 z-40 flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-bg shadow-lift animate-rise motion-reduce:animate-none"><ArrowUp className="h-4 w-4" />Back to top</button>}
        {open && (<>
          {/* Outside the header on purpose: the header blurs what is behind it, which would trap a full-screen child inside it. */}
          <div className="fixed inset-0 z-[90] bg-black/30 md:z-40 md:bg-transparent" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Notifications"
            className="fixed inset-0 z-[91] flex flex-col bg-card animate-rise md:inset-auto md:right-8 md:top-[3.25rem] md:w-[380px] md:max-h-[70vh] md:card md:shadow-lift"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line shrink-0">
              <p className="font-medium text-sm">Notifications</p>
              <div className="flex items-center gap-1">
                {unread > 0 && <button className="text-xs text-accent px-2 py-1" onClick={markAll}>Mark all read</button>}
                <button className="btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Close notifications"><X className="h-4 w-4" /></button>
              </div>
            </div>
            <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-line">
              {items.length === 0 && <li className="p-6 text-sm text-muted text-center">You are all caught up.</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <Link href={n.link || '#'} onClick={() => { setOpen(false); if (!n.read_at) supabaseBrowser().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id).then(() => undefined); }}
                    className={cn('block px-4 py-3 hover:bg-ink/5', !n.read_at && 'bg-accent/5')}>
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.body && <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.body}</p>}
                    <p className="text-[11px] text-muted mt-1">{relTime(n.created_at)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>)}
        {offline && <div role="status" className="bg-warning text-white text-sm text-center py-1.5">You are offline. Your progress is saved; quiz answers are sent when you reconnect.</div>}
        <main className="flex-1 px-4 md:px-8 py-6 pb-28 lg:pb-10 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-line grid grid-cols-5 safe-bottom" aria-label="Quick">
        {nav.filter((n) => n.group === 'Learn').slice(0, 5).map((n) => {
          const I = ICONS[n.icon];
          return (
            <Link key={n.href} href={n.href} className={cn('flex flex-col items-center gap-0.5 py-2 text-[11px]', active(n.href) ? 'text-ink' : 'text-muted')}>
              <I className={cn('h-5 w-5', active(n.href) && 'animate-pop')} />{n.label.split(' ')[0]}
            </Link>
          );
        })}
      </nav>
    </div>
    </MotionConfig>
  );
}
