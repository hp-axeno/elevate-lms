'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto scrollbar-none border-b border-line -mx-4 px-4 md:mx-0 md:px-0" aria-label="Admin">
      {items.map((i) => { const on = i.href === '/admin' ? path === '/admin' : path.startsWith(i.href);
        return <Link key={i.href} href={i.href} className={cn('px-3 py-2 text-sm whitespace-nowrap border-b-2 -mb-px', on ? 'border-ink font-medium' : 'border-transparent text-muted hover:text-ink')}>{i.label}</Link>; })}
    </nav>
  );
}
