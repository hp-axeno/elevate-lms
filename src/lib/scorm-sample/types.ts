// A scroll-style, animated SCORM 1.2 sample course. Everything the runtime shows comes from a CourseDef (plain data), so other topics can be made by writing a new definition.
export type Cover = { seed: string };
export type Block =
  | { t: 'hero'; eyebrow?: string; title: string; text: string; cover: Cover; imageSlot?: string }
  | { t: 'text'; heading?: string; body: string[] }
  | { t: 'list'; heading?: string; items: string[] }
  | { t: 'flip'; heading: string; hint?: string; cards: { front: string; back: string }[] }
  | { t: 'accordion'; heading: string; items: { q: string; a: string }[] }
  | { t: 'steps'; heading: string; items: { title: string; body: string }[] }
  | { t: 'scenario'; heading: string; story: string; options: { text: string; correct: boolean; feedback: string }[] }
  | { t: 'check'; heading?: string; question: string; options: { text: string; correct: boolean }[]; explain: string }
  | { t: 'callout'; text: string; label?: string };
export type Lesson = { id: string; title: string; blocks: Block[] };
export type Question = { id: string; prompt: string; kind: 'single' | 'multi'; options: string[]; correct: number[]; explain: string };
export type CourseDef = { id: string; title: string; language: string; passMark: number; minutes: number; note?: string; lessons: Lesson[]; quiz: Question[] };
/** What the generator needs from a tenant's branding: hex colours and a font stack. */
export type Look = { primary: string; accent: string; bg: string; surface: string; surfaceAlt: string; text: string; muted: string; border: string; success: string; danger: string; font: string };
