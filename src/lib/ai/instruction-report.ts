// "How your instructions were used": an honest account, shown to the author, of what the course builder did with the settings and the free-text instructions.
// Pure logic, no I/O. Two sources feed it:
//   • checked: facts the code can verify itself (was a Quick overview built, is there a case study, how many questions). These always win.
//   • ai: the AI's own notes about the rest. They are labelled as "reported by the AI" because they cannot be verified, and any note about a topic the code already checked is dropped.

import type { SlotReport } from './templates';

export type InstructionStatus = 'applied' | 'partly' | 'not_done' | 'not_possible' | 'blocked';
export type InstructionNote = { title?: string; instruction: string; status: InstructionStatus; how: string; source: 'ai' | 'checked' };
export type SettingUsed = { label: string; value: string };
export type OverviewFacts = { requested: boolean; built: boolean; scenes?: number; reason?: string };
/** When the course followed a template: which slots were built, checked by the code. Absent for the Standard course and for older reports. */
export type InstructionReport = { version: 1; settings: SettingUsed[]; notes: InstructionNote[]; overview: OverviewFacts; template?: SlotReport };

export const STATUS_LABEL: Record<InstructionStatus, string> = {
  applied: 'Done', partly: 'Partly done', not_done: 'Not done', not_possible: 'Not possible here', blocked: 'Blocked by organisation rules',
};

export type Topic = 'overview' | 'video' | 'case_study' | 'questions' | 'scenes' | 'images';
export type Request = { topic: Topic; instruction: string; count?: number };

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n - 1).trimEnd() + '…'; };

/** The sentence of the instructions that holds the match, so the report can quote what the author wrote. */
const sentenceAround = (text: string, at: number): string => {
  const start = Math.max(text.lastIndexOf('.', at - 1), text.lastIndexOf('\n', at - 1), text.lastIndexOf('!', at - 1), text.lastIndexOf('?', at - 1)) + 1;
  const ends = ['.', '\n', '!', '?'].map((c) => text.indexOf(c, at)).filter((i) => i >= 0);
  return clip(text.slice(start, ends.length ? Math.min(...ends) + 1 : text.length), 140);
};

const RULES: { topic: Topic; re: RegExp }[] = [
  { topic: 'overview', re: /\b(explainer|overview|animated|animation|walk-?through)\b/i },
  { topic: 'video', re: /\bvideos?\b/i },
  { topic: 'case_study', re: /\bcase[- ]stud(y|ies)\b/i },
  { topic: 'questions', re: /\b(\d{1,2})\s*(?:quiz\s+|exam\s+|test\s+)?questions?\b/i },
  { topic: 'scenes', re: /\b(\d{1,2})\s*(?:scenes|slides|screens)\b/i },
  { topic: 'images', re: /\b(images?|pictures?|photos?|illustrations?)\b/i },
];

/** Finds the things the instructions ask for that the code can check. One entry per topic, in the order they appear. */
export function detectRequests(text: string): Request[] {
  const out: Request[] = [];
  for (const { topic, re } of RULES) {
    const m = re.exec(text); if (!m) continue;
    const n = (topic === 'questions' || topic === 'scenes') ? Number(m[1]) : undefined;
    out.push({ topic, instruction: sentenceAround(text, m.index), ...(n ? { count: n } : {}) });
  }
  return out.sort((a, b) => text.indexOf(a.instruction) - text.indexOf(b.instruction));
}

export type Facts = {
  overview: OverviewFacts;
  caseStudyIncluded: boolean;
  questionsMade: number; questionsSetting: number;
  scenesMade: number;
};

/** The short name shown for each kind of request, so the quote of what the author wrote only has to be shown once. */
export const TITLES: Record<Topic, string> = { overview: 'Animated Quick overview', video: 'Video file', case_study: 'Case study', questions: 'Quiz questions', scenes: 'Course length', images: 'Images' };

/** Checks each detected request against what really happened. */
export function checkRequests(reqs: Request[], f: Facts): InstructionNote[] {
  const note = (r: Request, status: InstructionStatus, how: string): InstructionNote => ({ title: TITLES[r.topic], instruction: r.instruction, status, how, source: 'checked' });
  return reqs.map((r): InstructionNote => {
    switch (r.topic) {
      case 'overview':
        return f.overview.built
          ? note(r, 'applied', `A Quick overview was built from the course scenes${f.overview.scenes ? ` (${f.overview.scenes} screens)` : ''}. Open the Overview tab to watch it.`)
          : note(r, 'not_done', f.overview.reason || 'A Quick overview could not be built for this course.');
      case 'video':
        return note(r, 'not_possible', 'This builder makes an animated Quick overview that is read aloud, not a video file.');
      case 'case_study':
        return f.caseStudyIncluded ? note(r, 'applied', 'A case study was added before the recap.') : note(r, 'not_done', 'No case study scenes came out of this generation. Try again, or add one in the editor.');
      case 'questions':
        if (r.count === f.questionsMade) return note(r, 'applied', `The quiz has ${f.questionsMade} questions.`);
        if (r.count !== f.questionsSetting) return note(r, 'partly', `You wrote ${r.count} in the instructions, but the form said ${f.questionsSetting}. The form setting is used, and the quiz has ${f.questionsMade}.`);
        return note(r, 'partly', `${r.count} were asked for, but the quiz has ${f.questionsMade} because some questions could not be checked against the source.`);
      case 'scenes':
        return Math.abs((r.count ?? 0) - f.scenesMade) <= 2 ? note(r, 'applied', `The course has ${f.scenesMade} scenes.`)
          : note(r, 'partly', `The course length follows the Length setting, so it has ${f.scenesMade} scenes, not ${r.count}.`);
      case 'images':
        return note(r, 'not_possible', 'This builder does not create images. You can add images while editing.');
    }
  });
}

/** The topics a free-text note is about, so an AI note about something the code already checked can be dropped. */
const topicsOf = (text: string): Set<Topic> => new Set(detectRequests(text).map((r) => r.topic));

export type AiNote = { instruction: string; status: 'applied' | 'partly' | 'not_done'; how: string };

/** Checked notes first (they win), then the AI's notes about anything else. */
export function mergeNotes(checked: InstructionNote[], ai: AiNote[] | undefined, blocked: string[] = []): InstructionNote[] {
  const covered = new Set(checked.map((n) => n.instruction));
  const coveredTopics = new Set<Topic>(checked.flatMap((n) => [...topicsOf(n.instruction)]));
  const kept = (ai ?? []).filter((n) => {
    if (!n.instruction.trim() || !n.how.trim() || covered.has(clip(n.instruction, 140))) return false;
    for (const t of topicsOf(`${n.instruction}. ${n.how}`)) if (coveredTopics.has(t)) return false;
    return true;
  }).slice(0, 8).map((n): InstructionNote => ({ instruction: clip(n.instruction, 140), status: n.status, how: clip(n.how, 220), source: 'ai' }));
  const blockedNotes = blocked.map((label): InstructionNote => ({ title: label, instruction: label, status: 'blocked', how: 'Your organisation\'s AI rules do not allow this, so the AI was told to leave it out.', source: 'checked' }));
  return [...blockedNotes, ...checked, ...kept];
}

/** Every setting that shaped the course, in plain words. */
export function settingsUsed(o: { template?: string; courseType?: string; tone: string; length?: string; questionCount: number; passMark: number; caseStudy?: boolean; interactive?: boolean; buildOverview?: boolean }, docCount: number, hasInstructions: boolean, blockedCount: number): SettingUsed[] {
  const on = (b: boolean | undefined) => (b === false ? 'Off' : 'On');
  const list: SettingUsed[] = [
    { label: 'Documents', value: String(docCount) },
    ...(o.template ? [{ label: 'Template', value: o.template }] : []),
    { label: 'Course type', value: (o.courseType || 'general').replace(/_/g, ' ') },
    { label: 'Tone', value: o.tone },
    { label: 'Length', value: o.length ?? 'standard' },
    { label: 'Quiz questions', value: String(o.questionCount) },
    { label: 'Pass mark', value: `${o.passMark}%` },
    { label: 'Interactive scenes', value: on(o.interactive) },
    { label: 'Case study', value: on(o.caseStudy) },
    { label: 'Quick overview', value: on(o.buildOverview) },
    { label: 'Your instructions', value: !hasInstructions ? 'None' : blockedCount ? `Used (${blockedCount} blocked)` : 'Used' },
  ];
  return list;
}

/** The sentence added to the AI prompt so it reports on each instruction. Empty when there are no instructions. */
export function notesPrompt(hasInstructions: boolean): string {
  return hasInstructions
    ? 'Also add "instruction_notes" to the JSON: one entry per separate request in the author instructions, as {"instruction":"short quote","status":"applied|partly|not_done","how":"one short honest sentence"}. Say not_done for anything you could not do; never claim something you did not do.'
    : '';
}

export function buildReport(args: { settings: SettingUsed[]; checked: InstructionNote[]; ai?: AiNote[]; blocked?: string[]; overview: OverviewFacts; template?: SlotReport | null }): InstructionReport {
  return { version: 1, settings: args.settings, notes: mergeNotes(args.checked, args.ai, args.blocked), overview: args.overview, ...(args.template ? { template: args.template } : {}) };
}

/** Reads a stored report back from ai_jobs.options; anything malformed is treated as "no report". */
export function readReport(options: unknown): InstructionReport | null {
  const r = (options as { instruction_report?: InstructionReport } | null | undefined)?.instruction_report;
  return r && r.version === 1 && Array.isArray(r.settings) && Array.isArray(r.notes) ? r : null;
}
