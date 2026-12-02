'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FileArchive, PlayCircle, RefreshCw } from 'lucide-react';
import type { ModuleContent } from '@/lib/types';
import { ScormImport } from '@/components/scorm-import';

/** Content tab for courses built from an imported SCORM package. */
export function ScormTab({ content, onChange, moduleId }: { content: ModuleContent; onChange: (c: ModuleContent) => void; moduleId: string }) {
  const [open, setOpen] = useState(false); const s = content.scorm!;
  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <div className="card p-6">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-brand game-gradient text-white flex items-center justify-center"><FileArchive className="h-7 w-7" /></div>
          <div className="flex-1"><p className="eyebrow">SCORM {s.version} package</p><h3 className="text-xl font-medium mt-1">{s.title}</h3>
            <p className="text-sm text-muted mt-1">Launch file <code className="text-xs bg-ink/5 px-1 rounded">{s.launch}</code> · {s.sco_count ?? 1} SCO{(s.sco_count ?? 1) > 1 ? 's' : ''} · {s.file_count ?? '—'} files</p></div>
        </div>
        <div className="flex flex-wrap gap-2 mt-6">
          <Link className="btn-primary" href={`/learn/courses/${moduleId}?preview=1`} target="_blank"><PlayCircle className="h-4 w-4" />Play in SCORM player</Link>
          <button className="btn-outline" onClick={() => setOpen(true)}><RefreshCw className="h-4 w-4" />Replace package</button>
          <button className="btn-ghost text-danger" onClick={() => { const { scorm: _s, ...rest } = content; onChange({ ...rest, scenes: rest.scenes.length ? rest.scenes : [{ id: 's1', type: 'title', title: s.title, body: 'Introduce the course here.', animation: 'zoom' }] }); }}>Convert to a scene-based course</button>
        </div>
      </div>
      <aside className="card p-5 text-sm space-y-2 h-fit">
        <p className="eyebrow">How tracking works</p>
        <p className="text-muted">The built-in player provides the full SCORM {s.version} run-time API. Completion, pass/fail, score, time, bookmark (resume) and question-level answers are stored on the learner’s attempt and feed reports, certificates, XP and badges.</p>
      </aside>
      <ScormImport moduleId={moduleId} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
