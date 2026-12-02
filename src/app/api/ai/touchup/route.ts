import { z } from 'zod';
import { assertPerm, jsonError } from '@/lib/session';
import { resolveProvider } from '@/lib/ai/provider';
import { touchUpScene } from '@/lib/ai/generate';
import type { Scene } from '@/lib/types';

const Body = z.object({ scene: z.record(z.unknown()), instruction: z.string().min(3).max(200) });
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create');
    const b = Body.parse(await req.json());
    const patch = await touchUpScene(b.scene as unknown as Scene, b.instruction, await resolveProvider(s.profile.org_id));
    return Response.json({ scene: patch });
  } catch (e) { return jsonError(e); }
}
