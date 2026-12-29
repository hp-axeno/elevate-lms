import Link from 'next/link';
import { Clock, PlayCircle } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { PageHeader } from '@/components/ui';
import { SCORM_DEMOS } from '@/lib/scorm-demos';

export const metadata = { title: 'SCORM demos' };

export default async function ScormDemos() {
  await requireSession();
  return (
    <div>
      <PageHeader eyebrow="Demos" title="SCORM demos" subtitle="Twelve short SCORM courses, one for each style of interaction. Here they run in preview mode, so results are not saved." />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SCORM_DEMOS.map((d, i) => (
          <li key={d.slug}>
            <Link href={`/scorm-demos/${d.slug}`} className="card p-5 h-full flex flex-col gap-3 hover:border-accent focus-visible:outline focus-visible:outline-2">
              <span className="eyebrow">{i + 1}. {d.style}</span>
              <span className="text-lg leading-snug">{d.title}</span>
              <span className="mt-auto flex items-center gap-4 text-sm text-muted">
                <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden="true" /> {d.minutes} min</span>
                <span className="inline-flex items-center gap-1 text-accent"><PlayCircle size={14} aria-hidden="true" /> Open</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
