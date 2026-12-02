'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { passwordRules } from '@/lib/utils';


export default function Reset() {
  const router = useRouter(); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const ok = passwordRules(pw).every(([v]) => v);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    if (error) { setErr(error.message); setBusy(false); } else router.replace('/home');
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-2xl caps font-light">Choose a new password</h2>
      <input className="input h-11" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <ul className="text-xs space-y-1">{passwordRules(pw).map(([v, l]) => <li key={l} className={v ? 'text-success' : 'text-muted'}>{v ? '✓' : '○'} {l}</li>)}</ul>
      {err && <p className="text-sm text-danger">{err}</p>}
      <button className="btn-primary w-full" disabled={!ok || busy}>Save password</button>
    </form>
  );
}
