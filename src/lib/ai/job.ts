import 'server-only';
import { supabaseAdmin } from '../supabase/server';
import { extract } from './extract';
import { mergeDocs, sourceLabel, type NamedDoc } from './merge';
import { generateCourse, type GenOptions } from './generate';
import { resolveProvider } from './provider';
import { buildSystem, hasPersonalData, scanCourse, type GuardrailReport } from './guardrails';
import { loadAiSettings, recordBreach } from './guardrail-server';
import { scanPiiIn, summarisePii } from './pii';
import { breachMessageForAuthor } from './breach';
import { buildOverviewFromCourse, suitableSceneCount, MIN_CONTENT_SCENES } from '../explainer/from-course';
import { buildReport, checkRequests, detectRequests, settingsUsed, type OverviewFacts } from './instruction-report';
import { isCaseStudyScene } from './case-study';
import { saveOverview } from '../explainer/save';
import { resolveOrgTemplate } from './template-server';
import { ANIMATED_KEY, FREE_KEY, freeTemplate, validateSlots, withChapters, type Slot } from './templates';

/** Runs a document-to-course job in the background; progress is written to ai_jobs for the UI to poll. */
export async function runDocToCourse(jobId: string, files: { name: string; bytes: Uint8Array }[], opts: GenOptions & { catalogueIds?: string[]; bonusXp?: number; overridePii?: boolean; buildOverview?: boolean; blockedRules?: string[]; templateKey?: string; customSlots?: Slot[]; chapters?: number }) {
  const db = supabaseAdmin();
  const t0 = Date.now(); const timings: Record<string, number> = {};
  const step = async (status: string, progress: number, extra: Record<string, unknown> = {}) => {
    // Progress is only for the screen the author is watching, so a failed update is logged and never stops the job.
    const { error } = await db.from('ai_jobs').update({ status, progress, timings, ...extra }).eq('id', jobId);
    if (error) console.error('[ai] could not save job progress:', error.message);
  };
  // Saved on their own so that a job never gets stuck if the report columns are not there yet (migration 0014 not applied).
  const saveReport = async (version: number, report: GuardrailReport) => {
    const { error } = await db.from('ai_jobs').update({ guardrails_version: version, guardrail_report: report }).eq('id', jobId);
    if (error) console.error('[ai] could not save the guardrail report:', error.message);
  };
  const { data: job } = await db.from('ai_jobs').select('*').eq('id', jobId).single();
  if (!job) return;
  try {
    await step('extracting', 10);
    const label = sourceLabel(files.map((f) => f.name));
    // Each file is read on its own, so a problem names the file; then they are combined into one source.
    const docs: NamedDoc[] = [];
    for (const f of files) {
      try { docs.push({ name: f.name, doc: await extract(f.name, f.bytes) }); }
      catch (e) { throw new Error(files.length > 1 ? `${f.name}: ${(e as Error).message}` : (e as Error).message); }
    }
    const doc = mergeDocs(docs);
    timings.extract_ms = Date.now() - t0;
    const { settings, version } = await loadAiSettings(db, job.org_id);
    // Personal data in the uploaded document stops the job before any AI call. The message names the kind and the place, never the value.
    const docPii = scanPiiIn([{ where: 'the document title', text: doc.title }, ...doc.sections.map((s) => ({ where: s.location || s.ref, text: s.text }))], settings.guardrails.allowedContacts);
    if (docPii.length && !opts.overridePii) {
      const count = await recordBreach(db, { orgId: job.org_id, userId: job.created_by, jobId, kind: 'personal_data', detail: { kinds: [...new Set(docPii.map((f) => f.kind))], where: [...new Set(docPii.map((f) => f.where))].slice(0, 10) }, what: 'personal data found in an uploaded document' });
      const report: GuardrailReport = { version, truncated: false, findings: docPii.slice(0, 60).map((f) => ({ rule: 'personal_data', where: f.where, detail: `Possible personal data (line ${f.line}).` })) };
      const { error: be } = await db.from('ai_jobs').update({ status: 'error', error: `${summarisePii(docPii)} ${breachMessageForAuthor(count, 'This document was stopped')}`.slice(0, 500), timings, finished_at: new Date().toISOString() }).eq('id', jobId);
      if (be) console.error('[ai] could not mark the blocked job:', be.message);
      await saveReport(version, report);
      return;
    }
    if (docPii.length) {
      const { error: le } = await db.rpc('log_event_as', { p_actor: job.created_by, p_org: job.org_id, p_action: 'ai_pii_override', p_entity_type: 'ai_jobs', p_entity_id: jobId, p_summary: `An admin generated a course from ${label} despite possible personal data (${[...new Set(docPii.map((f) => f.kind))].join(', ')})` });
      // An override must leave a record; if it cannot be logged, nothing is generated.
      if (le) throw new Error('The admin override could not be logged, so nothing was generated.');
    }
    const jobOptions = { ...job.options, sections: doc.sections.length, chars: doc.chars, kind: doc.kind };
    await step('generating', 35, { options: jobOptions });
    const provider = await resolveProvider(job.org_id);
    // The brand's wording rules; the older single "customer" term in branding still applies.
    const { data: brand } = await db.from('org_branding').select('terminology').eq('org_id', job.org_id).maybeSingle();
    const customer = brand?.terminology?.customer as string | undefined;
    const withTerm = customer && !settings.brandVoice.preferredWording.some((w) => w.avoid.toLowerCase() === 'customer')
      ? { ...settings, brandVoice: { ...settings.brandVoice, preferredWording: [...settings.brandVoice.preferredWording, { avoid: 'customer', use: customer }] } } : settings;
    // An author's own outline travels with the job; it is checked again here, and a bad one stops the job rather than quietly changing the layout.
    if (opts.templateKey === FREE_KEY && validateSlots(opts.customSlots).length) throw new Error('The outline could not be read, so nothing was generated. Please try again.');
    const template = opts.templateKey === FREE_KEY ? freeTemplate(opts.customSlots!) : withChapters(await resolveOrgTemplate(db, job.org_id, opts.templateKey), opts.chapters);
    const course = await generateCourse(doc.title, doc.sections, { ...opts, template, audience: opts.audience || settings.brandVoice.audience || undefined, system: buildSystem(withTerm), maxPromptChars: settings.guardrails.maxPromptChars }, provider);
    const report = scanCourse(course.content, withTerm, doc.sections.map((s) => s.text).join('\n'), { version, refIssues: course.refIssues });
    // Safety net: personal data in what the AI wrote stops the job before anything is saved.
    if (hasPersonalData(report)) throw new Error('The generated course contained possible personal data, so nothing was saved. Try again, or ask an admin to review the source document.');
    timings.generate_ms = Date.now() - t0 - timings.extract_ms;
    await step('packaging', 80, { provider: course.provider });
    await saveReport(version, report);
    const { data: mod, error } = await db.from('modules').insert({
      org_id: job.org_id, title: course.title, description: course.description, topic: course.topic, tags: course.tags, duration_min: course.duration,
      module_type: 'ai_generated', source: 'ai', status: 'draft', author_id: job.created_by, pass_mark: opts.passMark, max_attempts: 3,
      gamification: { bonus_xp: opts.bonusXp ?? 50, leaderboard: true },
    }).select('id').single();
    if (error) throw error;
    const { data: v, error: e2 } = await db.from('module_versions').insert({ org_id: job.org_id, module_id: mod.id, version_no: 1, content: course.content,
      change_note: `Generated from ${label} by ${course.provider === 'offline' ? 'the built-in generator' : course.provider}`, created_by: job.created_by }).select('id').single();
    if (e2) throw e2;
    const { error: lke } = await db.from('modules').update({ draft_version_id: v.id }).eq('id', mod.id);
    if (lke) throw new Error(`The course was created but its draft could not be linked: ${lke.message}`);
    // The quick overview (animated, voiced) is built from the course scenes. It is a bonus: a course too thin for one, or a failure here, never fails the job.
    // Whatever happens is written into the instruction report, so the author is told whether it was built and, if not, why.
    const reqs = opts.authorPrompt ? detectRequests(opts.authorPrompt) : [];
    const overview: OverviewFacts = { requested: reqs.some((r) => r.topic === 'overview'), built: false };
    if (opts.buildOverview === false && !overview.requested) overview.reason = 'The "Also build a Quick overview" switch was off. You can build one from the Overview tab.';
    else {
      try {
        const ov = buildOverviewFromCourse(course.title, course.content);
        if (ov) { await saveOverview(db, { moduleId: mod.id, orgId: job.org_id, def: ov }); overview.built = true; overview.scenes = ov.scenes.length; }
        else {
          const n = suitableSceneCount(course.content);
          overview.reason = n < MIN_CONTENT_SCENES ? `Only ${n} of the course's scenes are suitable for a Quick overview, and it needs ${MIN_CONTENT_SCENES}. You can add more scenes and build one from the Overview tab.`
            : 'The course text did not fit on screen after shortening, so no Quick overview was built. You can try again from the Overview tab.';
        }
      } catch (e) { console.error('[ai] quick overview skipped:', (e as Error).message); overview.reason = 'The Quick overview could not be saved. You can try again from the Overview tab.'; }
    }
    // An animated lesson that could not be animated is a normal written course. Say so plainly in the report instead of leaving the author to find out.
    if (template.key === ANIMATED_KEY && !overview.built) overview.reason = `The animated lesson could not be built, so this is a normal written course. ${overview.reason ?? ''}`.trim();
    const facts = { overview, caseStudyIncluded: course.content.scenes.some(isCaseStudyScene), questionsMade: course.content.quiz.questions.length, questionsSetting: opts.questionCount, scenesMade: course.content.scenes.length };
    const instructionReport = buildReport({ settings: settingsUsed({ ...opts, template: template.slots ? template.name : undefined, buildOverview: overview.built || opts.buildOverview !== false }, files.length, !!opts.authorPrompt, opts.blockedRules?.length ?? 0),
      checked: checkRequests(reqs, facts), ai: course.instructionNotes, blocked: opts.blockedRules, overview, template: course.slotReport });
    if (opts.catalogueIds?.length) {
      const { error: ce } = await db.from('catalogue_modules').insert(opts.catalogueIds.map((c) => ({ catalogue_id: c, module_id: mod.id, position: 999 })));
      if (ce) throw new Error(`The course was saved as a draft but could not be added to the catalogue: ${ce.message}`);
    }
    timings.total_ms = Date.now() - t0;
    // The job is marked done first and the instruction report is saved on its own, so a problem saving the report can never leave the job stuck.
    const { error: de } = await db.from('ai_jobs').update({ status: 'done', progress: 100, result_module_id: mod.id, timings, finished_at: new Date().toISOString() }).eq('id', jobId);
    if (de) throw new Error(`The course was saved, but the job could not be marked as finished: ${de.message}`);
    const { error: re } = await db.from('ai_jobs').update({ options: { ...jobOptions, instruction_report: instructionReport } }).eq('id', jobId);
    if (re) console.error('[ai] could not save the instruction report:', re.message);
    // The course is already saved and the job is done, so a failed notice or audit entry is logged and never undoes it.
    const { error: ne } = await db.rpc('notify', { p_user: job.created_by, p_kind: 'ai_ready', p_title: 'AI course draft ready for review', p_body: `${course.title}: ${course.content.scenes.length} scenes and ${course.content.quiz.questions.length} questions, generated in ${(timings.total_ms / 1000).toFixed(1)}s`, p_link: `/studio/modules/${mod.id}`, p_channels: ['in_app', 'email'], p_mandatory: false });
    if (ne) console.error('[ai] could not send the draft-ready notice:', ne.message);
    const { error: ae } = await db.rpc('log_event_as', { p_actor: job.created_by, p_org: job.org_id, p_action: 'ai_generate', p_entity_type: 'modules', p_entity_id: mod.id, p_summary: `Generated "${course.title}" from ${label} (${course.provider}, ${(timings.total_ms / 1000).toFixed(1)}s)` });
    if (ae) console.error('[ai] could not write the audit entry:', ae.message);
  } catch (e) {
    const { error: ee } = await db.from('ai_jobs').update({ status: 'error', error: (e as Error).message.slice(0, 500), timings, finished_at: new Date().toISOString() }).eq('id', jobId);
    if (ee) console.error('[ai] could not record the job error:', ee.message, '| original error:', (e as Error).message);
  }
}
