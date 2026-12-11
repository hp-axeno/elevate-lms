'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { Spinner, toast, useConfirm } from '@/components/ui';
import { buildHtml } from '@/lib/explainer/package';
import { totalSeconds, type ExplainerDef } from '@/lib/explainer/types';
import { renderDefinition } from '@/lib/explainer/visuals';

/** The animated, voiced Quick overview that learners watch at the top of the course page. Built from the saved scenes, so nothing is invented. */
export function OverviewTab({ moduleId, overview, dirty, locked }: { moduleId: string; overview: ExplainerDef | null; dirty: boolean; locked: boolean }) {
  const router = useRouter(); const { confirm, node } = useConfirm();
  const [def, setDef] = useState<ExplainerDef | null>(overview); const [busy, setBusy] = useState(false);
  const srcDoc = useMemo(() => (def ? buildHtml(renderDefinition(def), { standard: 'auto', inline: true }) : ''), [def]);
  async function build() {
    if (def && !(await confirm('Rebuild the quick overview from the scenes as they are now? The current overview, including any hand edits, is replaced.', true))) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/studio/modules/${moduleId}/overview`, { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(j.error ?? 'The quick overview could not be built. Try again.');
      setDef(j.definition); toast.success('Quick overview built from the scenes.'); router.refresh();
    } catch { toast.error('Could not reach the server. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  const mins = def ? Math.max(1, Math.round(totalSeconds(def) / 60)) : 0;
  return (
    <div className="space-y-4 max-w-4xl">
      {node}
      <div className="card p-5 space-y-3">
        <div>
          <h2 className="text-lg font-light">Quick overview</h2>
          <p className="text-sm text-muted mt-1">A short animated video with a voice-over, shown at the top of the course page. It is built from this course&apos;s own scenes: it shortens the text but never adds facts.</p>
        </div>
        {dirty && <p className="text-sm text-warning">You have unsaved changes. Save first, so the overview includes them.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" onClick={build} disabled={busy || dirty || locked}>{busy ? <Spinner /> : <Sparkles className="h-4 w-4" />}{def ? 'Rebuild from scenes' : 'Create from scenes'}</button>
          {def && <span className="text-sm text-muted">{def.scenes.length} scenes · about {mins} min</span>}
          {locked && <span className="text-sm text-muted">Locked while the course is in review.</span>}
        </div>
      </div>
      {def
        ? <div className="card p-3 overflow-hidden"><iframe title={`Quick overview: ${def.title}`} srcDoc={srcDoc} className="block w-full border-0 bg-[#0F1A22] rounded-brand" style={{ height: 520 }} allow="autoplay; fullscreen" allowFullScreen /></div>
        : <div className="card p-8 text-center text-sm text-muted">No quick overview yet. Create one from the scenes, then play it here to check it.</div>}
    </div>
  );
}
