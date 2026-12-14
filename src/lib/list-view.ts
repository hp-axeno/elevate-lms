// Grid or list view for course lists. The choice is remembered on the device; anything unexpected means grid.
export type ListView = 'grid' | 'list';
export const readView = (raw: string | null | undefined): ListView => (raw === 'list' ? 'list' : 'grid');
export const VIEW_KEY = 'elevate.listView';

export type Chip = { key: string; label: string; href?: string; onRemove?: () => void };
/** The filters that are switched on, as chips: a search word and each chosen filter (empty values are left out). */
export function activeChips(f: Record<string, string | undefined>, labels: Record<string, string> = {}): { key: string; label: string }[] {
  return Object.entries(f).filter(([, v]) => v && v.trim()).map(([k, v]) => ({ key: k, label: `${labels[k] ?? k}: ${v!.trim()}` }));
}

/** "/learn?topic=Compliance&view=list": a path with only the parameters that have a value. */
export function hrefWith(path: string, params: Record<string, string | undefined>): string {
  const qs = Object.entries(params).filter(([, v]) => v && v.trim()).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!.trim())}`).join('&');
  return qs ? `${path}?${qs}` : path;
}
