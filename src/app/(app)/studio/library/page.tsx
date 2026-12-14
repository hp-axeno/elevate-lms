import { requirePerm } from '@/lib/session';
import { LibraryShell } from '@/components/library/library-shell';
import { readLibraryView, readTab } from '@/lib/library/types';

export const metadata = { title: 'Learning content' };
/** Front-end prototype: sample data only, nothing is read from or saved to the database. */
export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string; view?: string }> }) {
  await requirePerm('content.create');
  const { tab, view } = await searchParams;
  return <LibraryShell tab={readTab(tab)} view={readLibraryView(view)} />;
}
