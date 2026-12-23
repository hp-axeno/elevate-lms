import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { confirmFinding, type GuardrailReport } from '@/lib/ai/guardrails';

export const runtime = 'nodejs';
const Body = z.object({ jobId: z.string().uuid(), index: z.number().int().min(0).max(200) });

/** An author (or a reviewer) marks one flagged finding as checked. The finding keeps who confirmed it and when. */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create', 'content.approve');
    const b = Body.parse(await req.json());
    const db = supabaseAdmin();
    const { data: job, error } = await db.from('ai_jobs').select('id,org_id,created_by,guardrail_report').eq('id', b.jobId).maybeSingle();
    if (error) throw new HttpError(503, 'The report could not be read. Please try again.');
    // Same organisation, and either the person who generated the course or someone who reviews or manages AI content.
    if (!job || job.org_id !== s.profile.org_id) throw new HttpError(404, 'Report not found');
    if (job.created_by !== s.userId && !s.perms.has('content.approve') && !s.perms.has('ai.guardrails.manage')) throw new HttpError(403, 'Only the author or a reviewer can confirm findings');
    const report = job.guardrail_report as GuardrailReport | null;
    if (!report || !report.findings?.[b.index]) throw new HttpError(404, 'Finding not found');
    const next = confirmFinding(report, b.index, s.userId, new Date().toISOString());
    const { error: ue } = await db.from('ai_jobs').update({ guardrail_report: next }).eq('id', job.id);
    if (ue) throw new HttpError(503, 'The confirmation could not be saved. Please try again.');
    return Response.json({ report: next });
  } catch (e) { return jsonError(e); }
}
