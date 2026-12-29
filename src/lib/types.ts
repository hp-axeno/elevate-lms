export type Permission =
  | 'learning.self' | 'content.create' | 'content.approve' | 'content.publish' | 'content.archive' | 'ai.generate'
  | 'assign.content' | 'competitions.create' | 'competitions.manage' | 'community.moderate' | 'reports.view'
  | 'reports.aggregate' | 'reports.export' | 'gamification.manage' | 'announcements.manage' | 'sessions.manage'
  | 'users.manage' | 'hierarchy.manage' | 'roles.manage' | 'branding.manage' | 'connectors.manage'
  | 'workflows.manage' | 'audit.view' | 'settings.manage' | 'templates.manage' | 'ai.guardrails.manage';

export type Profile = {
  id: string; org_id: string; email: string; full_name: string; avatar_url: string | null; job_title: string | null;
  employee_code: string | null; status: 'active' | 'deactivated' | 'invited'; is_super_admin: boolean;
  phone?: string | null; whatsapp_opt_in?: boolean;
  xp: number; level: number; streak_days: number; best_streak: number; last_active_on: string | null;
  preferences: { celebrations?: boolean; sound?: boolean; haptics?: boolean; reduce_motion?: boolean; theme?: 'system' | 'light' | 'dark' };
  created_at: string;
};

export type SceneType = 'title' | 'text' | 'bullets' | 'callout' | 'stat' | 'image' | 'quote' | 'scenario' | 'video' | 'comparison'
  | 'flipcards' | 'accordion' | 'steps' | 'hotspot' | 'knowledge_check' | 'timeline';
export type Scene = {
  id: string; type: SceneType; title?: string; body?: string; bullets?: string[]; image_url?: string; media_url?: string;
  stat?: { value: string; label: string }; columns?: { heading: string; points: string[] }[];
  choices?: { id: string; text: string; feedback: string; best?: boolean }[];
  animation?: 'fade' | 'rise' | 'zoom' | 'slide'; source_ref?: string; layout?: 'center' | 'split' | 'full';
  /** flipcards / accordion / steps / timeline: front→back, heading→detail, step→detail, date→event */
  cards?: { id: string; front: string; back: string }[];
  /** hotspot: markers on an image, x/y in % */
  hotspots?: { id: string; x: number; y: number; label: string; detail: string }[];
  /** knowledge_check / scenario: when true the learner must answer (any answer, right or wrong) before Next unlocks; the feedback explains why */
  required?: boolean;
  /** knowledge_check: a single ungraded question with instant feedback */
  check?: { prompt: string; options: { id: string; text: string; correct?: boolean; feedback?: string }[] };
};

export type QuestionType = 'mcq' | 'multi' | 'true_false' | 'match' | 'ordering' | 'scenario' | 'image' | 'identify';
export type Question = {
  id: string; type: QuestionType; prompt: string; image_url?: string; topic?: string;
  options?: { id: string; text: string; image_url?: string }[];
  left_options?: { id: string; text: string }[]; right_options?: { id: string; text: string }[];
  correct?: unknown; explanation?: string; points?: number; time_sec?: number; source_ref?: string;
};

export type ModuleContent = {
  scenes: Scene[];
  quiz: { pass_mark?: number; time_limit_sec?: number; shuffle?: boolean; questions: Question[] };
  sources?: { ref: string; excerpt: string; location?: string }[];
  /** 'animated': made from the Animated lesson template, so the course page shows the animated lesson first and says so. */
  format?: 'animated';
  /** Imported SCORM package: the course plays in the native SCORM player instead of scenes. */
  scorm?: { package_id: string; version: '1.2' | '2004'; title: string; launch: string; sco_count?: number; file_count?: number };
};

export type QuizResult = {
  passed: boolean; score: number; raw: number; max: number; correct: number; total: number; pass_mark: number;
  xp_earned: number; new_badges: string[]; attempts_left: number | null;
  results: { id: string; correct: boolean; answer: unknown; explanation?: string; source_ref?: string }[];
  profile: { xp: number; level: number; streak_days: number };
};
