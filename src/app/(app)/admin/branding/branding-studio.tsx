'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, RotateCcw, Upload } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { accessibilityReport, brandingCss, DEFAULT_BRANDING, isHex, JLR_DARK, JLR_LIGHT, type Branding, type ColorTokens } from '@/lib/branding';
import { Field, Spinner, Tabs, toast, Select, useConfirm } from '@/components/ui';
import { CLEAN_PRESET, MODERN_PRESET } from '@/lib/presets';
import { cn } from '@/lib/utils';

const GROUPS: [string, (keyof ColorTokens)[]][] = [
  ['Core', ['primary', 'primary-fg', 'accent', 'accent-fg']], ['Surfaces & text', ['bg', 'surface', 'surface-alt', 'text', 'muted', 'border']],
  ['Status', ['success', 'warning', 'danger', 'info']], ['Gamification', ['gold', 'silver', 'bronze', 'game-1', 'game-2']],
];
const FONTS: [string, string, string][] = [
  ['JLR default (Jost + Hanken Grotesk)', "'Jost', system-ui, 'Segoe UI', Roboto, sans-serif|'Hanken Grotesk', system-ui, 'Segoe UI', Roboto, sans-serif", 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Jost:wght@300;400;500&display=swap'],
  ['Previous default (Montserrat + Inter)', "'Montserrat', 'Helvetica Neue', Arial, sans-serif|'Inter', 'Helvetica Neue', Arial, sans-serif", 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@300;400;500;600&display=swap'],
  ['Modern (Manrope)', "'Manrope', sans-serif|'Manrope', sans-serif", 'https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;600&display=swap'],
  ['Editorial (Playfair + Source Sans)', "'Playfair Display', serif|'Source Sans 3', sans-serif", 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600&family=Source+Sans+3:wght@400;600&display=swap'],
  ['Corporate (Roboto)', "'Roboto', Arial, sans-serif|'Roboto', Arial, sans-serif", 'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500&display=swap'],
  ['System fonts (no download)', "system-ui, -apple-system, 'Segoe UI', sans-serif|system-ui, -apple-system, 'Segoe UI', sans-serif", ''],
];

export function BrandingStudio({ initial, orgId }: { initial: Branding; orgId: string }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [b, setB] = useState<Branding>(initial); const [mode, setMode] = useState<'light' | 'dark'>('light'); const [busy, setBusy] = useState(false); const [tab, setTab] = useState<'colours' | 'identity' | 'type' | 'advanced'>('colours');
  const palette = (mode === 'light' ? b.colors : b.dark_colors) as ColorTokens;
  const report = useMemo(() => accessibilityReport(palette), [palette]);
  const setColor = (k: keyof ColorTokens, v: string) => setB((x) => ({ ...x, [mode === 'light' ? 'colors' : 'dark_colors']: { ...(mode === 'light' ? x.colors : x.dark_colors), [k]: v } }));
  const css = brandingCss(b).replace(/:root\{/, '.brand-preview{').replace(/\.dark\{/, '.brand-preview.dark{');

  async function upload(field: 'logo_url' | 'logo_dark_url' | 'favicon_url' | 'login_image_url', file: File) {
    if (file.size > 2 * 1024 * 1024) return toast.error('Max 2 MB');
    if (!/^image\/(png|svg\+xml|jpeg|webp|x-icon)$/.test(file.type)) return toast.error('Use PNG, SVG, JPG, WEBP or ICO');
    const path = `${orgId}/${field}-${Date.now()}.${file.name.split('.').pop()}`;
    const { error } = await sb.storage.from('branding').upload(path, file, { upsert: true, contentType: file.type });
    if (error) {
      // Storage not configured: fall back to an inline data URL for small files so uploads still work.
      if (file.size > 200 * 1024) return toast.error('Upload failed: ' + error.message);
      const reader = new FileReader(); reader.onload = () => setB((x) => ({ ...x, [field]: String(reader.result) })); reader.readAsDataURL(file); return;
    }
    setB((x) => ({ ...x, [field]: sb.storage.from('branding').getPublicUrl(path).data.publicUrl }));
  }
  async function save() {
    for (const [k, v] of Object.entries({ ...b.colors, ...b.dark_colors })) if (!isHex(v as string)) return toast.error(`Invalid colour for ${k}`);
    setBusy(true);
    const { error } = await sb.from('org_branding').update({ product_name: b.product_name, logo_url: b.logo_url, logo_dark_url: b.logo_dark_url, favicon_url: b.favicon_url, login_image_url: b.login_image_url,
      colors: b.colors, dark_colors: b.dark_colors, font_heading: b.font_heading, font_body: b.font_body, font_css_url: b.font_css_url, heading_case: b.heading_case, radius_px: b.radius_px,
      motion: b.motion, dark_mode: b.dark_mode, terminology: b.terminology, custom_css: b.custom_css, updated_at: new Date().toISOString() }).eq('org_id', orgId);
    setBusy(false);
    if (error) return toast.error(error.message);
    await fetch('/api/admin/branding/refresh', { method: 'POST' }).catch(() => undefined);   // clear the one-minute branding cache
    toast.success('Branding published'); router.refresh();
  }
  const failing = report.filter((r) => !r.pass).length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[440px_minmax(0,1fr)] gap-6">
      <div className="space-y-4 min-w-0">
        <Tabs tabs={[{ id: 'colours', label: 'Colours' }, { id: 'identity', label: 'Identity' }, { id: 'type', label: 'Typography & shape' }, { id: 'advanced', label: 'Advanced' }]} value={tab} onChange={setTab} />
        {node}
        {tab === 'colours' && (
          <div className="card p-4 space-y-4">
            <div className="rounded-brand border border-line bg-surface p-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]"><p className="text-sm font-medium">Modern preset</p><p className="text-xs text-muted">Indigo on a soft grey page, Inter font, sentence case and rounded corners. Fills this form only: nothing changes for users until you click Publish branding.</p></div>
              <button className="btn-outline btn-sm" onClick={async () => { if (await confirm('Replace the colours (light and dark), fonts, capitals setting and corner radius in this form with the Modern preset? Your logos, names and custom CSS are kept. Nothing goes live until you click Publish branding.')) { setB((x) => ({ ...x, ...MODERN_PRESET })); toast.success('Modern preset applied to this form. Check the preview, then click Publish branding.'); } }}>Apply Modern preset</button>
            </div>
            <div className="rounded-brand border border-line bg-surface p-3 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]"><p className="text-sm font-medium">Clean preset</p><p className="text-xs text-muted">A white page with thin light lines, small neutral type, Inter font and one indigo accent. Fills this form only: nothing changes for users until you click Publish branding.</p></div>
              <button className="btn-outline btn-sm" onClick={async () => { if (await confirm('Replace the colours (light and dark), fonts, capitals setting and corner radius in this form with the Clean preset? Your logos, names and custom CSS are kept. Nothing goes live until you click Publish branding.')) { setB((x) => ({ ...x, ...CLEAN_PRESET })); toast.success('Clean preset applied to this form. Check the preview, then click Publish branding.'); } }}>Apply Clean preset</button>
            </div>
            <div className="flex flex-wrap gap-2"><button className={mode === 'light' ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => setMode('light')}>Light theme</button><button className={mode === 'dark' ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => setMode('dark')}>Dark theme</button>
              <button className="btn-ghost btn-sm ml-auto" onClick={() => setB((x) => ({ ...x, colors: JLR_LIGHT, dark_colors: JLR_DARK }))}><RotateCcw className="h-3.5 w-3.5" />JLR defaults</button></div>
            {GROUPS.map(([g, keys]) => (
              <div key={g}><p className="label">{g}</p><div className="grid grid-cols-2 gap-2">{keys.map((k) => (
                <label key={k} className="flex items-center gap-2 border border-line rounded-brand p-1.5 min-w-0">
                  <input type="color" value={palette[k]} onChange={(e) => setColor(k, e.target.value)} className="h-7 w-9 shrink-0 rounded cursor-pointer border-0 bg-transparent" aria-label={k} />
                  <span className="flex-1 min-w-0"><span className="block text-xs">{k}</span><input className="w-full text-[11px] font-mono bg-transparent text-muted" value={palette[k]} onChange={(e) => setColor(k, e.target.value)} /></span>
                </label>))}</div></div>
            ))}
            <div className="border-t border-line pt-3"><p className="label flex items-center gap-1">Accessibility (WCAG 2.1 AA)</p>
              <ul className="space-y-1">{report.map((r) => <li key={r.label} className="flex items-center gap-2 text-xs">{r.pass ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <AlertTriangle className="h-3.5 w-3.5 text-danger" />}<span className="flex-1">{r.label}</span><span className={cn('tabular-nums', !r.pass && 'text-danger')}>{r.ratio}:1</span></li>)}</ul></div>
          </div>
        )}
        {tab === 'identity' && (
          <div className="card p-4 space-y-4">
            <Field label="Product name"><input className="input" value={b.product_name} onChange={(e) => setB({ ...b, product_name: e.target.value })} /></Field>
            {([['logo_url', 'Logo (light backgrounds)'], ['logo_dark_url', 'Logo (dark backgrounds)'], ['favicon_url', 'Favicon / app icon'], ['login_image_url', 'Sign-in hero image']] as const).map(([k, l]) => (
              <Field key={k} label={l}><div className="flex flex-wrap gap-2 items-center">
                <div className={cn('h-12 w-28 shrink-0 rounded-brand border border-line flex items-center justify-center overflow-hidden', k === 'logo_dark_url' && 'bg-[#1E1E1E]')}>{/* eslint-disable-next-line @next/next/no-img-element */}{b[k] ? <img src={b[k]!} alt="" className="max-h-10 max-w-24" /> : <span className="text-xs text-muted">None</span>}</div>
                <label className="btn-outline btn-sm cursor-pointer"><Upload className="h-3.5 w-3.5" />Upload<input type="file" hidden accept="image/*" onChange={(e) => e.target.files?.[0] && upload(k, e.target.files[0])} /></label>
                <input className="input !h-8 text-xs min-w-0 flex-1 basis-40" placeholder="…or paste URL" value={b[k]?.startsWith('data:') ? '' : b[k] ?? ''} onChange={(e) => setB({ ...b, [k]: e.target.value || null })} /></div></Field>))}
            <Field label="Terminology" hint="Words the platform uses in system text, e.g. client instead of customer."><div className="space-y-1">{Object.entries(b.terminology).map(([k, v]) => (
              <div key={k} className="grid grid-cols-2 gap-2"><input className="input !h-8 text-xs" value={k} disabled /><input className="input !h-8 text-xs" value={v} onChange={(e) => setB({ ...b, terminology: { ...b.terminology, [k]: e.target.value } })} /></div>))}</div></Field>
          </div>
        )}
        {tab === 'type' && (
          <div className="card p-4 space-y-4">
            <Field label="Font preset"><Select className="input" value="" onChange={(e) => { const f = FONTS.find((x) => x[0] === e.target.value); if (f) { const [h, bd] = f[1].split('|'); setB({ ...b, font_heading: h!, font_body: bd!, font_css_url: f[2] || null }); } }}>
              <option value="">Choose a preset…</option>{FONTS.map((f) => <option key={f[0]}>{f[0]}</option>)}</Select></Field>
            <Field label="Heading font stack"><input className="input font-mono text-xs" value={b.font_heading} onChange={(e) => setB({ ...b, font_heading: e.target.value })} /></Field>
            <Field label="Body font stack"><input className="input font-mono text-xs" value={b.font_body} onChange={(e) => setB({ ...b, font_body: e.target.value })} /></Field>
            <Field label="Font stylesheet URL" hint="Google Fonts, Adobe Fonts or your own @font-face CSS (for licensed brand typefaces)."><input className="input text-xs" value={b.font_css_url ?? ''} onChange={(e) => setB({ ...b, font_css_url: e.target.value || null })} /></Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Heading style"><Select className="input" value={b.heading_case} onChange={(e) => setB({ ...b, heading_case: e.target.value as Branding['heading_case'] })}><option value="uppercase">Tracked uppercase</option><option value="none">Sentence case</option></Select></Field>
              <Field label={`Corner radius · ${b.radius_px}px`}><input type="range" min={0} max={20} value={b.radius_px} onChange={(e) => setB({ ...b, radius_px: +e.target.value })} className="w-full" /></Field>
              <Field label="Motion" hint="Expressive suits gamification; subtle follows strict brand motion guidance."><Select className="input" value={b.motion} onChange={(e) => setB({ ...b, motion: e.target.value as Branding['motion'] })}><option value="expressive">Expressive</option><option value="subtle">Subtle</option><option value="none">None</option></Select></Field>
              <Field label="Theme"><Select className="input" value={b.dark_mode} onChange={(e) => setB({ ...b, dark_mode: e.target.value as Branding['dark_mode'] })}><option value="user">Let users choose</option><option value="light">Always light</option><option value="dark">Always dark</option></Select></Field>
            </div>
          </div>
        )}
        {tab === 'advanced' && (
          <div className="card p-4 space-y-3">
            <Field label="Custom CSS" hint="Applied after the theme. Scoped to your organisation."><textarea className="input font-mono text-xs" rows={10} value={b.custom_css ?? ''} onChange={(e) => setB({ ...b, custom_css: e.target.value })} placeholder=".card { box-shadow: none; }" /></Field>
            <button className="btn-outline btn-sm" onClick={() => setB({ ...DEFAULT_BRANDING })}><RotateCcw className="h-3.5 w-3.5" />Reset everything to defaults</button>
          </div>
        )}
        <div className="sticky bottom-16 lg:bottom-0 z-20 flex flex-wrap items-center gap-3 rounded-card border border-line bg-card px-4 py-3 shadow-[0_-8px_20px_-12px_rgb(0_0_0/.15)]">
          <button className="btn-primary h-11 px-6" onClick={save} disabled={busy}>{busy && <Spinner />}Publish branding</button>
          {failing > 0 && <span className="text-xs text-danger flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" />{failing} contrast check{failing > 1 ? 's' : ''} failing</span>}
        </div>
      </div>

      <div className="xl:sticky xl:top-20 h-fit min-w-0">
        {b.font_css_url && <link rel="stylesheet" href={b.font_css_url} />}
        <style>{css}</style>
        <p className="eyebrow mb-2">Live preview · {mode}</p>
        <div className={cn('brand-preview rounded-brand overflow-hidden border border-line bg-bg text-ink font-body', mode === 'dark' && 'dark')}>
          <div className="h-14 bg-surface border-b border-line flex items-center justify-between px-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(mode === 'dark' ? b.logo_dark_url : b.logo_url) ? <img src={(mode === 'dark' ? b.logo_dark_url : b.logo_url)!} alt="" className="h-7" /> : <span className="font-heading caps">{b.product_name}</span>}
            <span className="chip bg-accent/10 text-accent">L4 · 1,840 XP</span>
          </div>
          <div className="p-5 space-y-4">
            <div className="rounded-brand bg-primary text-primary-fg p-5"><p className="text-[11px] uppercase tracking-[.18em] opacity-60">Good morning</p><p className="font-heading caps text-2xl font-light mt-1">Arjun</p>
              <button className="btn mt-3 bg-primary-fg text-primary">Resume module</button></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="card p-4"><p className="font-medium text-sm">Handling Objections</p><p className="text-xs text-muted mt-1">Due in 2 days</p><div className="h-1.5 rounded-full bg-ink/10 mt-3"><div className="h-full w-2/3 rounded-full bg-accent" /></div></div>
              <div className="card p-4 border-danger/50"><p className="font-medium text-sm">Data Privacy Basics</p><span className="chip bg-danger/10 text-danger mt-2">Overdue</span></div>
            </div>
            <div className="rounded-brand p-5 text-white" style={{ background: 'linear-gradient(140deg, rgb(var(--c-game-1)), rgb(var(--c-game-2)))' }}>
              <p className="text-sm opacity-80">Question 3/6 · 🔥 Combo ×2</p><p className="text-lg font-light mt-1">Which Defender offers space for up to eight seats?</p>
              <div className="grid grid-cols-2 gap-2 mt-3">{['90', '110', '130', 'All'].map((o, i) => <div key={o} className={cn('rounded-brand bg-white/10 px-3 py-2 text-sm', i === 2 && 'ring-2 ring-emerald-300')}>{o}</div>)}</div></div>
            <div className="flex gap-2 flex-wrap"><button className="btn-primary btn-sm">Primary</button><button className="btn-accent btn-sm">Accent</button><button className="btn-outline btn-sm">Outline</button>
              <span className="chip bg-success/10 text-success">Passed</span><span className="chip bg-warning/15 text-warning">Due soon</span>
              {['bg-gold', 'bg-silver', 'bg-bronze'].map((m) => <span key={m} className={`h-6 w-6 rounded-full ${m}`} />)}</div>
            <p className="text-sm">Body text with an <a className="text-accent underline">accent link</a>. <span className="text-muted">Muted supporting text.</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
