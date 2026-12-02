'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Star, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { ReviewPanel } from '@/components/review-panel';
import { DEFAULT_QUIZ_TEMPLATE, mergeQuizTemplate, type QuizTemplate } from '@/lib/gamification/templates';
import { QuizPlayer } from '@/components/quiz-player';
import { BadgeIcon, BADGE_ICONS } from '@/components/badge-icon';
import { Field, Modal, Switch, Tabs, toast, Select } from '@/components/ui';
import type { Question } from '@/lib/types';

const SAMPLE: Question[] = [
  { id: 'p1', type: 'mcq', prompt: 'Which Defender body offers space for up to eight seats?', options: [{ id: 'a', text: '90' }, { id: 'b', text: '110' }, { id: 'c', text: '130' }, { id: 'd', text: 'All of them' }], time_sec: 20 },
  { id: 'p2', type: 'true_false', prompt: 'A mild hybrid must be plugged in every night.', options: [{ id: 'a', text: 'True' }, { id: 'b', text: 'False' }], time_sec: 15 },
  { id: 'p3', type: 'multi', prompt: 'Which of these need to be plugged in to charge?', options: [{ id: 'a', text: 'MHEV' }, { id: 'b', text: 'PHEV' }, { id: 'c', text: 'BEV' }], time_sec: 25 },
];
const KEY: Record<string, unknown> = { p1: 'c', p2: 'b', p3: ['b', 'c'] };
const CRITERIA = ['modules_completed', 'perfect_scores', 'streak_days', 'xp', 'challenges_won', 'mandatory_on_time', 'helpful_replies', 'catalogues_completed', 'competitions_won'];
type Badge = { id: string; key: string; name: string; description: string; icon: string; color: string; criteria: { type: string; threshold: number }; xp_reward: number; is_active: boolean };
type Tpl = { id: string; name: string; kind: string; config: QuizTemplate; is_default: boolean; version_no: number };

export function GamificationAdmin({ settings, badges, templates, orgId }: { settings: Record<string, any>; badges: Badge[]; templates: Tpl[]; orgId: string }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [tab, setTab] = useState<'designer' | 'points' | 'levels' | 'badges'>('designer');
  const [points, setPoints] = useState<Record<string, number>>(settings?.points ?? {});
  const [levels, setLevels] = useState<{ level: number; title: string; xp: number }[]>(settings?.levels ?? []);
  const [flags, setFlags] = useState({ normalize_by_size: settings?.normalize_by_size ?? true, combo_enabled: settings?.combo_enabled ?? true, daily_xp_cap: settings?.daily_xp_cap ?? 2000 });
  const quizTpls = templates.filter((t) => t.kind === 'quiz_player');
  const [tplId, setTplId] = useState(quizTpls.find((t) => t.is_default)?.id ?? quizTpls[0]?.id ?? 'new');
  const cur = quizTpls.find((t) => t.id === tplId);
  const [tpl, setTpl] = useState<QuizTemplate>(mergeQuizTemplate(cur?.config)); const [tplName, setTplName] = useState(cur?.name ?? 'New template'); const [previewKey, setPreviewKey] = useState(0);
  const [badge, setBadge] = useState<Partial<Badge> | null>(null);
  const set = <K extends keyof QuizTemplate>(k: K, v: Partial<QuizTemplate[K]>) => { setTpl((t) => ({ ...t, [k]: { ...t[k], ...v } })); };

  async function saveSettings() {
    const bad = levels.some((l, i) => i > 0 && l.xp <= levels[i - 1]!.xp);
    if (bad) return toast.error('Level XP thresholds must increase');
    const { error } = await sb.from('gamification_settings').update({ points, levels, ...flags, updated_at: new Date().toISOString() }).eq('org_id', orgId);
    if (error) toast.error(error.message); else { toast.success('Saved'); router.refresh(); }
  }
  async function saveTpl(asDefault: boolean) {
    const row = { org_id: orgId, name: tplName, kind: 'quiz_player', config: tpl, version_no: (cur?.version_no ?? 0) + 1, updated_at: new Date().toISOString() };
    if (asDefault) await sb.from('gamification_templates').update({ is_default: false }).eq('org_id', orgId).eq('kind', 'quiz_player');
    const { data, error } = cur ? await sb.from('gamification_templates').update({ ...row, ...(asDefault ? { is_default: true } : {}) }).eq('id', cur.id).select('id').single()
      : await sb.from('gamification_templates').insert({ ...row, is_default: asDefault }).select('id').single();
    if (error) return toast.error(error.message); toast.success(asDefault ? 'Saved and set as default' : 'Template saved'); setTplId(data.id); router.refresh();
  }
  async function saveBadge() {
    if (!badge?.name || !badge.criteria) return;
    const row = { org_id: orgId, key: badge.key || badge.name.toLowerCase().replace(/\W+/g, '_'), name: badge.name, description: badge.description ?? '', icon: badge.icon ?? 'award', color: badge.color ?? '#27455C', criteria: badge.criteria, xp_reward: badge.xp_reward ?? 0, is_active: badge.is_active ?? true };
    const { error } = badge.id ? await sb.from('badges').update(row).eq('id', badge.id) : await sb.from('badges').insert(row);
    if (error) toast.error(error.message); else { toast.success('Badge saved'); setBadge(null); router.refresh(); }
  }
  return (
    <div className="space-y-4">
      <Tabs tabs={[{ id: 'designer', label: 'Quiz template designer' }, { id: 'points', label: 'Points & rules' }, { id: 'levels', label: 'Levels' }, { id: 'badges', label: `Badges (${badges.length})` }]} value={tab} onChange={setTab} />
      {tab === 'designer' && (
        <div className="grid xl:grid-cols-[380px_1fr] gap-6">
          <div className="card p-4 space-y-4">
            <div className="flex gap-2"><Select className="input" value={tplId} onChange={(e) => { const t = quizTpls.find((x) => x.id === e.target.value); setTplId(e.target.value); setTpl(mergeQuizTemplate(t?.config ?? DEFAULT_QUIZ_TEMPLATE)); setTplName(t?.name ?? 'New template'); setPreviewKey((k) => k + 1); }}>
              {quizTpls.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_default ? ' (default)' : ''}</option>)}<option value="new">+ New template</option></Select></div>
            <Field label="Template name"><input className="input" value={tplName} onChange={(e) => setTplName(e.target.value)} /></Field>
            <p className="label">Theme</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Background"><Select className="input" value={tpl.theme.background} onChange={(e) => set('theme', { background: e.target.value as QuizTemplate['theme']['background'] })}><option value="gradient">Gradient</option><option value="solid">Solid</option></Select></Field>
              <Field label="Cards"><Select className="input" value={tpl.theme.card} onChange={(e) => set('theme', { card: e.target.value as 'glass' | 'solid' })}><option value="glass">Glass</option><option value="solid">Solid white</option></Select></Field>
              {(['from', 'to', 'accent', 'text'] as const).map((k) => <Field key={k} label={k}><input type="color" className="input !p-1" value={tpl.theme[k]} onChange={(e) => set('theme', { [k]: e.target.value })} /></Field>)}
            </div>
            <p className="label">Timer & combos</p>
            <Switch checked={tpl.timer.enabled} onChange={(v) => set('timer', { enabled: v })} label="Countdown timer" />
            <div className="grid grid-cols-2 gap-2"><Field label="Seconds / question"><input type="number" min={5} className="input" value={tpl.timer.per_question_sec} onChange={(e) => set('timer', { per_question_sec: +e.target.value })} /></Field>
              <Field label="Timer style"><Select className="input" value={tpl.timer.style} onChange={(e) => set('timer', { style: e.target.value as 'ring' | 'bar' })}><option value="ring">Ring</option><option value="bar">Bar</option></Select></Field></div>
            <Switch checked={tpl.combo.enabled} onChange={(v) => set('combo', { enabled: v })} label="Combo multiplier" />
            <div className="grid grid-cols-3 gap-2"><Field label="Label"><input className="input" value={tpl.combo.label} onChange={(e) => set('combo', { label: e.target.value })} /></Field><Field label="Step"><input type="number" step={0.25} className="input" value={tpl.combo.step} onChange={(e) => set('combo', { step: +e.target.value })} /></Field><Field label="Max ×"><input type="number" className="input" value={tpl.combo.max} onChange={(e) => set('combo', { max: +e.target.value })} /></Field></div>
            <p className="label">Feedback & layout</p>
            <Switch checked={tpl.feedback.show_explanation} onChange={(v) => set('feedback', { show_explanation: v })} label="Show explanation after each answer" />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Correct animation"><Select className="input" value={tpl.feedback.correct_anim} onChange={(e) => set('feedback', { correct_anim: e.target.value as 'pop' })}><option value="pop">Pop</option><option value="pulse">Pulse</option><option value="none">None</option></Select></Field>
              <Field label="Wrong animation"><Select className="input" value={tpl.feedback.wrong_anim} onChange={(e) => set('feedback', { wrong_anim: e.target.value as 'shake' })}><option value="shake">Shake</option><option value="none">None</option></Select></Field>
              <Field label="Options"><Select className="input" value={tpl.layout.option_style} onChange={(e) => set('layout', { option_style: e.target.value as 'tiles' | 'list' })}><option value="tiles">Tiles</option><option value="list">List</option></Select></Field>
              <div className="pt-6"><Switch checked={tpl.layout.show_points_popup} onChange={(v) => set('layout', { show_points_popup: v })} label="Points pop-up" /></div></div>
            <Field label="Intro title"><input className="input" value={tpl.layout.intro_title} onChange={(e) => set('layout', { intro_title: e.target.value })} /></Field>
            <Field label="Intro subtitle"><input className="input" value={tpl.layout.intro_subtitle} onChange={(e) => set('layout', { intro_subtitle: e.target.value })} /></Field>
            <p className="label">Celebration</p>
            <Switch checked={tpl.celebration.confetti} onChange={(v) => set('celebration', { confetti: v })} label="Confetti on pass" />
            <Field label="Pass message"><input className="input" value={tpl.celebration.pass_message} onChange={(e) => set('celebration', { pass_message: e.target.value })} /></Field>
            <Field label="Fail message"><input className="input" value={tpl.celebration.fail_message} onChange={(e) => set('celebration', { fail_message: e.target.value })} /></Field>
            <div className="flex gap-2 pt-2"><button className="btn-outline" onClick={() => saveTpl(false)}>Save</button><button className="btn-primary" onClick={() => saveTpl(true)}><Star className="h-4 w-4" />Save as default</button></div>
            {cur && <div className="pt-2 border-t border-line"><p className="label">Review and approval</p><ReviewPanel compact entityType="gamification_template" entityId={cur.id} status={(cur as Tpl & { status?: string }).status ?? 'published'} beforeSubmit={async () => { await saveTpl(false); return true; }} /></div>}
          </div>
          <div className="xl:sticky xl:top-20 h-fit space-y-2">
            <div className="flex justify-between items-center"><p className="eyebrow">Live preview — try it</p><button className="btn-ghost btn-sm" onClick={() => setPreviewKey((k) => k + 1)}>Restart preview</button></div>
            <QuizPlayer key={previewKey + JSON.stringify(tpl)} questions={SAMPLE} template={tpl} title="Preview"
              onAnswer={async (q, r) => { const k = KEY[q.id]; const ok = JSON.stringify(Array.isArray(r) ? [...(r as string[])].sort() : r) === JSON.stringify(k); return { correct: ok, answer: Array.isArray(k) ? k : [k], explanation: 'Sample explanation shown to learners.' }; }}
              onFinish={() => toast.success(tpl.celebration.pass_message)} />
          </div>
        </div>
      )}
      {tab === 'points' && (
        <div className="card p-5 space-y-4 max-w-3xl">
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">{Object.entries(points).map(([k, v]) => <Field key={k} label={k.replace(/_/g, ' ')}><input type="number" min={0} className="input" value={v} onChange={(e) => setPoints({ ...points, [k]: +e.target.value })} /></Field>)}</div>
          <Switch checked={flags.normalize_by_size} onChange={(v) => setFlags({ ...flags, normalize_by_size: v })} label="Normalise unit leaderboards by headcount (GM-6)" />
          <Switch checked={flags.combo_enabled} onChange={(v) => setFlags({ ...flags, combo_enabled: v })} label="Award combo bonus XP" />
          <Field label="Daily XP cap per learner (anti-farming)"><input type="number" className="input w-40" value={flags.daily_xp_cap} onChange={(e) => setFlags({ ...flags, daily_xp_cap: +e.target.value })} /></Field>
          <button className="btn-primary" onClick={saveSettings}>Save rules</button>
        </div>
      )}
      {tab === 'levels' && (
        <div className="card p-5 space-y-2 max-w-xl">
          {levels.map((l, i) => <div key={i} className="grid grid-cols-[60px_1fr_120px_auto] gap-2 items-center"><span className="text-sm text-muted">L{l.level}</span>
            <input className="input" value={l.title} onChange={(e) => setLevels(levels.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
            <input type="number" className="input" value={l.xp} disabled={i === 0} onChange={(e) => setLevels(levels.map((x, k) => (k === i ? { ...x, xp: +e.target.value } : x)))} />
            <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => setLevels(levels.filter((_, k) => k !== i).map((x, k) => ({ ...x, level: k + 1 })))} aria-label="Remove level"><Trash2 className="h-3.5 w-3.5" /></button></div>)}
          <div className="flex gap-2 pt-2"><button className="btn-outline btn-sm" onClick={() => setLevels([...levels, { level: levels.length + 1, title: 'New level', xp: (levels.at(-1)?.xp ?? 0) + 1000 }])}><Plus className="h-3.5 w-3.5" />Level</button><button className="btn-primary btn-sm" onClick={saveSettings}>Save levels</button></div>
        </div>
      )}
      {tab === 'badges' && (
        <div className="space-y-3">
          <button className="btn-primary" onClick={() => setBadge({ icon: 'award', color: '#27455C', criteria: { type: 'modules_completed', threshold: 1 }, xp_reward: 20, is_active: true })}><Plus className="h-4 w-4" />New badge</button>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{badges.map((b) => (
            <button key={b.id} onClick={() => setBadge(b)} className={`card p-4 text-left hover:shadow-lift ${b.is_active ? '' : 'opacity-50'}`}>
              <span className="h-12 w-12 rounded-full flex items-center justify-center text-white" style={{ background: b.color }}><BadgeIcon name={b.icon} className="h-6 w-6" /></span>
              <p className="font-medium mt-2">{b.name}</p><p className="text-xs text-muted">{b.criteria.type.replace(/_/g, ' ')} ≥ {b.criteria.threshold} · +{b.xp_reward} XP</p></button>))}</div>
        </div>
      )}
      <Modal open={!!badge} onClose={() => setBadge(null)} title={badge?.id ? 'Edit badge' : 'New badge'} footer={<button className="btn-primary" onClick={saveBadge}>Save</button>}>
        {badge && <div className="grid grid-cols-2 gap-3">
          <Field label="Name" className="col-span-2"><input className="input" value={badge.name ?? ''} onChange={(e) => setBadge({ ...badge, name: e.target.value })} /></Field>
          <Field label="Description" className="col-span-2"><input className="input" value={badge.description ?? ''} onChange={(e) => setBadge({ ...badge, description: e.target.value })} /></Field>
          <Field label="Rule"><Select className="input" value={badge.criteria?.type} onChange={(e) => setBadge({ ...badge, criteria: { ...badge.criteria!, type: e.target.value } })}>{CRITERIA.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}</Select></Field>
          <Field label="Threshold"><input type="number" min={1} className="input" value={badge.criteria?.threshold} onChange={(e) => setBadge({ ...badge, criteria: { ...badge.criteria!, threshold: +e.target.value } })} /></Field>
          <Field label="Icon"><Select className="input" value={badge.icon} onChange={(e) => setBadge({ ...badge, icon: e.target.value })}>{BADGE_ICONS.map((i) => <option key={i}>{i}</option>)}</Select></Field>
          <Field label="Colour"><input type="color" className="input !p-1" value={badge.color} onChange={(e) => setBadge({ ...badge, color: e.target.value })} /></Field>
          <Field label="XP reward"><input type="number" min={0} className="input" value={badge.xp_reward} onChange={(e) => setBadge({ ...badge, xp_reward: +e.target.value })} /></Field>
          <div className="pt-6"><Switch checked={badge.is_active ?? true} onChange={(v) => setBadge({ ...badge, is_active: v })} label="Active" /></div>
          <div className="col-span-2 flex items-center gap-3 card p-3"><span className="h-14 w-14 rounded-full flex items-center justify-center text-white animate-pop" style={{ background: badge.color }}><BadgeIcon name={badge.icon ?? 'award'} className="h-7 w-7" /></span><div><p className="font-medium">{badge.name || 'Badge name'}</p><p className="text-xs text-muted">{badge.description}</p></div></div>
        </div>}
      </Modal>
    </div>
  );
}
