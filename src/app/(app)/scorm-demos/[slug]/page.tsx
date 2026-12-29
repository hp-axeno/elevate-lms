import { notFound } from 'next/navigation';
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
      <ScormDemoFrame src={demoUrl(d.slug)} title={d.title} backHref="/scorm-demos" />
    </div>
  );
}
