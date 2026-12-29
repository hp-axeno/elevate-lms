import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { customTemplateId, resolveTemplate, rowToTemplate, STANDARD_TEMPLATE, type CourseTemplate } from './templates';

/** Postgres "undefined table" and PostgREST "not in schema cache": migration 0015 is not applied yet, so there are no custom templates. */
const TABLE_MISSING = new Set(['42P01', 'PGRST205']);
const COLUMNS = 'id,name,best_for,description,guidance,slots,defaults';

/** Published templates the organisation's authors can pick. A damaged row is left out rather than breaking the page. */
export async function loadPublishedTemplates(db: SupabaseClient, orgId: string): Promise<CourseTemplate[]> {
  const { data, error } = await db.from('course_templates').select(COLUMNS).eq('org_id', orgId).eq('published', true).order('name');
  if (error) {
    if (!TABLE_MISSING.has(error.code ?? '')) console.error('[ai] could not read the custom templates:', error.message);
    return [];
  }
  return (data ?? []).map((r) => rowToTemplate(r)).filter((t): t is CourseTemplate => !!t);
}

/**
 * The template for a key from the form. Built-in keys resolve in code. A custom key is looked up in this organisation only and must still be published;
 * if it was deleted or unpublished since the author picked it, the Standard course is used. A real read error stops the job instead of quietly changing the layout.
 */
export async function resolveOrgTemplate(db: SupabaseClient, orgId: string, key: unknown): Promise<CourseTemplate> {
  const id = customTemplateId(key);
  if (!id) return resolveTemplate(key);
  const { data, error } = await db.from('course_templates').select(COLUMNS).eq('id', id).eq('org_id', orgId).eq('published', true).maybeSingle();
  if (error) {
    if (TABLE_MISSING.has(error.code ?? '')) return STANDARD_TEMPLATE;
    console.error('[ai] could not read the template:', error.message);
    throw new Error('The chosen template could not be loaded, so nothing was generated. Please try again.');
  }
  return rowToTemplate(data) ?? STANDARD_TEMPLATE;
}
