import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { ScormDemoFrame } from '@/components/scorm-demo-frame';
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
      <div className="flex items-center gap-3 mb-1">
        <Link href="/scorm-demos" className="inline-flex items-center gap-1 text-sm text-muted hover:text-text shrink-0"><ArrowLeft size={14} aria-hidden="true" /> All demos</Link>
        <h1 className="text-lg md:text-2xl leading-tight font-light truncate">{d.title}</h1>
      </div>
      <ScormDemoFrame src={demoUrl(d.slug)} title={d.title} />
      <p className="text-sm text-muted mt-2">Preview mode: your result is not saved. Upload the course zip in Studio to track results.</p>
    </div>
  );
}
