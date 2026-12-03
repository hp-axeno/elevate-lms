// Animated explainer: scene definitions. Stored as JSON (module_explainers.definition); rendered to SVG by visuals.ts.
import { z } from 'zod';

const line = z.number().int().min(0).max(3);
export const VisualSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cards'), cards: z.array(z.object({ title: z.string().min(1).max(24), text: z.string().max(100).optional(), line, warn: z.boolean().optional() })).min(2).max(4) }),
  z.object({ kind: z.literal('checklist'), items: z.array(z.object({ text: z.string().min(1).max(44), line })).min(2).max(5) }),
  z.object({ kind: z.literal('flow'), steps: z.array(z.object({ title: z.string().min(1).max(11), text: z.string().max(70).optional(), line, warn: z.boolean().optional() })).min(3).max(5), badge: z.object({ step: z.number().int().min(0).max(4), text: z.string().min(1).max(9) }).optional() }),
  z.object({ kind: z.literal('compare'), left: z.object({ label: z.string().max(14), items: z.array(z.object({ text: z.string().max(56), line })).min(1).max(3) }), right: z.object({ label: z.string().max(14), items: z.array(z.object({ text: z.string().max(56), line })).min(1).max(3) }) }),
  z.object({ kind: z.literal('big'), value: z.string().min(1).max(6), unit: z.string().max(18).optional(), label: z.string().max(110), chips: z.array(z.object({ text: z.string().max(40), line })).max(3).optional() }),
]);
export type Visual = z.infer<typeof VisualSchema>;

export const SceneSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(28),                       // headline, shown in capitals
  source: z.string().min(1).max(60),                      // where in the course source this comes from (page or scene)
  idea: z.string().max(160).default(''),                  // one-line idea (authoring note)
  animation: z.string().max(160).default(''),             // animation idea (authoring note)
  captions: z.array(z.string().min(1)).min(2).max(4),     // 2 to 4 caption lines, read aloud
  visual: VisualSchema,
  placeholder: z.string().max(70).optional(),             // anything the source does not say is a visible placeholder, never invented
});
export type ExplainerScene = z.infer<typeof SceneSchema>;

export const ExplainerSchema = z.object({
  version: z.literal(1), title: z.string().min(1).max(120), language: z.literal('en').default('en'),
  scenes: z.array(SceneSchema).min(6).max(8),
});
export type ExplainerDef = z.infer<typeof ExplainerSchema>;

/** A scene definition plus its rendered SVG (what the player receives). */
export type RenderedScene = ExplainerScene & { svg: string };
export type RenderedDef = Omit<ExplainerDef, 'scenes'> & { scenes: RenderedScene[] };

// ---- caption and timing rules (shared by the player, the server check and the tests)
export const wordCount = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
export const lineDuration = (text: string) => Math.max(2.2, wordCount(text) / 2.7 + 0.5);
export const sceneDuration = (captions: string[]) => captions.reduce((a, c) => a + lineDuration(c), 0) + 1;
export const totalDuration = (def: Pick<ExplainerDef, 'scenes'>) => def.scenes.reduce((a, s) => a + sceneDuration(s.captions), 0);
/** One watched-flag per whole second. */
export const totalSeconds = (def: Pick<ExplainerDef, 'scenes'>) => Math.ceil(totalDuration(def));
export const COMPLETE_AT = 0.9;

/** Progress from the stored watched flags ("0101…"): watched seconds / total seconds. */
export function watchedProgress(flags: string, seconds: number): number {
  if (seconds <= 0) return 0; let n = 0; for (let i = 0; i < Math.min(seconds, flags.length); i++) if (flags.charAt(i) === '1') n++;
  return n / seconds;
}
/** Parse the SCORM suspend data {"v":1,"w":"0101"}; anything else is treated as nothing watched. */
export function parseSuspend(s: string | null | undefined): string {
  try { const j = JSON.parse(s ?? ''); return j && j.v === 1 && typeof j.w === 'string' && /^[01]*$/.test(j.w) ? j.w : ''; } catch { return ''; }
}
