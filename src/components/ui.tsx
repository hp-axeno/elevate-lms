'use client';
import { useEffect, useId, useLayoutEffect, useMemo, useState, useCallback, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle2, AlertTriangle, Info, Loader2, ChevronDown, Check, Search, MoreHorizontal } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { flattenOptions, splitDashes, type SelItem } from '@/lib/select-options';

export { flattenOptions, splitDashes };

// ---------------------------------------------------------------- toasts
type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string };
let push: ((t: Omit<Toast, 'id'>) => void) | null = null;
export const toast = {
  success: (text: string) => push?.({ kind: 'success', text }),
  error: (text: string) => push?.({ kind: 'error', text }),
  info: (text: string) => push?.({ kind: 'info', text }),
};
export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x.slice(-3), { ...t, id }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), t.kind === 'error' ? 6000 : 3500);
    };
    return () => { push = null; };
  }, []);
  return (
    <div aria-live="polite" className="fixed z-[1200] bottom-20 md:bottom-6 right-4 left-4 md:left-auto flex flex-col gap-2 items-end pointer-events-none">
      {items.map((t) => (
        <div key={t.id} role="status" className={cn('pointer-events-auto card px-4 py-3 flex items-start gap-3 max-w-sm w-full animate-rise',
          t.kind === 'error' && 'border-danger/40', t.kind === 'success' && 'border-success/40')}>
          {t.kind === 'success' ? <CheckCircle2 className="h-5 w-5 text-success shrink-0" /> : t.kind === 'error' ? <AlertTriangle className="h-5 w-5 text-danger shrink-0" /> : <Info className="h-5 w-5 text-accent shrink-0" />}
          <p className="text-sm">{t.text}</p>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- modal
// Rendered through a portal on <body> so no ancestor transform / filter / overflow / z-index can trap it,
// with an opaque panel, focus trap, focus restore, Esc / backdrop close and body-scroll lock.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const modalStack: symbol[] = [];
export function Modal({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Runs only when the dialog opens — never on re-render — so typing is never interrupted.
  useEffect(() => {
    if (!open) return;
    const me = Symbol('modal'); modalStack.push(me);
    const trigger = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== me) return;           // only the top-most dialog reacts
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const f = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || !panelRef.current.contains(a))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (a === last || !panelRef.current.contains(a))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const el = bodyRef.current?.querySelector<HTMLElement>('[data-autofocus],input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled]),button[data-select]:not([disabled])');
      (el ?? panelRef.current?.querySelector<HTMLElement>('[data-close]'))?.focus();
    }, 30);
    return () => {
      clearTimeout(t); document.removeEventListener('keydown', onKey, true); document.body.style.overflow = prev;
      const i = modalStack.indexOf(me); if (i >= 0) modalStack.splice(i, 1);
      trigger?.focus?.();                                              // return focus to whatever opened the dialog
    };
  }, [open]);
  if (!open || !mounted) return null;
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm animate-[rise_.2s_ease]" onMouseDown={onClose} aria-hidden />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cn('relative isolate w-full flex flex-col overflow-hidden bg-card border border-line shadow-lift animate-rise rounded-t-brand rounded-b-none sm:rounded-brand',
          'max-h-[calc(100dvh-0.5rem-env(safe-area-inset-top))] sm:max-h-[calc(100dvh-2rem)]', w)}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line shrink-0 bg-card">
          <h2 id={titleId} className="text-lg caps min-w-0 truncate">{title}</h2>
          <button data-close className="btn-ghost btn-sm shrink-0" onClick={onClose} aria-label="Close dialog"><X className="h-4 w-4" /></button>
        </div>
        <div ref={bodyRef} className="px-5 py-4 flex-1 min-h-0 overflow-y-auto overscroll-contain bg-card">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-line flex flex-wrap justify-end gap-2 shrink-0 bg-card" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>{footer}</div>}
      </div>
    </div>, document.body);
}

export function useConfirm() {
  const [state, setState] = useState<{ text: string; resolve: (v: boolean) => void; danger?: boolean } | null>(null);
  const confirm = useCallback((text: string, danger = false) => new Promise<boolean>((resolve) => setState({ text, resolve, danger })), []);
  const node = (
    <Modal open={!!state} onClose={() => { state?.resolve(false); setState(null); }} title="Please confirm" size="sm"
      footer={<>
        <button className="btn-outline" onClick={() => { state?.resolve(false); setState(null); }}>Cancel</button>
        <button className={state?.danger ? 'btn-danger' : 'btn-primary'} onClick={() => { state?.resolve(true); setState(null); }}>Confirm</button>
      </>}>
      <p className="text-sm">{state?.text}</p>
    </Modal>
  );
  return { confirm, node };
}

// ---------------------------------------------------------------- tabs
export function Tabs<T extends string>({ tabs, value, onChange, className, variant = 'underline' }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string; variant?: 'underline' | 'segmented' }) {
  if (variant === 'segmented') {
    return (
      <div role="tablist" className={cn('flex max-w-full overflow-x-auto scrollbar-none rounded-brand bg-ink/5 p-1 gap-1', className)}>
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
            className={cn('px-3.5 h-8 text-sm whitespace-nowrap rounded-[calc(var(--radius-ui,var(--radius))-2px)] transition shrink-0', value === t.id ? 'bg-card text-ink font-medium shadow-card' : 'text-muted hover:text-ink')}>
            {t.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div role="tablist" className={cn('flex gap-1 border-b border-line overflow-x-auto scrollbar-none', className)}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn('px-3 py-2 text-sm whitespace-nowrap border-b-2 -mb-px transition',
            value === t.id ? 'border-ink text-ink font-medium' : 'border-transparent text-muted hover:text-ink')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- menu
// Overflow ("…") menu: portal-positioned, keyboard navigable (arrows, Home/End, Enter, Esc), closes on outside click.
export type MenuItem = { key: string; label: ReactNode; icon?: ReactNode; href?: string; newTab?: boolean; onClick?: () => void; danger?: boolean; disabled?: boolean; dividerBefore?: boolean };
export function Menu({ items, label = 'More actions', trigger, className, align = 'right' }: { items: MenuItem[]; label?: string; trigger?: ReactNode; className?: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false); const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null); const uid = useId();
  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return; const w = 224; const vw = window.innerWidth;
    const up = window.innerHeight - r.bottom < 260 && r.top > 260;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: Math.max(8, Math.min(align === 'right' ? r.right - w : r.left, vw - w - 8)), up });
  }, [align]);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    const mv = (e: Event) => { if (!menu.current?.contains(e.target as Node)) place(); };
    document.addEventListener('pointerdown', down); window.addEventListener('resize', mv); window.addEventListener('scroll', mv, true);
    setTimeout(() => menu.current?.querySelector<HTMLElement>('[role=menuitem]:not([aria-disabled=true])')?.focus(), 0);
    return () => { document.removeEventListener('pointerdown', down); window.removeEventListener('resize', mv); window.removeEventListener('scroll', mv, true); };
  }, [open, place]);
  function onKey(e: React.KeyboardEvent) {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([aria-disabled=true])') ?? [])]; const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); els[0]?.focus(); } else if (e.key === 'End') { e.preventDefault(); els[els.length - 1]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.current?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  }
  const item = 'flex w-full items-center gap-2 px-3 min-h-[36px] text-sm text-left hover:bg-ink/5 focus:bg-ink/5 outline-none aria-disabled:opacity-50 aria-disabled:cursor-not-allowed';
  return (
    <>
      <button ref={btn} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? uid : undefined} onClick={() => setOpen((o) => !o)} className={cn('btn-outline btn-sm !px-2', className)}>
        {trigger ?? <MoreHorizontal className="h-4 w-4" />}
      </button>
      {open && pos && createPortal(
        <div ref={menu} id={uid} role="menu" aria-label={label} onKeyDown={onKey} className="fixed z-[1100] w-56 py-1 bg-card border border-line rounded-brand shadow-lift animate-[rise_.15s_ease]"
          style={{ top: pos.up ? undefined : pos.top, bottom: pos.up ? window.innerHeight - pos.top : undefined, left: pos.left }}>
          {items.map((it) => {
            const cls = cn(item, it.danger && 'text-danger');
            return (
              <div key={it.key}>
                {it.dividerBefore && <div className="my-1 border-t border-line" role="separator" />}
                {it.href && !it.disabled
                  ? <a role="menuitem" tabIndex={-1} className={cls} href={it.href} {...(it.newTab ? { target: '_blank', rel: 'noreferrer' } : {})} onClick={() => setOpen(false)}>{it.icon}{it.label}</a>
                  : <button role="menuitem" tabIndex={-1} type="button" className={cls} aria-disabled={it.disabled} onClick={() => { if (it.disabled) return; setOpen(false); it.onClick?.(); }}>{it.icon}{it.label}</button>}
              </div>);
          })}
        </div>, document.body)}
    </>
  );
}

// ---------------------------------------------------------------- select
// Drop-in replacement for a native select element: same <option>/<optgroup> children, value/defaultValue/onChange/name.
// Custom listbox so every dropdown in the product looks the same (solid panel, brand colours, indentation for hierarchies).
export type SelectChange = { target: { value: string; name: string }; currentTarget: { value: string; name: string } };
export function Select({ value, defaultValue, onChange, className, disabled, name, children, id, title, placeholder, 'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, required, searchable }: {
  value?: string | number | null; defaultValue?: string | number; onChange?: (e: SelectChange) => void; className?: string; disabled?: boolean; name?: string;
  children?: ReactNode; id?: string; title?: string; placeholder?: string; 'aria-label'?: string; 'aria-invalid'?: boolean; required?: boolean; searchable?: boolean;
}) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue === undefined ? '' : String(defaultValue));
  const cur = controlled ? (value == null ? '' : String(value)) : inner;
  const items = useMemo(() => flattenOptions(children), [children]);
  const opts = items.filter((i): i is Extract<SelItem, { kind: 'option' }> => i.kind === 'option');
  const selected = opts.find((o) => o.value === cur);
  const showSearch = searchable ?? opts.length > 10;
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null); const typed = useRef({ s: '', t: 0 });
  const uid = useId();
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase(); if (!needle) return items;
    const keep: SelItem[] = []; let pending: SelItem | null = null;
    for (const i of items) { if (i.kind === 'group') { pending = i; continue; } if (i.label.toLowerCase().includes(needle)) { if (pending) { keep.push(pending); pending = null; } keep.push(i); } }
    return keep;
  }, [items, q]);
  const vopts = visible.filter((i): i is Extract<SelItem, { kind: 'option' }> => i.kind === 'option');

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return;
    const vh = window.innerHeight, vw = window.innerWidth;
    const below = vh - r.bottom - 8, above = r.top - 8, up = below < 220 && above > below;
    const width = Math.min(Math.max(r.width, 200), vw - 16);
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: Math.max(8, Math.min(r.left, vw - width - 8)), width, maxH: Math.max(140, Math.min(340, (up ? above : below) - 4)), up });
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    const onMove = (e: Event) => { if (menu.current?.contains(e.target as Node)) return; place(); };
    document.addEventListener('pointerdown', onDown); window.addEventListener('resize', onMove); window.addEventListener('scroll', onMove, true);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', onMove); window.removeEventListener('scroll', onMove, true); };
  }, [open, place]);
  useEffect(() => { if (open) setTimeout(() => (menu.current?.querySelector<HTMLElement>('[data-sq]') ?? menu.current)?.focus(), 0); }, [open]);
  useEffect(() => { if (open) menu.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);

  function openMenu() { if (disabled) return; setQ(''); const i = Math.max(0, opts.findIndex((o) => o.value === cur)); setHi(i); setOpen(true); }
  function close(refocus = true) { setOpen(false); if (refocus) btn.current?.focus(); }
  function pick(o: Extract<SelItem, { kind: 'option' }>) {
    if (o.disabled) return;
    if (!controlled) setInner(o.value);
    onChange?.({ target: { value: o.value, name: name ?? '' }, currentTarget: { value: o.value, name: name ?? '' } });
    close();
  }
  function onMenuKey(e: React.KeyboardEvent) {
    const n = vopts.length; if (!n && e.key !== 'Escape') return;
    const step = (d: number) => { let i = hi; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!vopts[i].disabled) break; } setHi(i); };
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(0); }
    else if (e.key === 'End') { e.preventDefault(); setHi(n - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (vopts[hi]) pick(vopts[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
    else if (!showSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {           // type-ahead
      const now = Date.now(); const t = typed.current; t.s = now - t.t > 700 ? e.key.toLowerCase() : t.s + e.key.toLowerCase(); t.t = now;
      const i = vopts.findIndex((o) => splitDashes(o.label).text.toLowerCase().startsWith(t.s)); if (i >= 0) setHi(i);
    }
  }
  function onBtnKey(e: React.KeyboardEvent) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openMenu(); } }

  const shown = selected ? splitDashes(selected.label).text : '';
  let oi = -1;
  return (
    <>
      <button ref={btn} type="button" id={id} data-select disabled={disabled} title={title} aria-label={ariaLabel} aria-invalid={ariaInvalid}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? uid : undefined}
        onClick={() => (open ? close(false) : openMenu())} onKeyDown={onBtnKey}
        className={cn('input select-trigger flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60', className)}>
        <span className={cn('truncate min-w-0', !shown && 'text-muted')}>{shown || placeholder || '—'}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={cur} required={required} />}
      {open && pos && createPortal(
        <div ref={menu} id={uid} role="listbox" tabIndex={-1} aria-label={ariaLabel} onKeyDown={onMenuKey}
          className="fixed z-[1100] flex flex-col bg-card border border-line rounded-brand shadow-lift outline-none overflow-hidden animate-[rise_.15s_ease]"
          style={{ top: pos.up ? undefined : pos.top, bottom: pos.up ? window.innerHeight - pos.top : undefined, left: pos.left, width: pos.width, maxHeight: pos.maxH }}>
          {showSearch && (
            <div className="flex items-center gap-2 px-3 border-b border-line shrink-0">
              <Search className="h-4 w-4 text-muted" aria-hidden />
              <input data-sq value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} placeholder="Search…" aria-label="Search options" className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted" />
            </div>)}
          <div className="overflow-y-auto overscroll-contain py-1">
            {visible.length === 0 && <p className="px-3 py-2 text-sm text-muted">No matches</p>}
            {visible.map((it, k) => {
              if (it.kind === 'group') return <p key={`g${k}`} className="px-3 pt-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted">{it.label}</p>;
              oi += 1; const i = oi; const { level, text } = splitDashes(it.label); const on = it.value === cur;
              return (
                <div key={`${it.value}-${k}`} role="option" id={`${uid}-${i}`} data-i={i} aria-selected={on} aria-disabled={it.disabled}
                  onMouseEnter={() => setHi(i)} onClick={() => pick(it)}
                  className={cn('flex items-center gap-2 pr-3 min-h-[36px] py-1.5 text-sm cursor-pointer', it.disabled && 'opacity-50 cursor-not-allowed', hi === i && 'bg-ink/5', on && 'bg-accent/10 font-medium')}
                  style={{ paddingLeft: 12 + level * 16 }}>
                  {level > 0 && <span className="h-3 w-px bg-ink/25 shrink-0 -ml-2 mr-1" aria-hidden />}
                  <span className="flex-1 min-w-0 break-words">{text || '—'}</span>
                  {on && <Check className="h-4 w-4 text-accent shrink-0" aria-hidden />}
                </div>);
            })}
          </div>
        </div>, document.body)}
    </>
  );
}

// ---------------------------------------------------------------- bits
export function Spinner({ className }: { className?: string }) { return <Loader2 className={cn('h-4 w-4 animate-spin', className)} />; }

export function Avatar({ name, url, size = 36, className }: { name?: string | null; url?: string | null; size?: number; className?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} className={cn('rounded-full object-cover bg-surface-alt', className)} style={{ width: size, height: size }} />
  ) : (
    <span className={cn('inline-flex items-center justify-center rounded-full bg-surface-alt text-ink font-medium shrink-0', className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>{initials(name)}</span>
  );
}

export function ProgressRing({ value, size = 56, stroke = 5, label, tone = 'accent' }: { value: number; size?: number; stroke?: number; label?: ReactNode; tone?: 'accent' | 'success' | 'gold' }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const v = Math.max(0, Math.min(100, value || 0));
  const color = tone === 'success' ? 'rgb(var(--c-success))' : tone === 'gold' ? 'rgb(var(--c-gold))' : 'rgb(var(--c-accent))';
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(v)}% complete`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--c-border))" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.7,.2,1)' }} />
      </svg>
      <span className="absolute text-xs font-semibold">{label ?? `${Math.round(v)}%`}</span>
    </div>
  );
}

export function Bar({ value, tone = 'accent', className }: { value: number; tone?: 'accent' | 'success' | 'warning' | 'danger'; className?: string }) {
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className={cn('h-1.5 w-full rounded-full bg-ink/10 overflow-hidden', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-all duration-700', { accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    published: 'border border-success/40 text-success', approved: 'border border-success/40 text-success', completed: 'border border-success/40 text-success', passed: 'border border-success/40 text-success', live: 'border border-success/40 text-success', success: 'border border-success/40 text-success', active: 'border border-success/40 text-success', running: 'border border-info/40 text-info',
    draft: 'border border-line text-muted', in_review: 'border border-warning/50 text-warning', in_progress: 'border border-info/40 text-info', scheduled: 'border border-info/40 text-info', enrolled: 'border border-line text-muted', open: 'border border-warning/50 text-warning', pending: 'border border-warning/50 text-warning',
    overdue: 'border border-danger/40 text-danger', failed: 'border border-danger/40 text-danger', rejected: 'border border-danger/40 text-danger', error: 'border border-danger/40 text-danger', archived: 'border border-line text-muted', deactivated: 'border border-line text-muted', ended: 'border border-line text-muted', due_soon: 'border border-warning/50 text-warning',
  };
  return <span className={cn('chip capitalize', map[status] ?? 'border border-line text-muted')}>{status.replace(/_/g, ' ')}</span>;
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="font-medium">{title}</p>
      {text && <p className="text-sm text-muted mt-1 max-w-sm">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6 animate-rise">
      <div>
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="text-[23px] md:text-[30px] leading-[1.2] caps font-light">{title}</h1>
        {subtitle && <p className="text-muted mt-1 text-sm max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className, required, error }: { label: string; hint?: string; children: ReactNode; className?: string; required?: boolean; error?: string | null }) {
  return (
    <label className={cn('block', className)}>
      <span className="label">{label}{required && <><span className="text-danger ml-0.5" aria-hidden="true">*</span><span className="sr-only"> (required)</span></>}</span>
      {children}
      {error ? <span role="alert" className="block text-xs text-danger mt-1">{error}</span> : hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className="inline-flex max-w-full items-center gap-2 text-sm text-left disabled:opacity-50">
      <span className={cn('relative inline-block h-5 w-9 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-ink/20')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

export function StatCard({ label, value, sub, icon, tone }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: 'danger' | 'success' | 'warning' }) {
  return (
    <div className="card p-4 animate-rise">
      <div className="flex items-center justify-between">
        <p className="eyebrow">{label}</p>
        {icon && <span className="text-muted">{icon}</span>}
      </div>
      <p className={cn('text-3xl font-light mt-2 font-heading', tone === 'danger' && 'text-danger', tone === 'success' && 'text-success', tone === 'warning' && 'text-warning')}>{value}</p>
      {sub && <p className="text-xs text-muted mt-1">{sub}</p>}
    </div>
  );
}
