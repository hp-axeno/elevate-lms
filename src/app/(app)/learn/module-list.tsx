import Link from 'next/link';
import { courseUrl } from '@/lib/urls';
import { CheckCircle2, Circle, Clock, Lock, PlayCircle, XCircle } from 'lucide-react';

export type ModuleRow = { id: string; slug?: string | null; title: string; duration_min: number; topic: string | null; status: 'not_started' | 'in_progress' | 'completed' | 'failed'; score: number | null; minutes: number; locked: boolean };

export function ModuleList({ rows }: { rows: ModuleRow[] }) {
  return (
    <ol className="card divide-y divide-line">
      {rows.map((m, i) => {
        const Icon = m.locked ? Lock : m.status === 'completed' ? CheckCircle2 : m.status === 'failed' ? XCircle : m.status === 'in_progress' ? PlayCircle : Circle;
        const color = m.status === 'completed' ? 'text-success' : m.status === 'failed' ? 'text-danger' : m.status === 'in_progress' ? 'text-accent' : 'text-muted';
        return (
          <li key={m.id}>
            <Link href={courseUrl(m)} className="flex items-center gap-4 p-4 hover:bg-ink/[.02]">
              <span className="text-xs text-muted w-5 text-right">{i + 1}</span>
              <Icon className={`h-5 w-5 shrink-0 ${color}`} />
              <div className="flex-1 min-w-0"><p className="font-medium truncate">{m.title}</p>
                <p className="text-xs text-muted flex items-center gap-2"><span className="flex items-center gap-1"><Clock className="h-3 w-3" />{m.duration_min} min</span>{m.topic && <span>· {m.topic}</span>}{m.locked && <span>· Complete the prerequisite first</span>}</p></div>
              <div className="text-right text-xs">
                <p className="capitalize">{m.status.replace('_', ' ')}</p>
                {m.score != null && <p className="text-muted">{m.score}% · {m.minutes} min spent</p>}
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

type Att = { module_id: string; completion_status: string; success_status: string; score_scaled: number | null; total_time_sec: number; attempt_no: number };
export function statusFor(moduleId: string, attempts: Att[]): Pick<ModuleRow, 'status' | 'score' | 'minutes'> {
  const mine = attempts.filter((a) => a.module_id === moduleId);
  const minutes = Math.round(mine.reduce((s, a) => s + a.total_time_sec, 0) / 60);
  const passed = mine.find((a) => a.success_status === 'passed');
  if (passed) return { status: 'completed', score: Math.round(Number(passed.score_scaled) * 100), minutes };
  const latest = mine.sort((a, b) => b.attempt_no - a.attempt_no)[0];
  if (!latest) return { status: 'not_started', score: null, minutes };
  if (latest.completion_status === 'incomplete') return { status: 'in_progress', score: null, minutes };
  return { status: 'failed', score: latest.score_scaled == null ? null : Math.round(Number(latest.score_scaled) * 100), minutes };
}
