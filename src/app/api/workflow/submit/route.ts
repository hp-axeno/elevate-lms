import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { startWorkflow } from '@/lib/workflow/runtime';
import { ENTITY_KEYS, ENTITY_TYPES } from '@/lib/workflow/entities';
import type { Permission } from '@/lib/types';

const Body = z.object({ entityType: z.enum(ENTITY_KEYS), entityId: z.string().uuid(), definitionId: z.string().uuid().nullish(), note: z.string().max(2000).nullish() });

export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    const meta = ENTITY_TYPES.find((e) => e.key === b.entityType)!;
    const s = await assertPerm(...(meta.perm as readonly Permission[]));
    // the caller must be able to see the item through RLS (same organisation, permitted)
    const { data } = await (await supabaseServer()).from(meta.table).select('id').eq('id', b.entityId).maybeSingle();
    if (!data) throw new HttpError(404, 'Item not found');
    const id = await startWorkflow(supabaseAdmin(), { orgId: s.profile.org_id, entityType: b.entityType, entityId: b.entityId, startedBy: s.userId, definitionId: b.definitionId, note: b.note });
    return Response.json({ instanceId: id });
  } catch (e) { return jsonError(e); }
}
