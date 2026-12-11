// Saves a quick overview definition for a course (module_explainers). Used by the studio button and by the AI course job.
import type { SupabaseClient } from '@supabase/supabase-js';
import { totalSeconds, type ExplainerDef } from './types';

export async function saveOverview(db: SupabaseClient, o: { moduleId: string; orgId: string; def: ExplainerDef }): Promise<{ seconds: number }> {
  const seconds = totalSeconds(o.def);
  if (seconds < 30 || seconds > 3600) throw new Error('The overview would be shorter than 30 seconds or longer than an hour, so it was not saved');
  const { error } = await db.from('module_explainers').upsert({ module_id: o.moduleId, org_id: o.orgId, definition: o.def, seconds, enabled: true, updated_at: new Date().toISOString() }, { onConflict: 'module_id' });
  if (error) throw new Error(`Could not save the quick overview: ${error.message}`);
  return { seconds };
}
