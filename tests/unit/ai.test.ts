import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extract, detectKind, sectionize } from '@/lib/ai/extract';
import { generateCourse, parseJsonLoose } from '@/lib/ai/generate';

const fx = (f: string) => new Uint8Array(readFileSync(`tests/fixtures/${f}`));

describe('document extraction', () => {
  it('reads Word documents with headings', async () => {
    const d = await extract('handover-guide.docx', fx('handover-guide.docx'));
    expect(d.kind).toBe('docx'); expect(d.title).toBe('Client Handover Excellence Guide'); expect(d.sections.length).toBeGreaterThanOrEqual(2);
    expect(d.sections.map((s) => s.text).join(' ')).toMatch(/within 7 days of delivery/);
  });
  it('reads PowerPoint slides in order with titles', async () => {
    const d = await extract('powertrains.pptx', fx('powertrains.pptx'));
    expect(d.title).toBe('Electrified Powertrains Explained');
    expect(d.sections.map((s) => s.location)).toEqual(['Slide 1', 'Slide 2', 'Slide 3', 'Slide 4']);
    expect(d.sections[2]!.text).toMatch(/plugged in/);
  });
  it('reads PDFs page by page', async () => {
    const d = await extract('data-privacy.pdf', fx('data-privacy.pdf'));
    expect(d.kind).toBe('pdf'); expect(d.sections[0]!.location).toBe('Page 1');
    expect(d.sections.map((s) => s.text).join(' ')).toMatch(/personal messaging apps/);
  });
  it('rejects spoofed and unsupported files', () => {
    expect(() => detectKind('evil.pdf', new TextEncoder().encode('not a pdf'))).toThrow(/valid PDF/);
    expect(() => detectKind('virus.exe', new Uint8Array([77, 90]))).toThrow(/Unsupported/);
  });
  it('sectionizes plain text by headings', () => {
    const s = sectionize('Intro\n\nThis is a reasonably long paragraph about something important for learners to know well.\n\nSecond Topic\n\nAnother long paragraph that explains the second topic in enough detail to be a section.', () => 'x');
    expect(s.length).toBeGreaterThanOrEqual(1);
  });
});

describe('course generation (offline engine)', () => {
  it('produces scenes, a grounded quiz with valid keys and source refs', async () => {
    const d = await extract('handover-guide.docx', fx('handover-guide.docx'));
    const c = await generateCourse(d.title, d.sections, { questionCount: 5, passMark: 70, tone: 'professional' }, { kind: 'offline' });
    expect(c.provider).toBe('offline');
    expect(c.content.scenes[0]!.type).toBe('title');
    expect(c.content.scenes.some((s) => s.type === 'scenario')).toBe(true);
    expect(c.content.quiz.questions.length).toBeGreaterThanOrEqual(3);
    const refs = new Set(d.sections.map((s) => s.ref));
    for (const q of c.content.quiz.questions) {
      if (q.type === 'match') { const r = q.right_options!.map((o) => o.id); expect(Object.values(q.correct as Record<string, string>).every((x) => r.includes(x))).toBe(true); continue; }
      const ids = q.options!.map((o) => o.id);
      expect((q.correct as string[]).every((x) => ids.includes(x))).toBe(true);
      expect(refs.has(q.source_ref!)).toBe(true);
    }
    expect(c.content.sources!.length).toBe(d.sections.length);
  });
  it('builds a long, interactive course with every question format', async () => {
    const d = await extract('handover-guide.docx', fx('handover-guide.docx'));
    const c = await generateCourse(d.title, d.sections, { questionCount: 12, passMark: 70, tone: 'professional', length: 'long', interactive: true, formats: ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'] }, { kind: 'offline' });
    expect(c.content.scenes.length).toBeGreaterThanOrEqual(10);
    const types = new Set(c.content.scenes.map((s) => s.type));
    expect(['flipcards', 'accordion', 'knowledge_check', 'steps'].filter((t) => types.has(t as never)).length).toBeGreaterThanOrEqual(2);
    expect(c.content.quiz.questions.length).toBe(12);
    expect(new Set(c.content.quiz.questions.map((q) => q.type)).size).toBeGreaterThanOrEqual(4);
    for (const s of c.content.scenes) if (s.type === 'knowledge_check') expect(s.check!.options.filter((o) => o.correct).length).toBe(1);
  });
  it('falls back to offline when the AI provider fails', async () => {
    const d = await extract('powertrains.pptx', fx('powertrains.pptx'));
    const c = await generateCourse(d.title, d.sections, { questionCount: 3, passMark: 70, tone: 'concise' }, { kind: 'openai', apiKey: 'invalid', baseUrl: 'https://127.0.0.1:9' });
    expect(c.provider).toBe('offline'); expect(c.content.quiz.questions.length).toBeGreaterThan(0);
  });
  it('parses JSON wrapped in prose', () => { expect(parseJsonLoose('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 }); });
});
