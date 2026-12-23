import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildReport, checkRequests, detectRequests, mergeNotes, notesPrompt, readReport, settingsUsed, type Facts } from '@/lib/ai/instruction-report';

const facts = (o: Partial<Facts> = {}): Facts => ({ overview: { requested: true, built: false, reason: 'Only 2 of the course\'s scenes are suitable for a Quick overview, and it needs 4.' }, caseStudyIncluded: true, questionsMade: 10, questionsSetting: 10, scenesMade: 14, ...o });

describe('detectRequests', () => {
  it('finds an explainer-video request as both an overview and a video request', () => {
    const r = detectRequests('Please make explainer videos for each section.');
    expect(r.map((x) => x.topic).sort()).toEqual(['overview', 'video']);
    expect(r[0]!.instruction).toContain('explainer videos');
  });
  it('reads question and scene counts', () => {
    const r = detectRequests('Use 15 quiz questions. Aim for 20 slides.');
    expect(r.find((x) => x.topic === 'questions')?.count).toBe(15);
    expect(r.find((x) => x.topic === 'scenes')?.count).toBe(20);
  });
  it('finds nothing in plain tone instructions', () => { expect(detectRequests('Keep a friendly tone and use short sentences.')).toEqual([]); });
});

describe('checkRequests', () => {
  it('says plainly when the overview was not built, and why', () => {
    const [n] = checkRequests(detectRequests('I want an animated overview'), facts());
    expect(n!.status).toBe('not_done'); expect(n!.how).toContain('Only 2'); expect(n!.source).toBe('checked');
  });
  it('says applied when it was built', () => {
    const [n] = checkRequests(detectRequests('I want an overview'), facts({ overview: { requested: true, built: true, scenes: 6 } }));
    expect(n!.status).toBe('applied'); expect(n!.how).toContain('6 screens');
  });
  it('says a real video is not possible', () => {
    const [n] = checkRequests(detectRequests('add a video'), facts());
    expect(n!.status).toBe('not_possible'); expect(n!.how).toContain('not a video file');
  });
  it('lets the form setting win over a different number in the text', () => {
    const [n] = checkRequests(detectRequests('Write 20 questions'), facts({ questionsMade: 10, questionsSetting: 10 }));
    expect(n!.status).toBe('partly'); expect(n!.how).toContain('form');
  });
  it('checks the case study against the real scenes', () => {
    expect(checkRequests(detectRequests('include a case study'), facts({ caseStudyIncluded: false }))[0]!.status).toBe('not_done');
    expect(checkRequests(detectRequests('include a case study'), facts())[0]!.status).toBe('applied');
  });
});

describe('mergeNotes', () => {
  const checked = checkRequests(detectRequests('I want an overview'), facts());
  it('drops an AI note about something the code already checked, so the code wins', () => {
    const m = mergeNotes(checked, [{ instruction: 'Add an animated overview', status: 'applied', how: 'Done.' }, { instruction: 'Use British spelling', status: 'applied', how: 'Spelling is UK English.' }]);
    expect(m.map((n) => n.instruction)).toEqual([checked[0]!.instruction, 'Use British spelling']);
    expect(m[1]!.source).toBe('ai');
  });
  it('puts blocked rules first and caps the AI notes', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ instruction: `Point ${i}`, status: 'applied' as const, how: 'ok' }));
    const m = mergeNotes([], many, ['Pricing']);
    expect(m[0]!.status).toBe('blocked'); expect(m.length).toBe(9);
  });
  it('copes with no AI notes', () => { expect(mergeNotes([], undefined)).toEqual([]); });
});

describe('settings and storage', () => {
  it('lists the settings in plain words', () => {
    const s = settingsUsed({ tone: 'friendly', questionCount: 10, passMark: 80, length: 'short', caseStudy: false }, 2, true, 1);
    expect(Object.fromEntries(s.map((x) => [x.label, x.value]))).toMatchObject({ Documents: '2', Length: 'short', 'Case study': 'Off', 'Quick overview': 'On', 'Your instructions': 'Used (1 blocked)' });
  });
  it('round-trips through the stored options and ignores junk', () => {
    const rep = buildReport({ settings: [], checked: [], overview: { requested: false, built: true } });
    expect(readReport({ instruction_report: rep })).toEqual(rep);
    expect(readReport({ instruction_report: { version: 9 } })).toBeNull(); expect(readReport(null)).toBeNull();
  });
  it('only asks the AI for notes when there are instructions', () => { expect(notesPrompt(false)).toBe(''); expect(notesPrompt(true)).toContain('instruction_notes'); });
});

describe('wiring', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('records the overview outcome and saves the report in the job options', () => {
    const job = read('src/lib/ai/job.ts');
    expect(job).toContain('suitableSceneCount'); expect(job).toContain('instruction_report: instructionReport');
  });
  it('passes the switch and the blocked rules from the route', () => {
    const route = read('src/app/api/ai/generate/route.ts');
    expect(route).toContain("form.get('buildOverview')"); expect(route).toContain('blockedRules');
  });
  it('shows the report on the Draft ready card and on the draft page', () => {
    expect(read('src/app/(app)/studio/ai/ai-builder.tsx')).toContain('InstructionReportCard');
    expect(read('src/app/(app)/studio/modules/[id]/editor.tsx')).toContain('DraftChecks');
  });
  it('never uses the old word in the visible report', () => {
    expect(read('src/components/instruction-report.tsx')).not.toMatch(/explainer/i);
  });
});

describe('titles and grouping', () => {
  it('gives each checked note a short title so the quote is shown once', () => {
    const notes = checkRequests(detectRequests('course should have explainer videos in b/w'), facts());
    expect(notes.map((n) => n.title).sort()).toEqual(['Animated Quick overview', 'Video file']);
    expect(new Set(notes.map((n) => n.instruction)).size).toBe(1);
  });
});

describe('saving the report', () => {
  const job = readFileSync('src/lib/ai/job.ts', 'utf8');
  it('marks the job done first, checks that write, and saves the report separately with its error handled', () => {
    expect(job).toMatch(/const \{ error: de \} = await db\.from\('ai_jobs'\)\.update\(\{ status: 'done'/);
    expect(job).toMatch(/if \(de\) throw/);
    expect(job).toMatch(/const \{ error: re \} = await db\.from\('ai_jobs'\)\.update\(\{ options: \{ \.\.\.jobOptions, instruction_report/);
    expect(job).toMatch(/if \(re\) console\.error/);
    expect(job.indexOf("status: 'done'")).toBeLessThan(job.indexOf('instruction_report: instructionReport }'));
  });
});
