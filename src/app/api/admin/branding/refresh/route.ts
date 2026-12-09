import { assertPerm, jsonError } from '@/lib/session';
import { refreshBranding } from '@/lib/branding-cache';

/** Called after branding is saved so the one-minute branding cache is cleared and the change shows at once. */
export async function POST() {
  try {
    await assertPerm('branding.manage');
    refreshBranding();
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
