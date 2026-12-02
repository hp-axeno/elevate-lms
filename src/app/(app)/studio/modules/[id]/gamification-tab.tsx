'use client';
import { Award, Gauge, Shuffle, Sparkles, Timer, Trophy, Zap } from 'lucide-react';
import type { ModuleContent } from '@/lib/types';
import { BadgeIcon } from '@/components/badge-icon';
import { Field, Switch, Select } from '@/components/ui';

type G = { bonus_xp?: number; completion_badge_id?: string | null; leaderboard?: boolean };

/** Per-course gamification: quiz look and feel, completion rewards and quiz rules. */
export function GamificationTab({ module: m, set, templates, badges, quiz, onQuiz }: {
  module: Record<string, any>; set: (k: string, v: unknown) => void; templates: { id: string; name: string }[];
  badges: { id: string; name: string; icon: string; color: string }[]; quiz: ModuleContent['quiz']; onQuiz: (q: ModuleContent['quiz']) => void;
}) {
  const g: G = m.gamification ?? {};
  const put = (p: Partial<G>) => set('gamification', { ...g, ...p });
  const badge = badges.find((b) => b.id === g.completion_badge_id);
  const totalPoints = quiz.questions.reduce((a, q) => a + (q.points ?? 10), 0);
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6">
      <div className="space-y-6">
        <div className="card p-5 space-y-4">
          <p className="eyebrow flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" />Quiz experience</p>
          <Field label="Quiz player template" hint="Designed in Admin › Gamification: colours, timer, combos, animations and celebration.">
            <Select className="input" value={m.gamification_template_id ?? ''} onChange={(e) => set('gamification_template_id', e.target.value || null)}>
              <option value="">Organisation default</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Target quiz time in seconds (speed bonus)" hint="Finishing faster than this earns a speed bonus. 0 = 30 s per question."><input type="number" min={0} max={7200} className="input" value={quiz.time_limit_sec ?? 0} onChange={(e) => onQuiz({ ...quiz, time_limit_sec: +e.target.value || undefined })} /></Field>
            <div className="flex items-end pb-2"><Switch checked={!!quiz.shuffle} onChange={(v) => onQuiz({ ...quiz, shuffle: v })} label="Shuffle question order" /></div>
          </div>
          <div><p className="label">Points per question</p>
            <div className="max-h-64 overflow-auto divide-y divide-line border border-line rounded-brand">{quiz.questions.map((q, i) => (
              <div key={q.id} className="flex items-center gap-3 px-3 py-2 text-sm"><span className="w-6 text-muted">{i + 1}</span><span className="flex-1 truncate">{q.prompt || 'Untitled question'}</span>
                <input type="number" min={1} max={100} aria-label={`Points for question ${i + 1}`} className="input !h-8 !w-20" value={q.points ?? 10}
                  onChange={(e) => onQuiz({ ...quiz, questions: quiz.questions.map((x) => (x.id === q.id ? { ...x, points: Math.max(1, +e.target.value) } : x)) })} />
                <input type="number" min={0} max={600} aria-label={`Seconds for question ${i + 1}`} title="Seconds (0 = template default)" className="input !h-8 !w-20" value={q.time_sec ?? 0}
                  onChange={(e) => onQuiz({ ...quiz, questions: quiz.questions.map((x) => (x.id === q.id ? { ...x, time_sec: +e.target.value || undefined } : x)) })} /></div>))}
              {!quiz.questions.length && <p className="p-3 text-sm text-muted">Add questions in the Quiz tab.</p>}</div>
            <p className="text-xs text-muted mt-1">Second column: seconds allowed for that question (0 uses the template timer).</p></div>
        </div>
        <div className="card p-5 space-y-4">
          <p className="eyebrow flex items-center gap-1"><Trophy className="h-3.5 w-3.5" />Completion rewards</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Bonus XP for completing this course" hint="On top of the organisation's standard completion points."><input type="number" min={0} max={5000} className="input" value={g.bonus_xp ?? 0} onChange={(e) => put({ bonus_xp: Math.max(0, +e.target.value) })} /></Field>
            <Field label="Completion badge" hint="Awarded the first time a learner passes."><Select className="input" value={g.completion_badge_id ?? ''} onChange={(e) => put({ completion_badge_id: e.target.value || null })}>
              <option value="">No badge</option>{badges.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          </div>
          <Switch checked={g.leaderboard !== false} onChange={(v) => put({ leaderboard: v })} label="Invite learners to challenge a colleague after passing" />
        </div>
      </div>
      <aside className="card p-5 h-fit space-y-4 lg:sticky lg:top-20">
        <p className="eyebrow">What a learner can earn</p>
        <ul className="space-y-3 text-sm">
          <li className="flex gap-3"><Gauge className="h-5 w-5 text-accent" /><span><b>{totalPoints}</b> quiz points across {quiz.questions.length} questions, with combo multipliers for answer streaks</span></li>
          <li className="flex gap-3"><Zap className="h-5 w-5 text-accent" /><span>Standard completion XP, plus a perfect-score bonus</span></li>
          {(g.bonus_xp ?? 0) > 0 && <li className="flex gap-3"><Award className="h-5 w-5 text-gold" /><span><b>+{g.bonus_xp} XP</b> course bonus</span></li>}
          {badge && <li className="flex gap-3 items-center"><BadgeIcon name={badge.icon} className="h-5 w-5" style={{ color: badge.color }} /><span>Badge: <b>{badge.name}</b></span></li>}
          {quiz.time_limit_sec ? <li className="flex gap-3"><Timer className="h-5 w-5 text-muted" /><span>{Math.round(quiz.time_limit_sec / 60)} min target for the speed bonus</span></li> : null}
          {quiz.shuffle && <li className="flex gap-3"><Shuffle className="h-5 w-5 text-muted" /><span>Questions shuffled for every attempt</span></li>}
        </ul>
      </aside>
    </div>
  );
}
