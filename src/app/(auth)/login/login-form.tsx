'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Spinner } from '@/components/ui';

// Optional. Set NEXT_PUBLIC_SAMPLE_PASSWORD (with NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=true) on a demo site so the buttons also fill the password. There is no built-in default.
const SAMPLE_PASSWORD = process.env.NEXT_PUBLIC_SAMPLE_PASSWORD ?? '';
const SAMPLE_ACCOUNTS = [
  ['Learner (Sales Consultant)', 'arjun@elevatelms.com'], ['Team Leader', 'rohit@elevatelms.com'], ['Dealer Principal', 'anand@elevatelms.com'],
  ['Regional Manager', 'sunita@elevatelms.com'], ['National Head', 'vikram@elevatelms.com'], ['Course Author', 'priya@elevatelms.com'],
  ['Brand & Training Lead', 'anita@elevatelms.com'], ['Platform Admin', 'sanjay@elevatelms.com'],
];

export function LoginForm({ next, samples }: { next: string; samples: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      setErr(error.message.includes('Invalid') ? 'That email and password combination is not recognised.' : error.message);
      setBusy(false); return;
    }
    await fetch('/api/public/audit-login', { method: 'POST' }).catch(() => undefined);
    router.replace(next); router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div>
        <p className="eyebrow">Welcome back</p>
        <h2 className="text-3xl font-light caps mt-1">Sign in</h2>
      </div>
      <div>
        <label className="label" htmlFor="email">Work email</label>
        <input id="email" className="input h-11" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <div className="flex justify-between"><label className="label" htmlFor="password">Password</label><Link href="/forgot-password" className="text-xs text-accent">Forgot password?</Link></div>
        <div className="relative">
          <input id="password" className="input h-11 pr-10" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="absolute right-2 top-2.5 text-muted" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button className="btn-primary w-full h-11" disabled={busy || !email || !password}>{busy ? <Spinner /> : 'Sign in'}</button>
      {samples && (
        <div className="pt-4 border-t border-line">
          <p className="eyebrow mb-2">Sample accounts (demo only)</p>
          <div className="grid grid-cols-2 gap-1.5">
            {SAMPLE_ACCOUNTS.map(([label, em]) => (
              <button type="button" key={em} className="btn-outline btn-sm justify-start text-left !h-auto py-1.5" onClick={() => { setEmail(em); setPassword(SAMPLE_PASSWORD); }}>
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
