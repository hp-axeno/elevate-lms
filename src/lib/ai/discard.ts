// Who may throw away an AI-generated draft, and when. Used by the server route (which enforces it)
// and by the pages (which only decide whether to show the button).

export type DiscardModule = { status: string; source: string | null; published_version_id: string | null; author_id: string | null; org_id: string };
export type DiscardActor = { userId: string; orgId: string; perms: ReadonlySet<string> };
export type DiscardVerdict = { ok: true } | { ok: false; status: number; message: string };

export function discardVerdict(m: DiscardModule | null | undefined, a: DiscardActor): DiscardVerdict {
  if (!m || m.org_id !== a.orgId) return { ok: false, status: 404, message: 'Course not found' };
  if (m.source !== 'ai') return { ok: false, status: 400, message: 'Only AI-generated drafts can be discarded here.' };
  if (m.status !== 'draft') return { ok: false, status: 400, message: 'Only a draft can be discarded. Archive it instead.' };
  // A course that was ever published may have learners and results, so it is never deleted from here.
  if (m.published_version_id) return { ok: false, status: 400, message: 'This course was published before, so it cannot be discarded. Archive it instead.' };
  const owner = m.author_id === a.userId && a.perms.has('content.create');
  if (!owner && !a.perms.has('content.approve') && !a.perms.has('content.archive')) return { ok: false, status: 403, message: 'Only the author or a reviewer can discard this draft.' };
  return { ok: true };
}
