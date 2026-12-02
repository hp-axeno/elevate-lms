import { z } from 'zod';
import { assertPerm, jsonError } from '@/lib/session';
import { resolveProvider } from '@/lib/ai/provider';
import { moreQuestions } from '@/lib/ai/generate';
import type { ModuleContent } from '@/lib/types';

const Body = z.object({ content: z.object({ scenes: z.array(z.any()), quiz: z.object({ questions: z.array(z.any()) }).passthrough(), sources: z.array(z.any()).optional() }), count: z.number().int().min(1).max(10) });
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create');
    const b = Body.parse(await req.json());
    const questions = await moreQuestions(b.content as ModuleContent, b.count, await resolveProvider(s.profile.org_id));
    if (!questions.length) throw new Error('Not enough source material to draft more questions');
    return Response.json({ questions });
  } catch (e) { return jsonError(e); }
}
