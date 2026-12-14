import 'server-only';
import { supabaseAdmin } from '../supabase/server';
import { extract } from './extract';
import { generateCourse, type GenOptions } from './generate';
import { resolveProvider } from './provider';
import { buildOverviewFromCourse } from '../explainer/from-course';
import { saveOverview } from '../explainer/save';

/** Runs a document-to-course job in the background; progress is written to ai_jobs for the UI to poll. */
export async function runDocToCourse(jobId: string, file: { name: string; bytes: Uint8Array }, opts: GenOptions & { catalogueIds?: string[]; bonusXp?: number }) {
  const db = supabaseAdmin();
  const t0 = Date.now(); const timings: Record<string, number> = {};
  const step = async (status: string, progress: number, extra: Record<string, unknown> = {}) => {
    await db.from('ai_jobs').update({ status, progress, timings, ...extra }).eq('id', jobId);
  };
  const { data: job } = await db.from('ai_jobs').select('*').eq('id', jobId).single();
  if (!job) return;
  try {
    await step('extracting', 10);
    const doc = await extract(file.name, file.bytes);
    timings.extract_ms = Date.now() - t0;
    await step('generating', 35, { options: { ...job.options, sections: doc.sections.length, chars: doc.chars, kind: doc.kind } });
    const provider = await resolveProvider(job.org_id);
    const { data: brand } = await db.from('org_branding').select('terminology').eq('org_id', job.org_id).maybeSingle();
    const course = await generateCourse(doc.title, doc.sections, { ...opts, brandVoice: 'confident, warm, forward-looking' + (brand?.terminology?.customer ? `; say "${brand.terminology.customer}" not "customer"` : '') }, provider);
    timings.generate_ms = Date.now() - t0 - timings.extract_ms;
    await step('packaging', 80, { provider: course.provider });
    const { data: mod, error } = await db.from('modules').insert({
      org_id: job.org_id, title: course.title, description: course.description, topic: course.topic, tags: course.tags, duration_min: course.duration,
      module_type: 'ai_generated', source: 'ai', status: 'draft', author_id: job.created_by, pass_mark: opts.passMark, max_attempts: 3,
      gamification: { bonus_xp: opts.bonusXp ?? 50, leaderboard: true },
    }).select('id').single();
    if (error) throw error;
    const { data: v, error: e2 } = await db.from('module_versions').insert({ org_id: job.org_id, module_id: mod.id, version_no: 1, content: course.content,
      change_note: `Generated from ${file.name} by ${course.provider === 'offline' ? 'the built-in generator' : course.provider}`, created_by: job.created_by }).select('id').single();
    if (e2) throw e2;
    await db.from('modules').update({ draft_version_id: v.id }).eq('id', mod.id);
    // The quick overview (animated, voiced) is built from the course scenes. It is a bonus: a course too thin for one, or a failure here, never fails the job.
    try { const ov = buildOverviewFromCourse(course.title, course.content); if (ov) await saveOverview(db, { moduleId: mod.id, orgId: job.org_id, def: ov }); }
    catch (e) { console.error('[ai] quick overview skipped:', (e as Error).message); }
    if (opts.catalogueIds?.length) await db.from('catalogue_modules').insert(opts.catalogueIds.map((c) => ({ catalogue_id: c, module_id: mod.id, position: 999 })));
    timings.total_ms = Date.now() - t0;
    await db.from('ai_jobs').update({ status: 'done', progress: 100, result_module_id: mod.id, timings, finished_at: new Date().toISOString() }).eq('id', jobId);
    await db.rpc('notify', { p_user: job.created_by, p_kind: 'ai_ready', p_title: 'AI course draft ready for review', p_body: `${course.title}: ${course.content.scenes.length} scenes and ${course.content.quiz.questions.length} questions, generated in ${(timings.total_ms / 1000).toFixed(1)}s`, p_link: `/studio/modules/${mod.id}`, p_channels: ['in_app', 'email'], p_mandatory: false });
    await db.rpc('log_event_as', { p_actor: job.created_by, p_org: job.org_id, p_action: 'ai_generate', p_entity_type: 'modules', p_entity_id: mod.id, p_summary: `Generated "${course.title}" from ${file.name} (${course.provider}, ${(timings.total_ms / 1000).toFixed(1)}s)` });
  } catch (e) {
    await db.from('ai_jobs').update({ status: 'error', error: (e as Error).message.slice(0, 500), timings, finished_at: new Date().toISOString() }).eq('id', jobId);
  }
}
