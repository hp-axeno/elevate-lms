import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { supabaseAdmin } from './supabase/server';

export const BRANDING_TAG = 'branding';
const BRANDING_SECONDS = 60;

/**
 * The organisation's branding row, remembered for a minute so every page does not wait on a database round trip for it.
 * Uses the service-role client because the cache is shared between users; the only input is the signed-in user's own org id.
 * Saving branding calls refreshBranding() so changes show straight away.
 */
export function getCachedBrandingRow(orgId: string) {
  return unstable_cache(
    async () => {
      const { data, error } = await supabaseAdmin().from('org_branding').select('*').eq('org_id', orgId).maybeSingle();
      if (error) throw new Error(`branding lookup failed: ${error.message}`);   // a thrown error is never cached, and the caller falls back to a normal query
      return data as Record<string, unknown> | null;
    },
    ['org-branding', orgId],
    { revalidate: BRANDING_SECONDS, tags: [BRANDING_TAG] },
  )();
}

export function refreshBranding() { revalidateTag(BRANDING_TAG); }
