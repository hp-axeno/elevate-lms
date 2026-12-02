import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';

export const metadata: Metadata = { title: 'Verify a certificate', robots: { index: false } };
const fmt = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Public: anyone holding a certificate number can confirm that it is genuine and still valid. */
export default async function Verify({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data } = await sb.rpc('verify_certificate', { p_no: decodeURIComponent(no).slice(0, 40) });
  const c = data as { learner: string; certification: string; issued_at: string; expires_at: string | null; valid: boolean; organisation: string; certificate_no: string } | null;
  return (
    <main className="min-h-screen bg-surface-alt flex items-center justify-center p-6">
      <div className="card max-w-lg w-full p-8 text-center">
        {!c ? <><ShieldAlert className="h-12 w-12 mx-auto text-danger" /><h1 className="text-2xl caps font-light mt-4">Certificate not found</h1><p className="text-muted mt-2">No certificate with number <b>{decodeURIComponent(no)}</b> exists. Check the number and try again.</p></>
          : <>{c.valid ? <CheckCircle2 className="h-12 w-12 mx-auto text-success" /> : <XCircle className="h-12 w-12 mx-auto text-warning" />}
            <p className="eyebrow mt-4">{c.valid ? 'Genuine and valid' : 'Genuine but expired'}</p>
            <h1 className="text-2xl caps font-light mt-2">{c.certification}</h1>
            <p className="mt-4 text-lg">Awarded to <b>{c.learner}</b></p>
            <p className="text-muted mt-1">by {c.organisation}</p>
            <dl className="grid grid-cols-2 gap-3 mt-6 text-sm text-left"><div className="card p-3"><dt className="text-muted text-xs">Issued</dt><dd>{fmt(c.issued_at)}</dd></div><div className="card p-3"><dt className="text-muted text-xs">{c.expires_at ? (c.valid ? 'Valid until' : 'Expired on') : 'Validity'}</dt><dd>{c.expires_at ? fmt(c.expires_at) : 'No expiry'}</dd></div>
              <div className="card p-3 col-span-2"><dt className="text-muted text-xs">Certificate number</dt><dd className="font-mono">{c.certificate_no}</dd></div></dl></>}
      </div>
    </main>
  );
}
