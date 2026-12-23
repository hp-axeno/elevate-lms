import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { resolveProvider } from '@/lib/ai/provider';
import { touchUpScene } from '@/lib/ai/generate';
import { loadAiSettings, recordBreach } from '@/lib/ai/guardrail-server';
import { buildSystem, collectText, scanAuthorPrompt } from '@/lib/ai/guardrails';
import { scanPiiIn, summarisePii } from '@/lib/ai/pii';
import { breachMessageForAuthor } from '@/lib/ai/breach';
import type { Scene } from '@/lib/types';

const Body = z.object({ scene: z.record(z.unknown()), instruction: z.string().min(3).max(200) });
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create');
    const b = Body.parse(await req.json());
    const guard = supabaseAdmin();
    const { settings } = await loadAiSettings(guard, s.profile.org_id);
    // The author's instruction is checked before the AI sees it; personal data in it stops the request.
    const { pii } = scanAuthorPrompt(b.instruction, settings);
    if (pii.length) {
      const count = await recordBreach(guard, { orgId: s.profile.org_id, userId: s.userId, kind: 'personal_data', detail: { kinds: [...new Set(pii.map((f) => f.kind))], where: ['instruction'] }, what: 'personal data in a touch-up instruction' });
      throw new HttpError(422, `${summarisePii(pii)} ${breachMessageForAuthor(count, 'This instruction was stopped')}`);
    }
    const patch = await touchUpScene(b.scene as unknown as Scene, b.instruction, await resolveProvider(s.profile.org_id), buildSystem(settings));
    // Safety net: nothing containing personal data is handed back.
    const out = scanPiiIn(collectText({ scenes: [patch as Scene], quiz: { questions: [] } }), settings.guardrails.allowedContacts);
    if (out.length) throw new HttpError(422, 'The rewritten scene contained possible personal data, so it was not applied. Try a different instruction.');
    return Response.json({ scene: patch });
  } catch (e) { return jsonError(e); }
}
