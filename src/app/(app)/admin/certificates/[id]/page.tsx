import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CertificateDesigner } from './designer';

export const metadata = { title: 'Certificate template' };
export default async function CertificateTemplate({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePerm('templates.manage', 'content.create', 'content.approve');
  const { id } = await params; const sb = await supabaseServer();
  const [{ data: t }, { data: f }] = await Promise.all([
    sb.from('certificate_templates').select('*').eq('id', id).maybeSingle(),
    sb.from('certificate_template_files').select('mime,size_bytes,updated_at').eq('template_id', id).maybeSingle(),
  ]);
  if (!t) notFound();
  return <CertificateDesigner t={t} file={f} canPublish={s.perms.has('content.publish')} />;
}
