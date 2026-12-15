import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { demoBySlug, demoUrl } from '@/lib/scorm-demos';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const d = demoBySlug((await params).slug);
  return { title: d ? d.title : 'SCORM demo' };
}

export default async function ScormDemo({ params }: { params: Promise<{ slug: string }> }) {
  await requireSession();
  const d = demoBySlug((await params).slug);
  if (!d) notFound();
  return (
    <div>
      <Link href="/scorm-demos" className="inline-flex items-center gap-1 text-sm text-muted hover:text-text mb-3"><ArrowLeft size={14} aria-hidden="true" /> All SCORM demos</Link>
      <p className="eyebrow mb-1">{d.style}</p>
      <h1 className="text-[23px] md:text-[30px] leading-[1.2] font-light mb-4">{d.title}</h1>
      <iframe src={demoUrl(d.slug)} title={d.title} className="w-full h-[78vh] min-h-[520px] rounded-card border border-line bg-white" allow="fullscreen" />
      <p className="text-sm text-muted mt-3">Preview mode: your result is not saved. Upload the course zip in Studio to track results.</p>
    </div>
  );
}
