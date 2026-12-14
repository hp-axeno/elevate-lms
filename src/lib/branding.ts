// White-label branding engine. Every colour, font, radius and motion setting is
// tenant data (org_branding) rendered to CSS variables at request time.

export type ColorTokens = {
  primary: string; 'primary-fg': string; accent: string; 'accent-fg': string;
  bg: string; surface: string; 'surface-alt': string; text: string; muted: string; border: string;
  success: string; warning: string; danger: string; info: string;
  gold: string; silver: string; bronze: string; 'game-1': string; 'game-2': string;
};

export type Branding = {
  org_id?: string; org_name?: string; org_slug?: string;
  product_name: string; logo_url: string | null; logo_dark_url: string | null; favicon_url: string | null; login_image_url: string | null;
  colors: Partial<ColorTokens>; dark_colors: Partial<ColorTokens>;
  font_heading: string; font_body: string; font_css_url: string | null;
  heading_case: 'uppercase' | 'none'; radius_px: number; motion: 'expressive' | 'subtle' | 'none';
  dark_mode: 'user' | 'light' | 'dark'; terminology: Record<string, string>; custom_css: string | null;
};

// Defaults derived from the JLR corporate look (jlr.com: monochrome, modernist, generous white space)
// and the provisional tokens in the BRD (§14.1). Replaceable per tenant from Admin > Branding.
export const JLR_LIGHT: ColorTokens = {
  // JLR Learning Platform Brand Guidelines (provisional, 2 Dec 2026), §4.1 core palette and §4.2 derived tokens.
  primary: '#1E1E1E', 'primary-fg': '#FFFFFF', accent: '#27455C', 'accent-fg': '#FFFFFF',
  bg: '#FFFFFF', surface: '#F3F1ED', 'surface-alt': '#ECE8E2', text: '#1E1E1E', muted: '#666666', border: '#E7E2DB',
  success: '#2A7F52', warning: '#B87A12', danger: '#B8362B', info: '#27455C',                       // §4.3 functional palette
  gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C', 'game-1': '#27455C', 'game-2': '#4F8FBF',
};
export const JLR_DARK: ColorTokens = {
  // Dark mode derived by calculation (guidelines §4.2). Accent is lightened until it reaches 4.5:1 on the dark panels as well as the background.
  primary: '#F2F0EC', 'primary-fg': '#1E1E1E', accent: '#78899A', 'accent-fg': '#101010',
  bg: '#141414', surface: '#1E1E1E', 'surface-alt': '#272727', text: '#F2F0EC', muted: '#A9A59E', border: '#333230',
  success: '#4FBF86', warning: '#E0A83A', danger: '#EE6B5E', info: '#78899A',
  gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C', 'game-1': '#3E6C91', 'game-2': '#7FB8E3',
};

export const DEFAULT_BRANDING: Branding = {
  product_name: 'JLR Excellence', logo_url: '/brand/logo.svg', logo_dark_url: '/brand/logo-white.svg', favicon_url: null, login_image_url: null,
  colors: JLR_LIGHT, dark_colors: JLR_DARK,
  // Guidelines §6: Jost for headlines, Hanken Grotesk for body and interface; fallbacks system-ui, Segoe UI, Roboto.
  font_heading: "'Jost', system-ui, 'Segoe UI', Roboto, sans-serif",
  font_body: "'Hanken Grotesk', system-ui, 'Segoe UI', Roboto, sans-serif",
  font_css_url: 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Jost:wght@300;400;500&display=swap',
  heading_case: 'uppercase', radius_px: 3, motion: 'expressive', dark_mode: 'user',
  terminology: { customer: 'client', module: 'module', catalogue: 'catalogue', learning_path: 'learning path' },
  custom_css: null,
};

export function mergeBranding(raw: Partial<Branding> | null | undefined): Branding {
  const b = { ...DEFAULT_BRANDING, ...(raw ?? {}) } as Branding;
  b.colors = { ...JLR_LIGHT, ...(raw?.colors ?? {}) };
  b.dark_colors = { ...JLR_DARK, ...(raw?.dark_colors ?? {}) };
  b.terminology = { ...DEFAULT_BRANDING.terminology, ...(raw?.terminology ?? {}) };
  for (const k of ['font_heading', 'font_body', 'product_name'] as const) if (!b[k] || b[k] === 'system-ui') b[k] = DEFAULT_BRANDING[k];
  if (!b.font_css_url && (!raw?.font_heading || raw.font_heading === 'system-ui')) b.font_css_url = DEFAULT_BRANDING.font_css_url;
  return b;
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function isHex(v: string) { return HEX.test(v.trim()); }
export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n) || h.length !== 6) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export function luminance(hex: string) { const [r, g, b] = hexToRgb(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
export function contrastRatio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

/** Text colour for warnings: the warning colour itself, darkened (or lightened on dark themes) until it reaches 4.5:1 on the panel.
 *  Guidelines §12.2: #B87A12 is only 3.6:1 on white, so it stays for fills and borders and a darker ink is used for small text. */
export function warningInk(warning: string, panel: string, min = 4.5): string {
  if (!isHex(warning) || !isHex(panel)) return warning;
  const toward = luminance(panel) > 0.4 ? 0 : 255; const [r, g, b] = hexToRgb(warning);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const m = (c: number) => Math.round(c + (toward - c) * t); const hex = '#' + [m(r), m(g), m(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (contrastRatio(hex, panel) >= min) return hex;
  }
  return toward ? '#FFFFFF' : '#000000';
}

/** WCAG 2.1 AA checks shown live in the branding console. */
export function accessibilityReport(c: ColorTokens) {
  const pairs: [string, keyof ColorTokens, keyof ColorTokens, number][] = [
    ['Body text on background', 'text', 'bg', 4.5], ['Body text on cards', 'text', 'surface', 4.5],
    ['Muted text on cards', 'muted', 'surface', 4.5], ['Primary button label', 'primary-fg', 'primary', 4.5],
    ['Accent button label', 'accent-fg', 'accent', 4.5], ['Links / accent on cards', 'accent', 'surface', 4.5],
    ['Text on secondary panels', 'text', 'surface-alt', 4.5],
    ['Muted text on secondary panels', 'muted', 'surface-alt', 4.5], ['Muted text on background', 'muted', 'bg', 4.5],
  ];
  const rows = pairs.map(([label, fg, bg, min]) => {
    const ratio = contrastRatio(c[fg], c[bg]);
    return { label, fg, bg, ratio, min, pass: ratio >= min };
  });
  // warning text is auto-darkened (warningInk), so this pair always passes; it is listed so the coverage is visible (guidelines §12.2)
  const ink = warningInk(c.warning, c['surface-alt']); rows.push({ label: 'Warning text on secondary panels (auto-adjusted)', fg: 'warning' as never, bg: 'surface-alt' as never, ratio: contrastRatio(ink, c['surface-alt']), min: 4.5, pass: contrastRatio(ink, c['surface-alt']) >= 4.5 });
  return rows;
}

const sanitizeFont = (f: string) => f.replace(/[;{}<>]/g, '');

/** Modern look: the page sits on the tenant's soft panel colour and cards lift off it in the background colour (the other way round in dark mode).
 *  Only the tenant's own colours are used, so every brand keeps its palette. */
export const CARD_RADIUS_MIN = 12, UI_RADIUS_MIN = 8;
export function radiusVars(r: number) { return `--radius-ui:${Math.max(r, UI_RADIUS_MIN)}px;--radius-card:${Math.max(r, CARD_RADIUS_MIN)}px;`; }
function pageCard(c: Partial<ColorTokens>, base: ColorTokens, dark: boolean) {
  const bg = c.bg && isHex(c.bg) ? c.bg : base.bg; const surface = c.surface && isHex(c.surface) ? c.surface : base.surface;
  const [page, card] = dark ? [bg, surface] : [surface, bg];
  return `--c-page:${hexToRgb(page).join(' ')};--c-card:${hexToRgb(card).join(' ')};`;
}

/** Wide letter spacing belongs to capitals. In sentence case the spacing is tightened and small labels are a touch larger so they stay readable. */
function caseVars(upper: boolean) { return upper ? '--caps-tracking:.14em;--head-tracking:.04em;--eyebrow-tracking:.18em;--eyebrow-size:11px;' : '--caps-tracking:0em;--head-tracking:-.005em;--eyebrow-tracking:.01em;--eyebrow-size:12.5px;'; }

export function brandingCss(b: Branding): string {
  const vars = (c: Partial<ColorTokens>) => Object.entries(c).filter(([, v]) => v && isHex(v))
    .map(([k, v]) => `--c-${k}:${hexToRgb(v as string).join(' ')};`).join('');
  const inkVar = (c: Partial<ColorTokens>, base: ColorTokens) => { const w = c.warning ?? base.warning; const p = c['surface-alt'] ?? base['surface-alt']; return `--c-warning-ink:${hexToRgb(warningInk(w, p)).join(' ')};`; };
  const motionScale = b.motion === 'none' ? 0 : b.motion === 'subtle' ? 0.6 : 1;
  const r = Number(b.radius_px) || 0;
  const root = `:root{${vars(b.colors)}${pageCard(b.colors, JLR_LIGHT, false)}${inkVar(b.colors, JLR_LIGHT)}--font-heading:${sanitizeFont(b.font_heading)};--font-body:${sanitizeFont(b.font_body)};--radius:${r}px;${radiusVars(r)}--motion:${motionScale};--heading-case:${b.heading_case === 'uppercase' ? 'uppercase' : 'none'};${caseVars(b.heading_case === 'uppercase')}}`;
  const dark = `.dark{${vars(b.dark_colors)}${pageCard(b.dark_colors, JLR_DARK, true)}${inkVar(b.dark_colors, JLR_DARK)}}`;
  const custom = b.custom_css ? b.custom_css.replace(/<\/?style/gi, '') : '';
  return root + dark + custom;
}

export function term(b: Branding, key: string, fallback?: string) {
  return b.terminology?.[key] ?? fallback ?? key;
}
