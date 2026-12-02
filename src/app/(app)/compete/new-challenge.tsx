'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Swords } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Avatar, Field, Modal, Select, Spinner, toast } from '@/components/ui';
import { cn } from '@/lib/utils';

type P = { id: string; full_name: string; unit_name: string | null; job_title: string | null };
export function NewChallenge({ modules, catalogues }: { modules: { id: string; title: string }[]; catalogues: { id: string; title: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [people, setPeople] = useState<P[]>([]); const [who, setWho] = useState<P | null>(null);
  const [src, setSrc] = useState(''); const [count, setCount] = useState(5); const [time, setTime] = useState(90); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function reset() { setQ(''); setWho(null); setSrc(''); setCount(5); setTime(90); setBusy(false); }
  function close() { setOpen(false); reset(); trigger.current?.focus(); }

  useEffect(() => {
    if (!open) return;
    let live = true; setLoading(true);
    const h = setTimeout(async () => {
      const { data: { user } } = await supabaseBrowser().auth.getUser();
      let r = supabaseBrowser().from('people_directory').select('id,full_name,unit_name,job_title').order('full_name').limit(20);
      if (user) r = r.neq('id', user.id);
      if (q.trim()) r = r.ilike('full_name', `%${q.trim()}%`);
      const { data } = await r;
      if (live) { setPeople((data ?? []) as P[]); setLoading(false); }
    }, 200);
    return () => { live = false; clearTimeout(h); };
  }, [q, open]);

  async function send() {
    if (!who || busy) return; setBusy(true);
    const [kind, id] = src.split(':');
    const { data, error } = await supabaseBrowser().rpc('create_challenge', { p_opponent: who.id, p_module: kind === 'm' ? id : null, p_catalogue: kind === 'c' ? id : null, p_count: count, p_time_limit: time });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Challenge sent to ${who.full_name}`); setOpen(false); reset(); router.push(`/compete/challenge/${data}`);
  }
  return (
    <>
      <button ref={trigger} className="btn-primary" onClick={() => setOpen(true)}><Swords className="h-4 w-4" />Challenge a colleague</button>
      <Modal open={open} onClose={close} title="New challenge" size="sm"
        footer={<><button className="btn-outline" onClick={close}>Cancel</button><button className="btn-primary" disabled={!who || busy} onClick={send}>{busy ? <Spinner /> : <Swords className="h-4 w-4" />}Send challenge</button></>}>
        <div className="space-y-4">
          <Field label="Opponent" hint={who ? undefined : 'Choose one colleague to duel.'}>
            <input className="input" placeholder="Search colleagues…" value={q} onChange={(e) => setQ(e.target.value)} data-autofocus aria-label="Search colleagues" />
          </Field>
          {who && (
            <p className="text-sm flex items-center gap-2" aria-live="polite"><Check className="h-4 w-4 text-success" />Challenging <span className="font-medium">{who.full_name}</span>
              <button type="button" className="text-accent underline underline-offset-2 text-xs" onClick={() => setWho(null)}>Clear</button></p>)}
          <ul className="max-h-48 overflow-y-auto overscroll-contain divide-y divide-line border border-line rounded-brand bg-surface" aria-label="Colleagues">
            {loading && people.length === 0 && <li className="p-3 text-sm text-muted flex items-center gap-2"><Spinner />Searching…</li>}
            {!loading && people.length === 0 && <li className="p-3 text-sm text-muted">No colleagues match “{q}”.</li>}
            {people.map((p) => {
              const on = who?.id === p.id;
              return (
                <li key={p.id}>
                  <button type="button" aria-pressed={on} onClick={() => setWho(p)}
                    className={cn('w-full flex items-center gap-3 px-3 py-2 text-left min-w-0 transition', on ? 'bg-accent/10 shadow-[inset_3px_0_0_rgb(var(--c-accent))]' : 'hover:bg-ink/5')}>
                    <Avatar name={p.full_name} size={28} />
                    <span className="min-w-0 flex-1 text-sm"><span className={cn('block truncate', on && 'font-medium')}>{p.full_name}</span>
                      <span className="block text-xs text-muted truncate">{[p.job_title, p.unit_name].filter(Boolean).join(' · ')}</span></span>
                    {on && <Check className="h-4 w-4 text-accent shrink-0" aria-hidden />}
                  </button>
                </li>);
            })}
          </ul>
          <Field label="Topic">
            <Select value={src} onChange={(e) => setSrc(e.target.value)}>
              <option value="">Mixed – all published content</option>
              <optgroup label="Catalogues">{catalogues.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.title}</option>)}</optgroup>
              <optgroup label="Modules">{modules.map((m) => <option key={m.id} value={`m:${m.id}`}>{m.title}</option>)}</optgroup>
            </Select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Questions"><Select value={count} onChange={(e) => setCount(+e.target.value)}>{[3, 5, 7, 10].map((n) => <option key={n}>{n}</option>)}</Select></Field>
            <Field label="Time limit"><Select value={time} onChange={(e) => setTime(+e.target.value)}>{[60, 90, 120, 180].map((n) => <option key={n} value={n}>{n} seconds</option>)}</Select></Field>
          </div>
          <p className="text-xs text-muted">You both answer the same questions under the same rules. Score = accuracy plus a speed bonus.</p>
        </div>
      </Modal>
    </>
  );
}
