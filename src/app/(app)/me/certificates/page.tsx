import Link from 'next/link';
import { Award, Download, ExternalLink } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Empty, PageHeader } from '@/components/ui';
import { fmtDate } from '@/lib/utils';

export const metadata = { title: 'My certificates' };
export default async function MyCertificates() {
  const s = await requireSession(); const sb = await supabaseServer();
  const { data: certs } = await sb.from('user_certifications').select('*, certifications(name,description,badge_color)').eq('user_id', s.userId).order('issued_at', { ascending: false });
  return (
    <div>
      <Link href="/me" className="text-sm text-muted">← My profile</Link>
      <PageHeader eyebrow="Recognition" title="My certificates" subtitle="Download any certificate as a PDF or share its verification link." />
      {!(certs ?? []).length ? <Empty icon={<Award className="h-8 w-8" />} title="No certificates yet" text="Complete a certification catalogue or learning path to earn your first certificate." action={<Link href="/learn" className="btn-primary">Explore learning</Link>} />
        : <div className="grid md:grid-cols-2 gap-4">{(certs ?? []).map((c) => { const cert = c.certifications as unknown as { name: string; description: string; badge_color: string }; const expired = c.expires_at && new Date(c.expires_at) < new Date(); return (
          <div key={c.id} className="card p-5 flex gap-4">
            <div className="h-14 w-14 rounded-full flex items-center justify-center shrink-0" style={{ background: cert.badge_color + '22' }}><Award className="h-7 w-7" style={{ color: cert.badge_color }} /></div>
            <div className="flex-1 min-w-0"><p className="font-medium">{cert.name}</p><p className="text-xs text-muted">{cert.description}</p>
              <p className="text-xs mt-1">Issued {fmtDate(c.issued_at)}{c.expires_at ? ` · ${expired ? 'expired' : 'valid until'} ${fmtDate(c.expires_at)}` : ''} · #{c.certificate_no}</p>
              <div className="flex gap-2 mt-3 flex-wrap"><a href={`/api/certificates/${c.id}/pdf`} className="btn-primary btn-sm"><Download className="h-3.5 w-3.5" />Download PDF</a>
                <Link href={`/certificate/${c.id}`} className="btn-outline btn-sm">View</Link>
                <Link href={`/certificate/verify/${c.certificate_no}`} target="_blank" className="btn-ghost btn-sm"><ExternalLink className="h-3.5 w-3.5" />Verification page</Link></div></div>
          </div>); })}</div>}
    </div>
  );
}
