// Generated course covers: a gradient and a pattern picked from the course's title and topic. The same course always gets the same cover.
// Colours are the tenant's own tokens (as CSS variables), so every brand stays on palette and dark mode follows automatically.
export type CoverShape = 'rings' | 'dots' | 'stripes' | 'waves' | 'blocks';
export type Cover = { background: string; base: string; shape: CoverShape; hue: number };

// One tenant colour per cover, shaded from itself to a lighter version: clean on every brand, and more variety than the dark base colours alone.
const BASES = ['game-1', 'accent', 'success', 'bronze', 'game-2', 'info'];
const SHAPES: CoverShape[] = ['rings', 'dots', 'stripes', 'waves', 'blocks'];
const ANGLES = [120, 135, 150, 160, 200, 225];

/** Small stable string hash (FNV-1a). */
export function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** The same topic keeps the same colours, so a catalogue's courses look related; the title changes the pattern and angle. */
export function coverFor(title: string, topic?: string | null): Cover {
  const t = (topic ?? '').trim().toLowerCase(); const seed = (title ?? '').trim().toLowerCase();
  const h1 = hash(t || seed), h2 = hash(seed + '|' + t);
  const x = BASES[h1 % BASES.length]!; const angle = ANGLES[h2 % ANGLES.length]!;
  const base = `rgb(var(--c-${x}))`;
  // `base` is the plain-colour fallback for a browser without color-mix
  return { background: `linear-gradient(${angle}deg, ${base}, color-mix(in srgb, ${base} 68%, white))`, base, shape: SHAPES[(h2 >>> 3) % SHAPES.length]!, hue: h1 % 360 };
}
