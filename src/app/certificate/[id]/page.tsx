import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fmtDate } from '@/lib/utils';
import { PrintButton } from './print-button';

export default async function Certificate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const sb = await supabaseServer();
  const { data: c } = await sb.from('user_certifications').select('*, certifications(name,description,badge_color), profiles(full_name)').eq('id', id).maybeSingle();
  if (!c) notFound();
  const cert = c.certifications as unknown as { name: string; description: string; badge_color: string };
  const who = (c.profiles as unknown as { full_name: string }).full_name;
  return (
    <div className="min-h-screen bg-surface-alt flex flex-col items-center justify-center p-6 print:p-0 print:bg-white">
      <div className="no-print mb-4 flex gap-2 print:hidden"><a href={`/api/certificates/${id}/pdf`} className="btn-primary">Download PDF</a><PrintButton /><a href="/me/certificates" className="btn-outline">Back</a></div>
      <div className="bg-white text-[#1E1E1E] w-full max-w-[1000px] aspect-[1.414] p-[6%] relative shadow-lift print:shadow-none" style={{ border: `14px solid ${cert.badge_color}` }}>
        <div className="absolute inset-4 border border-[#1E1E1E]/20" />
        <div className="relative h-full flex flex-col items-center justify-between text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.branding.logo_url ?? '/brand/logo.svg'} alt="" className="h-10" />
          <div>
            <p className="tracking-[.4em] uppercase text-sm text-[#5E5E5E]">Certificate of achievement</p>
            <p className="mt-6 text-lg">This certifies that</p>
            <p className="font-heading text-5xl font-light mt-3 tracking-wide">{who}</p>
            <p className="mt-6 text-lg">has successfully completed</p>
            <p className="font-heading text-3xl uppercase tracking-[.15em] mt-2">{cert.name}</p>
            <p className="text-sm text-[#5E5E5E] mt-3 max-w-xl mx-auto">{cert.description}</p>
          </div>
          <div className="w-full flex justify-between text-sm text-[#5E5E5E]">
            <div className="text-left"><p>Issued {fmtDate(c.issued_at)}</p>{c.expires_at && <p>Valid until {fmtDate(c.expires_at)}</p>}</div>
            <div className="text-right"><p>Certificate no.</p><p className="font-mono text-[#1E1E1E]">{c.certificate_no}</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}
