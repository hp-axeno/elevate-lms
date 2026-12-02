// Shape of the WYSIWYG-designed templates (Admin > Gamification > Template designer).
export type QuizTemplate = {
  theme: { background: 'gradient' | 'solid' | 'brand'; from: string; to: string; text: string; card: 'glass' | 'solid'; accent: string };
  timer: { enabled: boolean; per_question_sec: number; style: 'ring' | 'bar' };
  combo: { enabled: boolean; step: number; max: number; label: string };
  feedback: { instant: boolean; show_explanation: boolean; correct_anim: 'pulse' | 'pop' | 'none'; wrong_anim: 'shake' | 'none' };
  layout: { option_style: 'tiles' | 'list'; show_progress: boolean; show_points_popup: boolean; intro_title: string; intro_subtitle: string };
  celebration: { confetti: boolean; colors: string[]; pass_message: string; fail_message: string };
};

export const DEFAULT_QUIZ_TEMPLATE: QuizTemplate = {
  theme: { background: 'gradient', from: '#0F1B26', to: '#27455C', text: '#FFFFFF', card: 'glass', accent: '#7FB8E3' },
  timer: { enabled: true, per_question_sec: 30, style: 'ring' },
  combo: { enabled: true, step: 0.5, max: 3, label: 'Combo' },
  feedback: { instant: true, show_explanation: true, correct_anim: 'pop', wrong_anim: 'shake' },
  layout: { option_style: 'tiles', show_progress: true, show_points_popup: true, intro_title: 'Knowledge check', intro_subtitle: 'Answer fast. Streaks multiply your points.' },
  celebration: { confetti: true, colors: ['#C9A227', '#7FB8E3', '#FFFFFF', '#E7E2DB'], pass_message: 'Outstanding. Module complete!', fail_message: 'So close. Review the highlights and try again.' },
};

export type CelebrationTemplate = { confetti_count: number; duration_ms: number; colors: string[]; badge_glow: string; sound: boolean };
export const DEFAULT_CELEBRATION_TEMPLATE: CelebrationTemplate = { confetti_count: 140, duration_ms: 2600, colors: ['#C9A227', '#27455C', '#7FB8E3', '#E7E2DB'], badge_glow: '#C9A227', sound: false };

export function mergeQuizTemplate(t?: Partial<QuizTemplate> | null): QuizTemplate {
  const d = DEFAULT_QUIZ_TEMPLATE; if (!t) return d;
  return { theme: { ...d.theme, ...t.theme }, timer: { ...d.timer, ...t.timer }, combo: { ...d.combo, ...t.combo }, feedback: { ...d.feedback, ...t.feedback },
    layout: { ...d.layout, ...t.layout }, celebration: { ...d.celebration, ...t.celebration } };
}
