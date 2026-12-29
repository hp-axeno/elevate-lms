import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { loadAiSettings, recordBreach } from '@/lib/ai/guardrail-server';
import { scanAuthorPrompt, RULE_LABELS, wrapAuthorPrompt, buildSystem } from '@/lib/ai/guardrails';
import { scanPiiIn, summarisePii } from '@/lib/ai/pii';
import { breachMessageForAuthor } from '@/lib/ai/breach';
import { checkUploads } from '@/lib/ai/merge';
import { detectKind, extract } from '@/lib/ai/extract';
import { resolveProvider } from '@/lib/ai/provider';
import { callLLM, parseJsonLoose } from '@/lib/ai/generate';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS, PLAN_SYSTEM, basicPlan, cleanPlan, materialItems, planMaterial, planNotes, planPrompt, type Material, type Plan } from '@/lib/ai/plan';

export const runtime = 'nodejs';
export const maxDuration = 90;

/**
 * "Create my course plan": the author's own words (and optionally their documents) become a scene plan to review. Nothing is generated here.
 * The same AI rules as the author's instructions apply: personal data stops the request, forbidden asks are warned about, and an organisation that
 * does not allow the author's own wording cannot use it. Document text only goes to the AI after it has been scanned for personal data.
 */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('ai.generate');
    const form = await req.formData();
    const request = String(form.get('request') ?? '').trim();
    if (request.length < MIN_REQUEST_CHARS) throw new HttpError(400, 'Describe the course you want in a sentence or two.');
    if (request.length > MAX_REQUEST_CHARS) throw new HttpError(400, `Your description is ${request.length} characters long; the limit is ${MAX_REQUEST_CHARS}. Please shorten it.`);
    const files = form.getAll('files').filter((f): f is File => f instanceof File);
    if (files.length) { const problem = checkUploads(files); if (problem) throw new HttpError(400, problem); }

    const guard = supabaseAdmin();
    const { settings } = await loadAiSettings(guard, s.profile.org_id);
    if (!settings.guardrails.authorPromptsAllowed) throw new HttpError(403, 'Your organisation does not allow your own wording for the AI, so you cannot describe a course in your own words. Pick a template instead.');
    if (request.length > settings.guardrails.maxPromptChars) throw new HttpError(400, `Your description is ${request.length} characters long; the limit is ${settings.guardrails.maxPromptChars}. Please shorten it.`);
    const warnings: string[] = [];
    const { pii, rules } = scanAuthorPrompt(request, settings);
    if (pii.length) {
      const count = await recordBreach(guard, { orgId: s.profile.org_id, userId: s.userId, kind: 'personal_data', detail: { kinds: [...new Set(pii.map((f) => f.kind))], where: ['course description'] }, what: 'personal data in the course description' });
      throw new HttpError(422, `${summarisePii(pii)} ${breachMessageForAuthor(count, 'This description was stopped')}`);
    }
    if (rules.length) {
      const count = await recordBreach(guard, { orgId: s.profile.org_id, userId: s.userId, kind: 'author_prompt_rule', detail: { rules: [...new Set(rules.map((r) => r.rule))] }, what: 'the course description asks for content the AI rules forbid' });
      warnings.push(breachMessageForAuthor(count, `Your description asks for something your organisation's AI rules forbid (${[...new Set(rules.map((r) => RULE_LABELS[r.rule]))].join(', ')}). The AI will not do it`));
    }

    // Read the documents here, then send only headings and short excerpts, and only if they hold no personal data.
    let material: Material | null = null; let usedDocument = false;
    if (files.length) {
      const sections: { heading: string; text: string }[] = [];
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        try { detectKind(file.name, bytes); sections.push(...(await extract(file.name, bytes)).sections); }
        catch (e) { throw new HttpError(400, `${file.name}: ${(e as Error).message}`); }
      }
      const m = planMaterial(sections);
      const found = scanPiiIn(materialItems(m), settings.guardrails.allowedContacts);
      if (found.length) warnings.push('Your document seems to contain personal data, so its text was not sent to the AI. The plan was made from your description alone.');
      else if (m.headings.length || m.excerpts.length) { material = m; usedDocument = true; }
    }

    // The AI plans when one is connected. Whatever it returns is checked and cleaned; any failure falls back to the basic plan.
    const provider = await resolveProvider(s.profile.org_id);
    let plan: Plan | null = null; let aiTried = false;
    if (provider.kind !== 'offline') {
      aiTried = true;
      try {
        const wrapped = wrapAuthorPrompt(request, MAX_REQUEST_CHARS);
        const raw = await callLLM(provider, `${buildSystem(settings)}\n\n${PLAN_SYSTEM}`, planPrompt(wrapped, material), 1800);
        const cleaned = cleanPlan(parseJsonLoose(raw));
        // nothing with personal data is handed back, even if the AI produced it
        if (cleaned && !scanPiiIn([...cleaned.lines.map((t, i) => ({ where: `line ${i + 1}`, text: t })), ...cleaned.cannot.map((t) => ({ where: 'note', text: t }))], settings.guardrails.allowedContacts).length) plan = { ...cleaned, source: 'ai', usedDocument };
      } catch (e) { console.error('[ai] course plan failed:', (e as Error).message); }
    }
    if (!plan) plan = basicPlan(request, material);
    return Response.json({ ...plan, notes: planNotes(plan, aiTried), warnings });
  } catch (e) { return jsonError(e); }
}
