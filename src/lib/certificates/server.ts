import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SITE_URL } from '../urls';
import { DEFAULT_DESIGN, renderCertificate, type Asset, type MergeData, type TemplateRow } from './render';

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export async function loadTemplate(db: SupabaseClient, id: string | null, orgId: string, draft = false): Promise<{ row: TemplateRow; asset: Asset }> {
  let t: Record<string, any> | null = null;
  if (id) t = (await db.from('certificate_templates').select('*').eq('id', id).eq('org_id', orgId).maybeSingle()).data;
  if (!t) t = (await db.from('certificate_templates').select('*').eq('org_id', orgId).eq('is_default', true).not('published_at', 'is', null).maybeSingle()).data;
  if (!t) return { row: { kind: 'designed', page_size: 'A4_landscape', config: DEFAULT_DESIGN, fields: [] }, asset: null };
  const usePublished = !draft && t.published_at;
  const { data: f0 } = await db.from('certificate_template_files').select('mime,data_base64,published_mime,published_data_base64').eq('template_id', t.id).maybeSingle();
  const f = f0 && usePublished && f0.published_data_base64 ? { mime: f0.published_mime!, data_base64: f0.published_data_base64 } : f0;
  return { row: { kind: t.kind, page_size: t.page_size, config: (usePublished ? t.published_config : t.config) ?? {}, fields: (usePublished ? t.published_fields : t.fields) ?? [] },
    asset: f ? { mime: f.mime, bytes: Uint8Array.from(Buffer.from(f.data_base64, 'base64')) } : null };
}

/** Builds the PDF for an issued certificate. `db` must be a service client; the caller checks access first. */
export async function certificatePdf(db: SupabaseClient, userCertId: string) {
  const { data: uc } = await db.from('user_certifications').select('*, certifications(name,description,template_id), profiles(full_name,job_title), organizations(name)').eq('id', userCertId).single();
  if (!uc) throw new Error('Certificate not found');
  const cert = uc.certifications as { name: string; description: string; template_id: string | null };
  const p = uc.profiles as { full_name: string; job_title: string | null };
  const data: MergeData = { learner_name: p.full_name, certification_name: cert.name, description: cert.description, issued_date: fmt(uc.issued_at), expiry_date: uc.expires_at ? fmt(uc.expires_at) : 'No expiry',
    certificate_id: uc.certificate_no, verify_url: `${SITE_URL.replace(/^https?:\/\//, '')}/certificate/verify/${uc.certificate_no}`, org_name: (uc.organizations as { name: string }).name, job_title: p.job_title ?? '' };
  const { row, asset } = await loadTemplate(db, cert.template_id, uc.org_id);
  return { pdf: await renderCertificate(row, data, asset), name: `${cert.name}-${p.full_name}`.replace(/[^\w]+/g, '-').toLowerCase() + '.pdf' };
}
