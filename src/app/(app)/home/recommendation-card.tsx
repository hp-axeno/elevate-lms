'use client';
import { courseUrl } from '@/lib/urls';
import Link from 'next/link';
import { useState } from 'react';
import { Clock, ThumbsUp, X } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';

export function RecommendationCard({ rec, index }: { rec: { module_id: string; slug?: string; title: string; reason: string; duration_min: number; topic: string }; index: number }) {
  const [hidden, setHidden] = useState(false);
  const [liked, setLiked] = useState(false);
  async function feedback(action: 'dismissed' | 'helpful') {
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    const { data: prof } = await sb.from('profiles').select('org_id').eq('id', user!.id).single();
    await sb.from('recommendation_feedback').upsert({ user_id: user!.id, module_id: rec.module_id, org_id: prof!.org_id, action });
    if (action === 'dismissed') setHidden(true); else setLiked(true);
  }
  if (hidden) return null;
  return (
    <div className="card w-72 shrink-0 snap-start p-4 flex flex-col animate-rise" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="h-24 -mx-4 -mt-4 mb-3 rounded-t-brand game-gradient relative overflow-hidden">
        <span className="absolute bottom-2 left-4 chip bg-white/20 text-white backdrop-blur">{rec.topic}</span>
      </div>
      <Link href={courseUrl({ id: rec.module_id, slug: rec.slug })} className="font-medium leading-snug hover:underline">{rec.title}</Link>
      <p className="text-xs text-accent mt-1">{rec.reason}</p>
      <div className="mt-auto pt-3 flex items-center justify-between text-xs text-muted">
        <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{rec.duration_min} min</span>
        <span className="flex gap-1">
          <button className="btn-ghost btn-sm !px-2" onClick={() => feedback('helpful')} aria-label="Helpful recommendation" disabled={liked}><ThumbsUp className={`h-3.5 w-3.5 ${liked ? 'text-success' : ''}`} /></button>
          <button className="btn-ghost btn-sm !px-2" onClick={() => feedback('dismissed')} aria-label="Dismiss recommendation"><X className="h-3.5 w-3.5" /></button>
        </span>
      </div>
    </div>
  );
}
