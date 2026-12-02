'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function Forgot() {
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    await supabaseBrowser().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${location.origin}/auth/callback?next=/reset-password` });
    setSent(true); setBusy(false);   // same message whether or not the account exists (no user enumeration)
  }
  return sent ? (
    <div className="space-y-3"><h2 className="text-2xl caps font-light">Check your inbox</h2><p className="text-sm text-muted">If an account exists for {email}, a reset link is on its way.</p><Link href="/login" className="btn-outline">Back to sign in</Link></div>
  ) : (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-2xl caps font-light">Reset password</h2>
      <input className="input h-11" type="email" placeholder="Work email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn-primary w-full" disabled={busy || !email}>Send reset link</button>
      <Link href="/login" className="block text-center text-sm text-muted">Back to sign in</Link>
    </form>
  );
}
