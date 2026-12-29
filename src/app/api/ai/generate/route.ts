import { after } from 'next/server';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { loadAiSettings, recordBreach } from '@/lib/ai/guardrail-server';
import { scanAuthorPrompt, RULE_LABELS } from '@/lib/ai/guardrails';
import { detectRequests } from '@/lib/ai/instruction-report';
import { summarisePii } from '@/lib/ai/pii';
import { breachMessageForAuthor } from '@/lib/ai/breach';
import { cleanTone, isCourseType } from '@/lib/ai/course-types';
import { detectKind } from '@/lib/ai/extract';
import { checkUploads, sourceLabel } from '@/lib/ai/merge';
import { runDocToCourse } from '@/lib/ai/job';
import { resolveOrgTemplate } from '@/lib/ai/template-server';
import { ANIMATED_KEY, FREE_KEY, clampChapters, freeTemplate, parseOutline, withChapters } from '@/lib/ai/templates';
import { MAX_REQUEST_CHARS } from '@/lib/ai/plan';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const s = await assertPerm('ai.generate');
    const form = await req.formData();
    // One or several documents (the form sends "files"; a single "file" from older clients still works).
    const files = [...form.getAll('files'), ...form.getAll('file')].filter((f): f is File => f instanceof File);
    const problem = checkUploads(files);
    if (problem) throw new HttpError(400, problem);
    const uploads: { file: File; bytes: Uint8Array }[] = [];
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      try { detectKind(file.name, bytes); } // validates magic bytes (NF-15)
      catch (e) { throw new HttpError(400, `${file.name}: ${(e as Error).message}`); }
      uploads.push({ file, bytes });
    }
    // The brand's AI rules. The author's own instructions are checked here, before anything is stored or sent to an AI.
    const guard = supabaseAdmin();
    const { settings } = await loadAiSettings(guard, s.profile.org_id);
    const instructions = String(form.get('instructions') ?? '').trim();
    // "Your own outline": the author's typed scenes. Checked here, once, and the same text goes through the same AI rules as the instructions.
    const isFree = String(form.get('template') ?? '') === FREE_KEY;
    const outlineText = isFree ? String(form.get('customOutline') ?? '').slice(0, 8000) : '';
    const outline = isFree ? parseOutline(outlineText) : null;
    if (outline && !outline.ok) throw new HttpError(400, outline.errors[0] ?? 'The outline is not valid.');
    if (outline && !settings.guardrails.authorPromptsAllowed) throw new HttpError(403, 'Your organisation does not allow your own wording for the AI, so you cannot write your own outline. Pick a template instead.');
    // The words the plan was made from, when the outline came from "Create my course plan". Scanned and kept for audit like the other author wording.
    const planRequest = isFree ? String(form.get('planRequest') ?? '').trim().slice(0, MAX_REQUEST_CHARS) : '';
    const scanned = [instructions, outlineText, planRequest].filter(Boolean).join('\n');
    const overridePii = String(form.get('overridePii') ?? '') === 'true' && s.perms.has('ai.guardrails.manage');
    const warnings: string[] = [];
    let blockedRules: string[] = [];
    if (scanned) {
      if (instructions && !settings.guardrails.authorPromptsAllowed) throw new HttpError(403, 'Your organisation does not allow custom instructions for the AI. Remove them and try again.');
      // each piece has its own limit: the outline is already bounded by its own rules (at most 30 lines of 200 characters)
      for (const [what, text] of [['instructions', instructions], ['description', planRequest]] as const) {
        if (text.length > settings.guardrails.maxPromptChars) throw new HttpError(400, `Your ${what} are ${text.length} characters long; the limit is ${settings.guardrails.maxPromptChars}. Please shorten them.`);
      }
      const { pii, rules } = scanAuthorPrompt(scanned, settings);
      if (pii.length && !overridePii) {
        const count = await recordBreach(guard, { orgId: s.profile.org_id, userId: s.userId, kind: 'personal_data', detail: { kinds: [...new Set(pii.map((f) => f.kind))], where: ['instructions'] }, what: 'personal data in the instructions' });
        throw new HttpError(422, `${summarisePii(pii)} ${breachMessageForAuthor(count, 'These instructions were stopped')}`);
      }
      if (rules.length) {
        blockedRules = [...new Set(rules.map((r) => RULE_LABELS[r.rule]))];
        const count = await recordBreach(guard, { orgId: s.profile.org_id, userId: s.userId, kind: 'author_prompt_rule', detail: { rules: [...new Set(rules.map((r) => r.rule))] }, what: 'the instructions ask for content the AI rules forbid' });
        warnings.push(breachMessageForAuthor(count, 'Your instructions ask for something your organisation\'s AI rules forbid (the AI will not do it)'));
      }
    }
    // The template the author picked. An unknown key means the Standard course; an organisation's own template is looked up for this organisation only; the template's own defaults are applied by the form, not here.
    const chapters = clampChapters(form.get('chapters'));
    const template = outline ? freeTemplate(outline.slots) : withChapters(await resolveOrgTemplate(guard, s.profile.org_id, form.get('template')), chapters);
    const animated = template.key === ANIMATED_KEY;
    const asked = new Set(detectRequests([instructions, planRequest].filter(Boolean).join('\n')).map((r) => r.topic));
    const opts = {
      questionCount: Math.min(Math.max(Number(form.get('questionCount') ?? 10), 3), 30),
      passMark: Math.min(Math.max(Number(form.get('passMark') ?? 70), 0), 100),
      tone: cleanTone(form.get('tone')),
      templateKey: template.key,
      ...(animated ? { chapters } : {}),
      ...(outline ? { customSlots: outline.slots } : {}),
      courseType: isCourseType(form.get('courseType')) ? String(form.get('courseType')) : 'general',
      audience: String(form.get('audience') ?? '').slice(0, 200),
      formats: String(form.get('formats') ?? 'mcq,true_false,multi,scenario').split(',').filter((f) => ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'].includes(f)),
      // a template with slots decides how many scenes there are, so its own length is used for the parts that depend on it (the case study size)
      length: (template.slots ? template.defaults.length : ['short', 'standard', 'long'].includes(String(form.get('length'))) ? form.get('length') : 'standard') as 'standard',
      interactive: String(form.get('interactive') ?? 'true') !== 'false',
      // asking for a case study or an overview in the instructions counts as switching it on
      caseStudy: String(form.get('caseStudy') ?? 'true') !== 'false' || asked.has('case_study'),
      // an animated lesson always builds its animated player: that is what the template is for
      buildOverview: animated || String(form.get('buildOverview') ?? 'true') !== 'false' || asked.has('overview'),
      bonusXp: Math.min(Math.max(Number(form.get('bonusXp') ?? 50), 0), 1000),
      catalogueIds: String(form.get('catalogues') ?? '').split(',').filter(Boolean),
    };
    const sb = await supabaseServer();
    // keep each original source as a versioned asset when Storage is available
    let firstAssetId: string | null = null;
    for (const { file, bytes } of uploads) {
      let storagePath = `inline://${file.name}`;
      const path = `${s.profile.org_id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`;
      const up = await sb.storage.from('sources').upload(path, bytes, { contentType: file.type || 'application/octet-stream' }).catch(() => ({ error: true }));
      if (!('error' in up) || !up.error) storagePath = `sources/${path}`;
      const { data: asset } = await sb.from('assets').insert({ org_id: s.profile.org_id, name: file.name, kind: 'document', created_by: s.userId }).select('id').single();
      if (asset) {
        firstAssetId ??= asset.id as string;
        const { error: ve } = await sb.from('asset_versions').insert({ asset_id: asset.id, org_id: s.profile.org_id, version_no: 1, storage_path: storagePath, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, created_by: s.userId });
        if (ve) console.error('[ai] could not record the source file version:', ve.message);
      }
    }
    const label = sourceLabel(uploads.map((u) => u.file.name));
    const { data: job, error } = await sb.from('ai_jobs').insert({ org_id: s.profile.org_id, kind: 'doc_to_course', status: 'queued', progress: 0, source_asset_id: firstAssetId, source_name: label, options: opts, created_by: s.userId }).select('id').single();
    if (error) throw error;
    if (scanned) {
      // The outline is the author's own wording too, so it is kept with the instructions.
      const keep = [planRequest && `Request:\n${planRequest}`, outlineText && `Outline:\n${outlineText}`, instructions].filter(Boolean).join('\n\n').slice(0, 4000);
      // Kept for audit until the job or course is deleted; only admins can read it back.
      const { error: pe } = await guard.from('ai_job_prompts').insert({ job_id: job.id, org_id: s.profile.org_id, author_id: s.userId, prompt: keep });
      if (pe) {
        console.error('[ai] could not store the author prompt:', pe.message);
        await guard.from('ai_jobs').update({ status: 'error', error: 'Your instructions or outline could not be saved, so nothing was generated.', finished_at: new Date().toISOString() }).eq('id', job.id);
        throw new HttpError(503, 'Your instructions or outline could not be saved for audit, so nothing was generated. Please try again.');
      }
    }
    after(() => runDocToCourse(job.id, uploads.map((u) => ({ name: u.file.name, bytes: u.bytes })), { ...opts, authorPrompt: [instructions, planRequest].filter(Boolean).join('\n') || undefined, overridePii, blockedRules }));
    return Response.json({ jobId: job.id, warnings }, { status: 202 });
  } catch (e) { return jsonError(e); }
}
