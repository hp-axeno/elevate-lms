// Certificate PDF generation (pdf-lib). Two template kinds:
//  • designed   – a layout built from colours and text in the admin designer (optional PNG/JPG logo)
//  • background – an uploaded PDF (first page) or image with merge fields placed on top
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export const MERGE_FIELDS = [
  { key: 'learner_name', label: 'Learner name' }, { key: 'certification_name', label: 'Certification / course name' }, { key: 'issued_date', label: 'Issue date' },
  { key: 'expiry_date', label: 'Expiry date' }, { key: 'certificate_id', label: 'Certificate number' }, { key: 'verify_url', label: 'Verification link' },
  { key: 'org_name', label: 'Organisation' }, { key: 'description', label: 'Certification description' }, { key: 'job_title', label: 'Learner job title' },
] as const;
export type MergeData = Record<(typeof MERGE_FIELDS)[number]['key'], string>;

export type DesignedConfig = {
  heading: string; intro: string; body: string; footer: string;
  signatory_name: string; signatory_title: string; signatory2_name?: string; signatory2_title?: string;
  primary: string; accent: string; background: string; text: string; border_style: 'double' | 'single' | 'none'; font: 'sans' | 'serif'; show_seal: boolean;
};
export type FieldPos = { key: string; x: number; y: number; size: number; color: string; align: 'left' | 'center' | 'right'; font: 'sans' | 'sans-bold' | 'serif' | 'serif-bold'; text?: string };
export type TemplateRow = { kind: 'designed' | 'background'; page_size: string; config: Partial<DesignedConfig>; fields: FieldPos[] };
export type Asset = { mime: string; bytes: Uint8Array } | null;

export const DEFAULT_DESIGN: DesignedConfig = {
  heading: 'Certificate of Achievement', intro: 'This certifies that', body: 'has successfully completed {{certification_name}}', footer: 'Certificate {{certificate_id}} · Issued {{issued_date}} · Verify at {{verify_url}}',
  signatory_name: 'Head of Learning', signatory_title: 'Learning & Development', primary: '#0C121C', accent: '#C9A227', background: '#FFFFFF', text: '#1E1E1E', border_style: 'double', font: 'serif', show_seal: true,
};
export const DEFAULT_FIELDS: FieldPos[] = [
  { key: 'learner_name', x: 50, y: 46, size: 34, color: '#1E1E1E', align: 'center', font: 'serif-bold' },
  { key: 'certification_name', x: 50, y: 58, size: 18, color: '#1E1E1E', align: 'center', font: 'sans-bold' },
  { key: 'issued_date', x: 25, y: 82, size: 11, color: '#3a3a3a', align: 'center', font: 'sans' },
  { key: 'certificate_id', x: 75, y: 82, size: 11, color: '#3a3a3a', align: 'center', font: 'sans' },
];

const SIZES: Record<string, [number, number]> = { A4_landscape: [841.89, 595.28], A4_portrait: [595.28, 841.89], Letter_landscape: [792, 612], Letter_portrait: [612, 792] };
const hex = (h: string | undefined, d = '#1E1E1E') => { const m = /^#?([0-9a-f]{6})$/i.exec(h ?? '') ?? /^#?([0-9a-f]{6})$/i.exec(d)!; const n = parseInt(m[1]!, 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
export const merge = (s: string, d: Partial<MergeData>) => s.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, k: string) => (d as Record<string, string>)[k.toLowerCase()] ?? '');
/** Standard PDF fonts only cover WinAnsi: replace characters they cannot draw instead of failing. */
const safe = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');

function fit(text: string, font: PDFFont, size: number, max: number) { let s = size; while (s > 7 && font.widthOfTextAtSize(text, s) > max) s -= 0.5; return s; }
function draw(page: PDFPage, text: string, font: PDFFont, size: number, x: number, y: number, color: ReturnType<typeof rgb>, align: 'left' | 'center' | 'right', maxWidth: number) {
  const t = safe(text); if (!t) return; const s = fit(t, font, size, maxWidth); const w = font.widthOfTextAtSize(t, s);
  page.drawText(t, { x: align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y, size: s, font, color });
}
function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const words = safe(text).split(/\s+/); const lines: string[] = []; let cur = '';
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (font.widthOfTextAtSize(t, size) > max && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}

export async function renderCertificate(t: TemplateRow, data: Partial<MergeData>, asset: Asset): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(`${data.certification_name ?? 'Certificate'} - ${data.learner_name ?? ''}`)); doc.setCreator('Elevate LMS'); doc.setProducer('Elevate LMS');
  const fonts = {
    sans: await doc.embedFont(StandardFonts.Helvetica), 'sans-bold': await doc.embedFont(StandardFonts.HelveticaBold),
    serif: await doc.embedFont(StandardFonts.TimesRoman), 'serif-bold': await doc.embedFont(StandardFonts.TimesRomanBold), 'serif-italic': await doc.embedFont(StandardFonts.TimesRomanItalic),
  };
  let [W, H] = SIZES[t.page_size] ?? SIZES.A4_landscape!;
  let page: PDFPage;
  if (t.kind === 'background' && asset?.mime === 'application/pdf') {
    const src = await PDFDocument.load(asset.bytes, { ignoreEncryption: true });
    const [p] = await doc.copyPages(src, [0]); page = doc.addPage(p!); ({ width: W, height: H } = page.getSize());
  } else {
    page = doc.addPage([W, H]);
    if (t.kind === 'background' && asset) {
      const img = asset.mime === 'image/png' ? await doc.embedPng(asset.bytes) : await doc.embedJpg(asset.bytes);
      page.drawImage(img, { x: 0, y: 0, width: W, height: H });
    }
  }

  if (t.kind === 'background') {
    for (const f of t.fields?.length ? t.fields : DEFAULT_FIELDS) {
      const text = f.key === 'custom' ? merge(f.text ?? '', data) : (data as Record<string, string>)[f.key] ?? '';
      draw(page, text, fonts[f.font] ?? fonts.sans, f.size, (f.x / 100) * W, H - (f.y / 100) * H, hex(f.color), f.align, W * 0.9);
    }
    return doc.save();
  }

  // ---- designed layout
  const c = { ...DEFAULT_DESIGN, ...t.config };
  const serif = c.font === 'serif'; const H1 = serif ? fonts['serif-bold'] : fonts['sans-bold']; const Body = serif ? fonts.serif : fonts.sans; const Ital = serif ? fonts['serif-italic'] : fonts.sans;
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: hex(c.background, '#FFFFFF') });
  if (c.border_style !== 'none') {
    page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: hex(c.primary), borderWidth: 6 });
    if (c.border_style === 'double') page.drawRectangle({ x: 32, y: 32, width: W - 64, height: H - 64, borderColor: hex(c.accent), borderWidth: 1.2 });
  }
  page.drawRectangle({ x: W / 2 - 40, y: H - 140, width: 80, height: 2, color: hex(c.accent) });
  let top = H - 70;
  if (asset && /image\/(png|jpe?g)/.test(asset.mime)) {
    const img = asset.mime === 'image/png' ? await doc.embedPng(asset.bytes) : await doc.embedJpg(asset.bytes);
    const h = 38; const w = Math.min((img.width / img.height) * h, 220); page.drawImage(img, { x: W / 2 - w / 2, y: top - h + 6, width: w, height: h * (w / ((img.width / img.height) * h)) });
  } else draw(page, (data.org_name ?? '').toUpperCase(), fonts['sans-bold'], 12, W / 2, top - 12, hex(c.primary), 'center', W * 0.6);
  top = H - 185;
  draw(page, merge(c.heading, data).toUpperCase(), H1, 30, W / 2, top, hex(c.primary), 'center', W * 0.8);
  draw(page, merge(c.intro, data), Ital, 15, W / 2, top - 48, hex(c.text), 'center', W * 0.7);
  draw(page, data.learner_name ?? '', H1, 40, W / 2, top - 105, hex(c.text), 'center', W * 0.8);
  page.drawRectangle({ x: W * 0.25, y: top - 118, width: W * 0.5, height: 0.8, color: hex(c.accent) });
  const bodyLines = wrap(merge(c.body, data), Body, 16, W * 0.7);
  bodyLines.slice(0, 3).forEach((l, i) => draw(page, l, Body, 16, W / 2, top - 150 - i * 22, hex(c.text), 'center', W * 0.75));
  // signatures
  const sigY = 120; const sigs = [[c.signatory_name, c.signatory_title], ...(c.signatory2_name ? [[c.signatory2_name, c.signatory2_title ?? '']] : [])];
  sigs.forEach(([n, ti], i) => {
    const x = sigs.length === 1 ? W * 0.3 : i === 0 ? W * 0.25 : W * 0.75;
    page.drawRectangle({ x: x - 90, y: sigY, width: 180, height: 0.8, color: hex(c.text) });
    draw(page, n ?? '', fonts['sans-bold'], 11, x, sigY - 16, hex(c.text), 'center', 200);
    draw(page, ti ?? '', fonts.sans, 9, x, sigY - 30, hex(c.text, '#5E5E5E'), 'center', 200);
  });
  if (c.show_seal) {
    const sx = sigs.length === 1 ? W * 0.72 : W / 2; const sy = sigY + 10;
    page.drawCircle({ x: sx, y: sy, size: 42, color: hex(c.accent) }); page.drawCircle({ x: sx, y: sy, size: 35, borderColor: rgb(1, 1, 1), borderWidth: 1.2 });
    draw(page, 'CERTIFIED', fonts['sans-bold'], 10, sx, sy + 2, rgb(1, 1, 1), 'center', 70);
    draw(page, data.issued_date?.split(' ').slice(-1)[0] ?? '', fonts.sans, 8, sx, sy - 12, rgb(1, 1, 1), 'center', 70);
  }
  draw(page, merge(c.footer, data), fonts.sans, 8.5, W / 2, 48, hex(c.text, '#5E5E5E'), 'center', W * 0.85);
  return doc.save();
}

export const SAMPLE_DATA: MergeData = {
  learner_name: 'Priya Sharma', certification_name: 'Jaguar Land Rover Certified Sales Professional', issued_date: '1 December 2026', expiry_date: '1 December 2028',
  certificate_id: 'A1B2C3D4E5F6', verify_url: 'learn.elevatelms.com/certificate/verify/A1B2C3D4E5F6', org_name: 'JLR India', description: 'Product, process and customer excellence.', job_title: 'Sales Consultant',
};
