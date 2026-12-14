import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { coverFor, type CoverShape } from '@/lib/cover';
import { cn } from '@/lib/utils';

/** Decorative pattern over the gradient: white shapes at low opacity, never carrying meaning. */
export function Pattern({ shape }: { shape: CoverShape }) {
  const c = 'rgb(255 255 255 / .16)';
  return (
    <svg aria-hidden viewBox="0 0 320 112" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
      {shape === 'rings' && <g fill="none" stroke={c} strokeWidth="1.5"><circle cx="270" cy="30" r="90" /><circle cx="270" cy="30" r="62" /><circle cx="270" cy="30" r="34" /></g>}
      {shape === 'dots' && <g fill={c}>{Array.from({ length: 6 }).flatMap((_, r) => Array.from({ length: 12 }).map((__, k) => <circle key={`${r}-${k}`} cx={20 + k * 26} cy={16 + r * 18} r="2.4" />))}</g>}
      {shape === 'stripes' && <g stroke={c} strokeWidth="14">{Array.from({ length: 8 }).map((_, k) => <line key={k} x1={k * 56 - 20} y1="130" x2={k * 56 + 60} y2="-20" />)}</g>}
      {shape === 'waves' && <g fill="none" stroke={c} strokeWidth="2">{[0, 1, 2, 3].map((k) => <path key={k} d={`M-10 ${50 + k * 16} C 60 ${20 + k * 16}, 120 ${90 + k * 16}, 200 ${50 + k * 16} S 320 ${20 + k * 16}, 340 ${50 + k * 16}`} />)}</g>}
      {shape === 'blocks' && <g fill={c}><rect x="200" y="-10" width="70" height="70" rx="10" /><rect x="262" y="40" width="70" height="70" rx="10" /><rect x="150" y="62" width="44" height="44" rx="8" /></g>}
    </svg>
  );
}

export function ProgressRing({ value, size = 28 }: { value: number; size?: number }) {
  const v = Math.max(0, Math.min(1, value)); const r = (size - 5) / 2; const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(v * 100)}% complete`} className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="4" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--c-success))" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
    </svg>
  );
}

/** A course, path or catalogue card with a generated cover. Chips go over the cover in white so they stay readable on any brand colour. */
export function CourseCard({ href, title, topic, kicker, description, meta, icon, badges, tags, progress, className, delay }: {
  href: string; title: string; topic?: string | null; kicker?: string; description?: string | null; meta?: ReactNode; icon?: ReactNode; badges?: ReactNode; tags?: string[]; progress?: number; className?: string; delay?: number;
}) {
  const cover = coverFor(title, topic);
  return (
    <Link href={href} className={cn('card overflow-hidden flex flex-col hover:border-ink/30 transition animate-rise', className)} style={delay ? { animationDelay: `${delay}ms` } : undefined}>
      <div className="relative h-24 shrink-0 text-white" style={{ backgroundColor: cover.base, backgroundImage: cover.background }}>
        <Pattern shape={cover.shape} />
        {icon && <span aria-hidden className="absolute left-4 bottom-3 grid h-10 w-10 place-items-center rounded-card bg-white/20 backdrop-blur-sm">{icon}</span>}
        {badges && <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-1.5">{badges}</div>}
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        {kicker && <p className="eyebrow">{kicker}</p>}
        <p className="font-semibold text-sm leading-snug line-clamp-2 break-words">{title}</p>
        {description && <p className="text-[13px] text-muted line-clamp-2">{description}</p>}
        {tags && tags.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Tags">{tags.slice(0, 3).map((t) => <li key={t} className="rounded-md border border-line px-2 py-0.5 text-[11px] text-ink/70">{t}</li>)}</ul>}
        <div className="mt-auto pt-2 min-h-9 flex items-center justify-between gap-3 text-xs text-muted">
          <span className="flex items-center gap-1.5 min-w-0">{meta}</span>
          {progress !== undefined && <span className="flex items-center gap-1.5 text-ink"><ProgressRing value={progress} />{Math.round(progress * 100)}%</span>}
          <span aria-hidden className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-muted"><ArrowRight className="h-3.5 w-3.5" /></span>
        </div>
      </div>
    </Link>
  );
}

/** White chip for use over a cover. */
export const CoverChip = ({ children }: { children: ReactNode }) => <span className="chip capitalize bg-white text-[#1E1E1E] shadow-sm">{children}</span>;
