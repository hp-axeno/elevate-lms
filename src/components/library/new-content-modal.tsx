'use client';
import { BookOpen, FileText, HelpCircle, ClipboardCheck, Route, Library, Wand2 } from 'lucide-react';
import { Modal } from '@/components/ui';

export type NewKind = 'course' | 'page' | 'quiz' | 'assignment' | 'path' | 'wiki';
const OPTIONS: { kind: NewKind; title: string; text: string; icon: typeof BookOpen; colour: string; badge?: 'AI Powered' | 'New' }[] = [
  { kind: 'course', title: 'Course', text: 'Create and publish educational content for learners.', icon: BookOpen, colour: 'info' },
  { kind: 'page', title: 'Page', text: 'Create standalone pages containing educational content.', icon: FileText, colour: 'bronze', badge: 'AI Powered' },
  { kind: 'quiz', title: 'Quiz', text: "Create assessments that evaluate learners' understanding of the material.", icon: HelpCircle, colour: 'warning', badge: 'AI Powered' },
  { kind: 'assignment', title: 'Assignment', text: 'Create assignments for learners to do within a certain deadline.', icon: ClipboardCheck, colour: 'accent' },
  { kind: 'path', title: 'Learning Path', text: 'Create a structured and sequenced journey for learners to follow.', icon: Route, colour: 'game-1' },
  { kind: 'wiki', title: 'Wiki', text: 'Create a knowledge base where information related to the course is kept.', icon: Library, colour: 'success', badge: 'New' },
];

export function NewContentModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (k: NewKind) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Create new content" size="lg" footer={<button type="button" className="btn-outline" onClick={onClose}>Cancel</button>}>
      <ul className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => { const I = o.icon; return (
          <li key={o.kind}>
            <button type="button" onClick={() => onPick(o.kind)} className="flex h-full w-full flex-col gap-1.5 rounded-card border border-line bg-card p-3.5 text-left transition hover:border-accent hover:bg-ink/[.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 font-medium">
                  <span aria-hidden className="grid h-7 w-7 place-items-center rounded-brand text-white" style={{ backgroundColor: `rgb(var(--c-${o.colour}))` }}><I className="h-4 w-4" /></span>{o.title}
                </span>
                {o.badge && <span className={o.badge === 'New' ? 'rounded-full bg-ink px-2 py-0.5 text-[11px] text-bg' : 'inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] text-ink'}>{o.badge === 'AI Powered' && <Wand2 className="h-3 w-3" aria-hidden />}{o.badge}</span>}
              </span>
              <span className="text-[13px] text-muted">{o.text}</span>
            </button>
          </li>
        ); })}
      </ul>
    </Modal>
  );
}
