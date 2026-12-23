// What kind of course the author wants. Each type adds one plain-language steer to the AI prompt; "general" adds none.
// Pure logic. The tone is free text from the author, so it is cleaned before it goes anywhere near a prompt.

export const COURSE_TYPES = [
  { key: 'general', label: 'General training', hint: '' },
  { key: 'compliance', label: 'Compliance and policy', hint: 'Make clear what is required, what is forbidden and why it matters, keeping the source wording close. Use scenarios that test judgement.' },
  { key: 'product', label: 'Product knowledge', hint: 'Focus on what the product is, who it is for, its main features and how it differs from alternatives, using only facts from the source.' },
  { key: 'onboarding', label: 'Onboarding for new joiners', hint: 'Welcome the learner, say what to do first, and keep each scene short and encouraging.' },
  { key: 'process', label: 'Process and how-to', hint: 'Put the process in order as clear steps, with a checklist at the end and common mistakes to avoid.' },
  { key: 'safety', label: 'Health and safety', hint: 'Cover the hazards, the precautions and exactly what to do in an emergency. Be direct and unambiguous.' },
  { key: 'soft_skills', label: 'Customer and soft skills', hint: 'Use realistic conversations and show good and poor responses side by side.' },
  { key: 'sales', label: 'Sales enablement', hint: 'Focus on customer needs, key selling points and how to handle common questions, using only facts from the source.' },
] as const;
export type CourseType = (typeof COURSE_TYPES)[number]['key'];

export const isCourseType = (v: unknown): v is CourseType => COURSE_TYPES.some((t) => t.key === v);
/** The prompt line for a course type, or an empty string for "general" and for anything unknown. */
export const courseTypeHint = (v: unknown): string => (isCourseType(v) ? COURSE_TYPES.find((t) => t.key === v)!.hint : '');

export const TONE_PRESETS = ['professional', 'energetic', 'concise'] as const;
export const TONE_MAX = 60;
/** A tone typed by the author: one short line of plain text. Anything empty falls back to "professional". */
export function cleanTone(input: unknown): string {
  const t = String(input ?? '').replace(/[\u0000-\u001f\u007f<>{}`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TONE_MAX).trim();
  return t || 'professional';
}
