import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { resolveProvider } from '@/lib/ai/provider';
import { moreQuestions } from '@/lib/ai/generate';
import { loadAiSettings } from '@/lib/ai/guardrail-server';
import { buildSystem, collectText } from '@/lib/ai/guardrails';
import { scanPiiIn } from '@/lib/ai/pii';
import type { ModuleContent } from '@/lib/types';

const Body = z.object({ content: z.object({ scenes: z.array(z.any()), quiz: z.object({ questions: z.array(z.any()) }).passthrough(), sources: z.array(z.any()).optional() }), count: z.number().int().min(1).max(10) });
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create');
    const b = Body.parse(await req.json());
    const { settings } = await loadAiSettings(supabaseAdmin(), s.profile.org_id);
    const questions = await moreQuestions(b.content as ModuleContent, b.count, await resolveProvider(s.profile.org_id), buildSystem(settings));
    if (!questions.length) throw new Error('Not enough source material to draft more questions');
    // Safety net: nothing containing personal data is handed back.
    const out = scanPiiIn(collectText({ scenes: [], quiz: { questions } }), settings.guardrails.allowedContacts);
    if (out.length) throw new HttpError(422, 'The new questions contained possible personal data, so they were not added. Please try again.');
    return Response.json({ questions });
  } catch (e) { return jsonError(e); }
}
