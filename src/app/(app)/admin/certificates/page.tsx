import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { CertificatesAdmin } from './certificates-admin';

export const metadata = { title: 'Certificates' };
export default async function Certificates() {
  const s = await requirePerm('templates.manage', 'content.create');
  const sb = await supabaseServer();
  const [{ data: templates }, { data: certs }, { data: paths }, { data: cats }, { data: issued }] = await Promise.all([
    sb.from('certificate_templates').select('id,name,kind,page_size,status,is_default,published_at,updated_at').order('name'),
    sb.from('certifications').select('*').order('name'),
    sb.from('learning_paths').select('id,code,title').order('code'), sb.from('catalogues').select('id,code,title').order('code'),
    sb.from('user_certifications').select('certification_id'),
  ]);
  const counts: Record<string, number> = {}; (issued ?? []).forEach((i) => { counts[i.certification_id] = (counts[i.certification_id] ?? 0) + 1; });
  return (
    <div>
      <PageHeader eyebrow="Recognition" title="Certificates" subtitle="Design certificate templates or upload your own PDF or image, place merge fields, and send them for approval. Certifications are awarded automatically when a learner completes the linked path or catalogue." />
      <CertificatesAdmin templates={templates ?? []} certs={certs ?? []} paths={paths ?? []} cats={cats ?? []} counts={counts} orgId={s.profile.org_id} canManage={s.perms.has('templates.manage') || s.perms.has('settings.manage')} />
    </div>
  );
}
