// Scene visuals as SVG (viewBox 800x450): dark gradient, headline top-left (capitals, wide tracking), scene number "03 / 07",
// source line bottom-left, flat line drawings (3-4 px rounded strokes), one highlight colour per scene and a second colour only for warnings.
// Every animated element carries data-l (caption line it follows), data-o (offset in s), data-d (duration, default 0.6) and a kind class
// fx-fade | fx-pop | fx-draw. Layout boxes of every text line are returned so the tests can check margins and overlaps.
import type { ExplainerDef, ExplainerScene, RenderedDef, Visual } from './types';

export const W = 800, H = 450, SAFE = { x0: 40, x1: 760, y0: 88, y1: 396 };
export const HIGHLIGHTS = ['#7FB8E3', '#4FBF86', '#D9A520', '#9EC4DE', '#B7C6D4'];   // brand dark-mode palette
export const WARN = '#EE6B5E', INK = '#FFFFFF', MUTED = '#B8C2CC';
export type Box = { x: number; y: number; w: number; h: number; text: string };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cw = (size: number, kind: 'n' | 'b' | 'u' = 'n') => size * (kind === 'u' ? 0.74 : kind === 'b' ? 0.62 : 0.58);       // conservative average glyph width
export function wrap(text: string, maxW: number, size: number, kind: 'n' | 'b' = 'n'): string[] {
  const per = Math.max(4, Math.floor(maxW / cw(size, kind))); const out: string[] = []; let cur = '';
  for (const w of text.split(/\s+/)) { const next = cur ? cur + ' ' + w : w; if (next.length > per && cur) { out.push(cur); cur = w; } else cur = next; }
  if (cur) out.push(cur); return out;
}

class Canvas {
  parts: string[] = []; boxes: Box[] = []; lines: number; hc: string;
  constructor(hc: string, count: number) { this.hc = hc; this.lines = count; }
  fx(kind: 'fade' | 'pop' | 'draw', l: number, o: number, inner: string, d = 0.6) { this.parts.push(`<g class="fx fx-${kind}" data-l="${Math.min(l, this.lines - 1)}" data-o="${o}" data-d="${d}">${inner}</g>`); }
  text(x: number, y: number, s: string, size: number, o: { fill?: string; weight?: number; anchor?: 'start' | 'middle' | 'end'; kind?: 'n' | 'b' | 'u'; spacing?: number } = {}) {
    const w = s.length * (cw(size, o.kind ?? (o.weight && o.weight >= 600 ? 'b' : 'n')) + (o.spacing ?? 0)); const x0 = o.anchor === 'middle' ? x - w / 2 : o.anchor === 'end' ? x - w : x;
    this.boxes.push({ x: x0, y: y - size, w, h: size * 1.25, text: s });
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${o.fill ?? INK}" font-weight="${o.weight ?? 400}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}>${esc(s)}</text>`;
  }
  para(x: number, y: number, s: string, maxW: number, size: number, o: { fill?: string; weight?: number; maxLines?: number; lh?: number } = {}) {
    const lines = wrap(s, maxW, size, o.weight && o.weight >= 600 ? 'b' : 'n'); const lh = o.lh ?? Math.round(size * 1.3);
    return lines.slice(0, o.maxLines ?? 6).map((ln, i) => this.text(x, y + i * lh, ln, size, o)).join('') + ((lines.length > (o.maxLines ?? 6)) ? '<!--clipped-->' : '');
  }
}
const stroke = (c: string, w = 3) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const card = (x: number, y: number, w: number, h: number, c = 'rgba(255,255,255,.28)') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="rgba(255,255,255,.06)" stroke="${c}" stroke-width="2"/>`;
const check = (cx: number, cy: number, c: string) => `<circle cx="${cx}" cy="${cy}" r="17" ${stroke(c)}/><path d="M${cx - 7} ${cy + 1} l5 6 l10 -12" ${stroke(c, 4)} pathLength="1" class="fx-path"/>`;
const cross = (cx: number, cy: number, c: string) => `<circle cx="${cx}" cy="${cy}" r="17" ${stroke(c)}/><path d="M${cx - 7} ${cy - 7} l14 14 M${cx + 7} ${cy - 7} l-14 14" ${stroke(c, 4)}/>`;

function drawVisual(c: Canvas, v: Visual, hc: string) {
  if (v.kind === 'cards') {
    const n = v.cards.length; const grid = n === 4;
    const w = grid ? 350 : (720 - (n - 1) * 20) / n; const h = grid ? 128 : 252;
    v.cards.forEach((cd, i) => {
      const x = SAFE.x0 + (grid ? (i % 2) * 370 : i * (w + 20)); const y = grid ? 100 + Math.floor(i / 2) * 148 : 108; const col = cd.warn ? WARN : hc;
      let inner = card(x, y, w, h, col) + `<circle cx="${x + 30}" cy="${grid ? y + h / 2 : y + 36}" r="17" ${stroke(col)}/>` + c.text(x + 30, (grid ? y + h / 2 : y + 36) + 6, String(i + 1), 17, { fill: col, weight: 600, anchor: 'middle' });
      if (grid) inner += c.para(x + 62, y + 38, cd.title, w - 82, 19, { weight: 600, maxLines: 2, lh: 23 }) + (cd.text ? c.para(x + 62, y + 38 + (wrap(cd.title, w - 82, 19, 'b').length > 1 ? 46 : 24), cd.text, w - 82, 14, { fill: MUTED, maxLines: 3, lh: 18 }) : '');
      else inner += c.para(x + 22, y + 92, cd.title, w - 44, 20, { weight: 600, maxLines: 2, lh: 24 }) + (cd.text ? c.para(x + 22, y + 92 + (wrap(cd.title, w - 44, 20, 'b').length > 1 ? 54 : 30), cd.text, w - 44, 15, { fill: MUTED, maxLines: 5, lh: 20 }) : '');
      c.fx('pop', cd.line, i * 0.12, inner);
    });
  } else if (v.kind === 'checklist') {
    v.items.forEach((it, i) => { const y = 120 + i * 58; c.fx('fade', it.line, (i % 2) * 0.35, check(62, y, hc) + c.text(100, y + 8, it.text, 24)); });
  } else if (v.kind === 'flow') {
    const n = v.steps.length; const g = 32; const w = (720 - (n - 1) * g) / n;
    v.steps.forEach((s, i) => {
      const x = SAFE.x0 + i * (w + g); const col = s.warn ? WARN : hc;
      let inner = card(x, 132, w, 86, col) + c.text(x + 12, 156, `STEP ${i + 1}`, 12, { fill: MUTED, kind: 'u', spacing: 1.5 }) + c.text(x + 12, 192, s.title, 18, { weight: 600 });
      if (s.text) inner += c.para(x, 248, s.text, w, 14, { fill: MUTED, maxLines: 5, lh: 18 });
      c.fx('fade', s.line, 0, inner);
      if (v.badge && v.badge.step === i) c.fx('pop', s.line, 0.3, `<rect x="${x}" y="98" width="${w}" height="26" rx="13" fill="${hc}"/>` + c.text(x + w / 2, 116, v.badge.text.toUpperCase(), 13, { fill: '#0F1A22', weight: 700, anchor: 'middle', kind: 'u' }));
      if (i < n - 1) { const a = x + w + 4, b = x + w + g - 4; c.fx('draw', v.steps[i + 1]!.line, 0, `<path d="M${a} 175 L${b} 175 M${b - 8} 167 L${b} 175 L${b - 8} 183" ${stroke(hc)}/>`, 0.5); }
    });
  } else if (v.kind === 'compare') {
    ([['L', v.left, hc, true], ['R', v.right, WARN, false]] as const).forEach(([, side, col, good], si) => {
      const x = SAFE.x0 + si * 370; const w = 350;
      c.fx('fade', side.items[0]!.line, 0, `<rect x="${x}" y="100" width="${w}" height="40" rx="6" fill="none" stroke="${col}" stroke-width="3"/>` + c.text(x + w / 2, 128, side.label.toUpperCase(), 18, { fill: col, weight: 600, anchor: 'middle', kind: 'u', spacing: 2 }));
      side.items.forEach((it, i) => { const y = 176 + i * 72; c.fx('fade', it.line, i * 0.25, (good ? check(x + 28, y, col) : cross(x + 28, y, col)) + c.para(x + 62, y - 2, it.text, w - 80, 17, { maxLines: 2, lh: 22 })); });
    });
  } else if (v.kind === 'big') {
    const vw = v.value.length * 140 * 0.6;
    c.fx('pop', 0, 0, c.text(SAFE.x0, 238, v.value, 140, { fill: hc, weight: 300 }) + (v.unit ? c.text(SAFE.x0 + vw + 16, 238, v.unit, 38, { weight: 500 }) : ''));
    c.fx('draw', 0, 0.3, `<path d="M${SAFE.x0} 258 L${SAFE.x0 + 160} 258" ${stroke(hc, 4)}/>`);
    c.fx('fade', 1, 0, c.para(SAFE.x0, 296, v.label, 700, 22, { maxLines: 2, lh: 28 }));
    (v.chips ?? []).forEach((ch, i) => { const w = (720 - ((v.chips!.length - 1) * 20)) / v.chips!.length; const x = SAFE.x0 + i * (w + 20);
      c.fx('fade', ch.line, 0, card(x, 336, w, 52, hc) + c.para(x + 14, 358, ch.text, w - 28, 15, { maxLines: 2, lh: 18 })); });
  }
}

export function renderScene(def: Pick<ExplainerDef, 'scenes'>, index: number): { svg: string; boxes: Box[] } {
  const s: ExplainerScene = def.scenes[index]!; const hc = HIGHLIGHTS[index % HIGHLIGHTS.length]!; const c = new Canvas(hc, s.captions.length);
  const head = c.text(SAFE.x0, 58, s.title.toUpperCase(), 22, { weight: 500, kind: 'u', spacing: 3 });
  const num = c.text(SAFE.x1, 58, `${String(index + 1).padStart(2, '0')} / ${String(def.scenes.length).padStart(2, '0')}`, 16, { fill: MUTED, anchor: 'end' });
  const src = c.text(SAFE.x0, 424, `SOURCE · ${s.source}`, 13, { fill: MUTED, kind: 'u', spacing: 1 });
  drawVisual(c, s.visual, hc);
  // The dashed placeholder chip sits on its own row ABOVE the source line (rows: content to y 396, chip 372 to 396, source line 411 to 427). Its whole outline is
  // recorded as the layout box (not just its text), so the layout audit sees any overlap with the source line or with other text.
  const ph = s.placeholder ? `<g>${(() => { const w = s.placeholder!.length * cw(13) + 24; const x = SAFE.x1 - w; const t = c.text(x + 12, 388, s.placeholder!, 13, { fill: MUTED }); const b = c.boxes[c.boxes.length - 1]!; b.x = x; b.y = 372; b.w = w; b.h = 24; return `<rect x="${x}" y="372" width="${w}" height="24" rx="12" fill="none" stroke="${MUTED}" stroke-width="2" stroke-dasharray="5 4"/>${t}`; })()}</g>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(s.title)}. ${esc(s.idea || s.captions[0]!)}" font-family="'Hanken Grotesk', system-ui, 'Segoe UI', Roboto, sans-serif">`
    + `<defs><linearGradient id="g${index}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0F1A22"/><stop offset="1" stop-color="#1D3345"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#g${index})"/><circle cx="700" cy="400" r="170" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="2"/>`
    + `<g font-family="'Jost', system-ui, 'Segoe UI', Roboto, sans-serif">${head}</g>${num}${c.parts.join('')}${ph}${src}</svg>`;
  return { svg, boxes: c.boxes };
}
export const renderDefinition = (def: ExplainerDef): RenderedDef => ({ ...def, scenes: def.scenes.map((s, i) => ({ ...s, svg: renderScene(def, i).svg })) });

/** Layout audit used by the tests: every text line inside the safe margins, no two text lines overlapping. */
export function auditLayout(def: Pick<ExplainerDef, 'scenes'>): string[] {
  const problems: string[] = [];
  def.scenes.forEach((s, i) => {
    const { boxes, svg } = renderScene(def, i);
    if (svg.includes('<!--clipped-->')) problems.push(`scene ${i + 1}: text was clipped (too long for its box)`);
    boxes.forEach((b) => { if (b.x < SAFE.x0 - 1 || b.x + b.w > SAFE.x1 + 1 || b.y < 36 || b.y + b.h > 432) problems.push(`scene ${i + 1}: "${b.text}" leaves the safe area`); });
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      const p = boxes[a]!, q = boxes[b]!; const ov = p.x < q.x + q.w - 2 && q.x < p.x + p.w - 2 && p.y + 3 < q.y + q.h - 3 && q.y + 3 < p.y + p.h - 3;
      if (ov) problems.push(`scene ${i + 1}: "${p.text}" overlaps "${q.text}"`);
    }
  });
  return problems;
}
