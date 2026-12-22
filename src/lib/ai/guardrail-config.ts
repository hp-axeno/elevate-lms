// A brand's AI settings: its voice and its guardrails. Pure logic, no database, so the Admin screen, the server and the tests all share it.
// Stored as two JSON columns in org_ai_settings. Reading is forgiving (anything unreadable falls back to the defaults);
// saving is strict (the form validates with these same rules first).
import { z } from 'zod';

export const LANGUAGES = [
  { value: 'en-GB', label: 'English (UK spelling)' },
  { value: 'en-US', label: 'English (US spelling)' },
  { value: 'en-IN', label: 'English (India)' },
] as const;

export const LIMITS = { voiceChars: 1000, audienceChars: 200, examples: 5, exampleChars: 300, wording: 50, wordChars: 80, listItems: 200, itemChars: 80, disclaimers: 10, disclaimerChars: 400, contacts: 100, contactChars: 120, promptMin: 200, promptMax: 4000 } as const;

const text = (max: number) => z.string().trim().max(max);
const list = (items: number, chars: number) => z.array(text(chars).min(1)).max(items);

export const BrandVoiceSchema = z.object({
  description: text(LIMITS.voiceChars).default(''),                 // e.g. "confident, warm, plain words"
  audience: text(LIMITS.audienceChars).default(''),                 // default audience when an author leaves it empty
  language: z.enum(['en-GB', 'en-US', 'en-IN']).default('en-GB'),
  exampleSentences: z.array(text(LIMITS.exampleChars).min(1)).max(LIMITS.examples).default([]),
  preferredWording: z.array(z.object({ avoid: text(LIMITS.wordChars).min(1), use: text(LIMITS.wordChars).min(1) })).max(LIMITS.wording).default([]),
});
export type BrandVoice = z.infer<typeof BrandVoiceSchema>;

export const GuardrailsSchema = z.object({
  /** guided: the AI may add general knowledge (flagged as such); strict: only what is in the uploaded documents. */
  sourceMode: z.enum(['guided', 'strict']).default('guided'),
  allowedTopics: list(LIMITS.listItems, LIMITS.itemChars).default([]),
  forbiddenTopics: list(LIMITS.listItems, LIMITS.itemChars).default([]),
  bannedPhrases: list(LIMITS.listItems, LIMITS.itemChars).default([]),
  competitors: list(LIMITS.listItems, LIMITS.itemChars).default([]),
  requiredDisclaimers: z.array(text(LIMITS.disclaimerChars).min(1)).max(LIMITS.disclaimers).default([]),
  noPricing: z.boolean().default(false),
  noGuarantees: z.boolean().default(false),
  noLegalOrMedicalAdvice: z.boolean().default(false),
  /** Contact details that are fine to appear (a company domain, a helpline); anything else that looks like personal data blocks generation. */
  allowedContacts: list(LIMITS.contacts, LIMITS.contactChars).default([]),
  authorPromptsAllowed: z.boolean().default(true),
  maxPromptChars: z.number().int().min(LIMITS.promptMin).max(LIMITS.promptMax).default(1500),
});
export type Guardrails = z.infer<typeof GuardrailsSchema>;

export type AiSettings = { brandVoice: BrandVoice; guardrails: Guardrails };

export function defaultAiSettings(): AiSettings {
  return { brandVoice: BrandVoiceSchema.parse({}), guardrails: GuardrailsSchema.parse({}) };
}

/** Read what the database holds. Each half falls back to its defaults on its own if it cannot be read, so one bad value never hides the other. */
export function parseAiSettings(raw: { brand_voice?: unknown; guardrails?: unknown } | null | undefined): AiSettings {
  const voice = BrandVoiceSchema.safeParse(raw?.brand_voice ?? {});
  const rules = GuardrailsSchema.safeParse(raw?.guardrails ?? {});
  const d = defaultAiSettings();
  return { brandVoice: voice.success ? voice.data : d.brandVoice, guardrails: rules.success ? rules.data : d.guardrails };
}

/** Turn what an admin typed (one item per line) into a clean list: trimmed, no blanks, no repeats (ignoring capitals), capped. */
export function linesToList(input: string, max: number = LIMITS.listItems): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const line of input.split(/\r?\n/)) {
    const t = line.trim(); if (!t) continue;
    const k = t.toLowerCase(); if (seen.has(k)) continue;
    seen.add(k); out.push(t); if (out.length >= max) break;
  }
  return out;
}
export const listToLines = (items: readonly string[]): string => items.join('\n');

/** "avoid => use" lines to pairs. A line without the arrow is reported back so the admin can fix it. */
export function parseWording(input: string): { pairs: { avoid: string; use: string }[]; badLines: string[] } {
  const pairs: { avoid: string; use: string }[] = []; const badLines: string[] = [];
  for (const line of input.split(/\r?\n/)) {
    const t = line.trim(); if (!t) continue;
    const [a, ...rest] = t.split('=>'); const avoid = (a ?? '').trim(); const use = rest.join('=>').trim();
    if (avoid && use) pairs.push({ avoid, use }); else badLines.push(t);
  }
  return { pairs: pairs.slice(0, LIMITS.wording), badLines };
}
export const wordingToLines = (pairs: readonly { avoid: string; use: string }[]): string => pairs.map((p) => `${p.avoid} => ${p.use}`).join('\n');

/** Check the whole form before saving. Returns the clean settings, or one plain-language reason per problem. */
export function validateAiSettings(input: AiSettings): { ok: true; value: AiSettings } | { ok: false; errors: string[] } {
  const v = BrandVoiceSchema.safeParse(input.brandVoice); const g = GuardrailsSchema.safeParse(input.guardrails);
  if (v.success && g.success) return { ok: true, value: { brandVoice: v.data, guardrails: g.data } };
  const errors = [...(v.success ? [] : v.error.issues), ...(g.success ? [] : g.error.issues)].slice(0, 4).map((i) => `${i.path.join('.') || 'settings'}: ${i.message}`);
  return { ok: false, errors };
}
