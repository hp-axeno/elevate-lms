'use client';
// The charts library is large, so it is downloaded only when a chart is actually shown.
import dynamic from 'next/dynamic';

const Placeholder = () => <div className="h-64 animate-pulse rounded-brand bg-ink/5" role="status" aria-label="Loading chart" />;
export const TrendChart = dynamic(() => import('./charts').then((m) => m.TrendChart), { ssr: false, loading: Placeholder });
export const UnitChart = dynamic(() => import('./charts').then((m) => m.UnitChart), { ssr: false, loading: Placeholder });
