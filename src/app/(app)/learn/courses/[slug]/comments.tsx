'use client';
import { useEffect, useMemo, useState } from 'react';
import { Flag, MessageSquare, Pin, ThumbsUp, Trash2, EyeOff, Eye, CheckCircle2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Avatar, Spinner, toast } from '@/components/ui';
import { cn, relTime } from '@/lib/utils';

type C = { id: string; parent_id: string | null; author_id: string; body: string; status: string; is_pinned: boolean; is_answered: boolean; helpful_count: number; created_at: string; mentions: string[] };
type P = { id: string; full_name: string; avatar_url: string | null; job_title: string | null; unit_name: string | null };

export function Comments({ moduleId, me }: { moduleId: string; me: { id: string; orgId: string; canModerate: boolean } }) {
  const sb = supabaseBrowser();
  const [items, setItems] = useState<C[]>([]);
  const [people, setPeople] = useState<Record<string, P>>({});
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  async function load() {
    const [{ data: c }, { data: r }] = await Promise.all([
      sb.from('comments').select('*').eq('module_id', moduleId).order('created_at'),
      sb.from('comment_reactions').select('comment_id').eq('user_id', me.id).eq('kind', 'helpful'),
    ]);
    const list = (c ?? []) as C[]; setItems(list); setMine(new Set((r ?? []).map((x) => x.comment_id)));
    const ids = [...new Set(list.map((x) => x.author_id))];
    if (ids.length) { const { data: p } = await sb.from('people_directory').select('*').in('id', ids); setPeople(Object.fromEntries((p ?? []).map((x: P) => [x.id, x]))); }
    setLoading(false);
  }
  useEffect(() => {
    load();
    const ch = sb.channel('c-' + moduleId).on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `module_id=eq.${moduleId}` }, load).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [moduleId]); // eslint-disable-line react-hooks/exhaustive-deps

  const roots = useMemo(() => items.filter((c) => !c.parent_id).sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || +new Date(b.created_at) - +new Date(a.created_at)), [items]);
  const replies = (id: string) => items.filter((c) => c.parent_id === id);

  async function act(c: C, patch: Partial<C>, ok: string) {
    const { error } = await sb.from('comments').update(patch).eq('id', c.id);
    if (error) toast.error(error.message); else { toast.success(ok); load(); }
  }
  async function helpful(c: C) {
    const { error } = await sb.rpc('toggle_reaction', { p_comment: c.id, p_kind: 'helpful' });
    if (error) toast.error(error.message); else load();
  }
  async function report(c: C) {
    const reason = prompt('Why are you reporting this comment?'); if (!reason) return;
    const { error } = await sb.from('comment_reports').insert({ org_id: me.orgId, comment_id: c.id, reporter_id: me.id, reason });
    if (error) toast.error(error.code === '23505' ? 'You already reported this comment' : error.message); else toast.success('Reported to moderators');
  }

  const Item = ({ c, depth = 0 }: { c: C; depth?: number }) => {
    const p = people[c.author_id];
    const deleted = c.status === 'deleted';
    return (
      <div id={`c-${c.id}`} className={cn('flex gap-3', depth && 'ml-10 mt-3')}>
        <Avatar name={p?.full_name} url={p?.avatar_url} size={34} />
        <div className="flex-1 min-w-0">
          <div className={cn('rounded-brand p-3', c.is_pinned ? 'bg-accent/5 border border-accent/20' : 'bg-surface-alt/50', c.status === 'hidden' && 'opacity-60')}>
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-medium text-sm">{p?.full_name ?? 'Colleague'}</span>
              <span className="text-muted">{[p?.job_title, p?.unit_name].filter(Boolean).join(' · ')}</span>
              {c.is_pinned && <span className="chip bg-accent/10 text-accent"><Pin className="h-3 w-3" />Pinned</span>}
              {c.is_answered && <span className="chip bg-success/10 text-success"><CheckCircle2 className="h-3 w-3" />Answered</span>}
              {c.status === 'hidden' && <span className="chip bg-warning/15 text-warning">Hidden by moderator</span>}
            </div>
            <p className={cn('text-sm mt-1 whitespace-pre-line break-words', deleted && 'italic text-muted')}>{deleted ? 'This comment was deleted.' : c.body}</p>
          </div>
          {!deleted && (
            <div className="flex items-center gap-3 mt-1 text-xs text-muted flex-wrap">
              <span>{relTime(c.created_at)}</span>
              <button className={cn('flex items-center gap-1 hover:text-ink', mine.has(c.id) && 'text-accent')} onClick={() => helpful(c)} disabled={c.author_id === me.id}>
                <ThumbsUp className="h-3.5 w-3.5" />Helpful{c.helpful_count ? ` · ${c.helpful_count}` : ''}</button>
              {depth === 0 && <ReplyBox moduleId={moduleId} me={me} parent={c.id} onDone={load} people={people} />}
              {c.author_id !== me.id && <button className="flex items-center gap-1 hover:text-ink" onClick={() => report(c)}><Flag className="h-3.5 w-3.5" />Report</button>}
              {c.author_id === me.id && <button className="flex items-center gap-1 hover:text-danger" onClick={() => act(c, { status: 'deleted' }, 'Deleted')}><Trash2 className="h-3.5 w-3.5" />Delete</button>}
              {me.canModerate && <>
                <button className="flex items-center gap-1 hover:text-ink" onClick={() => act(c, { is_pinned: !c.is_pinned }, c.is_pinned ? 'Unpinned' : 'Pinned')}><Pin className="h-3.5 w-3.5" />{c.is_pinned ? 'Unpin' : 'Pin'}</button>
                {depth === 0 && <button className="flex items-center gap-1 hover:text-ink" onClick={() => act(c, { is_answered: !c.is_answered }, 'Updated')}><CheckCircle2 className="h-3.5 w-3.5" />{c.is_answered ? 'Unmark answered' : 'Mark answered'}</button>}
                <button className="flex items-center gap-1 hover:text-ink" onClick={() => act(c, { status: c.status === 'hidden' ? 'visible' : 'hidden' }, c.status === 'hidden' ? 'Restored' : 'Hidden')}>{c.status === 'hidden' ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{c.status === 'hidden' ? 'Restore' : 'Hide'}</button>
              </>}
            </div>
          )}
          {replies(c.id).map((r) => <Item key={r.id} c={r} depth={1} />)}
        </div>
      </div>
    );
  };

  return (
    <section aria-labelledby="discussion">
      <div className="flex items-center gap-2 mb-4"><MessageSquare className="h-5 w-5" /><h2 id="discussion" className="text-xl caps">Discussion</h2><span className="text-sm text-muted">({items.filter((c) => c.status === 'visible').length})</span></div>
      <Composer moduleId={moduleId} me={me} onDone={load} people={people} />
      <div className="space-y-5 mt-6">
        {loading ? <Spinner /> : roots.length === 0 ? <p className="text-sm text-muted">Be the first to ask a question or share a tip.</p> : roots.map((c) => <Item key={c.id} c={c} />)}
      </div>
    </section>
  );
}

function useMentions() {
  const [q, setQ] = useState<string | null>(null);
  const [list, setList] = useState<P[]>([]);
  useEffect(() => {
    if (q === null || q.length < 2) { setList([]); return; }
    const h = setTimeout(async () => {
      const { data } = await supabaseBrowser().from('people_directory').select('*').ilike('full_name', `%${q}%`).limit(6);
      setList((data ?? []) as P[]);
    }, 200);
    return () => clearTimeout(h);
  }, [q]);
  return { q, setQ, list };
}

function Composer({ moduleId, me, onDone, parent, autoFocus, onCancel }: { moduleId: string; me: { id: string; orgId: string }; onDone: () => void; parent?: string; people?: Record<string, P>; autoFocus?: boolean; onCancel?: () => void }) {
  const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [mentions, setMentions] = useState<P[]>([]);
  const m = useMentions();
  function onChange(v: string) {
    setBody(v);
    const at = v.match(/@([\p{L} ]{0,30})$/u); m.setQ(at ? at[1]!.trim() : null);
  }
  function pick(p: P) {
    setBody((b) => b.replace(/@([\p{L} ]{0,30})$/u, `@${p.full_name} `)); setMentions((x) => [...x.filter((y) => y.id !== p.id), p]); m.setQ(null);
  }
  async function post() {
    if (!body.trim()) return; setBusy(true);
    const ids = mentions.filter((p) => body.includes(`@${p.full_name}`)).map((p) => p.id);
    const { error } = await supabaseBrowser().from('comments').insert({ org_id: me.orgId, module_id: moduleId, author_id: me.id, parent_id: parent ?? null, body: body.trim(), mentions: ids });
    setBusy(false);
    if (error) toast.error(error.message); else { setBody(''); setMentions([]); onDone(); onCancel?.(); }
  }
  return (
    <div className="relative w-full">
      <textarea className="input min-h-[72px]" placeholder={parent ? 'Write a reply…' : 'Ask a question or share a practical tip… Use @ to mention a colleague.'} value={body} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)} maxLength={4000} aria-label="Comment" />
      {m.list.length > 0 && (
        <ul className="absolute z-20 card shadow-lift mt-1 w-72 max-h-60 overflow-auto">{m.list.map((p) => (
          <li key={p.id}><button className="w-full text-left px-3 py-2 hover:bg-ink/5 flex items-center gap-2" onClick={() => pick(p)}><Avatar name={p.full_name} size={24} /><span className="text-sm">{p.full_name}<span className="block text-[11px] text-muted">{p.unit_name}</span></span></button></li>))}</ul>
      )}
      <div className="flex justify-between items-center mt-2">
        <p className="text-[11px] text-muted">Keep it professional. No confidential commercial information.</p>
        <div className="flex gap-2">{onCancel && <button className="btn-ghost btn-sm" onClick={onCancel}>Cancel</button>}<button className="btn-primary btn-sm" onClick={post} disabled={busy || !body.trim()}>{busy ? <Spinner /> : parent ? 'Reply' : 'Post'}</button></div>
      </div>
    </div>
  );
}

function ReplyBox(props: { moduleId: string; me: { id: string; orgId: string }; parent: string; onDone: () => void; people: Record<string, P> }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="hover:text-ink" onClick={() => setOpen(true)}>Reply</button>;
  return <div className="w-full basis-full mt-2"><Composer {...props} autoFocus onCancel={() => setOpen(false)} /></div>;
}
