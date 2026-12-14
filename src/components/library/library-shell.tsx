'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Upload, Plus, Menu as MenuIcon, PanelLeftOpen, HelpCircle, Library } from 'lucide-react';
import { Avatar, Modal, Tabs, toast } from '@/components/ui';
import { LibraryContent } from './library-content';
import { NewContentModal } from './new-content-modal';
import { LibrarySidebar } from './library-sidebar';
import { LIBRARY_TABS, type LibraryTab, type LibraryViewId } from '@/lib/library/types';
import { MOCK_USERS, WORKSPACE } from '@/lib/library/mocks';
import { hrefWith } from '@/lib/list-view';

const COLLAPSED_KEY = 'elevate.libraryMenuHidden';

/** The Learning Content page frame: side panel, workspace header, tabs. The tab bodies come in the next parts. */
export function LibraryShell({ tab, view }: { tab: LibraryTab; view: LibraryViewId }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false); // desktop: the side panel can be hidden
  const [menu, setMenu] = useState(false);     // phone: the side panel opens in a dialog
  const [help, setHelp] = useState(false);
  const [ai, setAi] = useState(false);
  const [create, setCreate] = useState(false);
  useEffect(() => { try { setHidden(window.localStorage.getItem(COLLAPSED_KEY) === '1'); } catch { /* storage blocked: keep it shown */ } }, []);
  const setHiddenSaved = (h: boolean) => { setHidden(h); try { window.localStorage.setItem(COLLAPSED_KEY, h ? '1' : '0'); } catch { /* not saved, still works for this visit */ } };
  const hrefFor = (v: LibraryViewId) => hrefWith('/studio/library', { tab: tab === 'path' ? undefined : tab, view: v === 'recents' ? undefined : v });
  const tabHref = (t: LibraryTab) => hrefWith('/studio/library', { tab: t === 'path' ? undefined : t, view: view === 'recents' ? undefined : view });
  const sidebar = <LibrarySidebar view={view} hrefFor={hrefFor} onCollapse={() => (menu ? setMenu(false) : setHiddenSaved(true))} onAskAi={() => { setMenu(false); setAi(true); }} />;
  return (
    <div className="flex gap-6 items-start">
      {!hidden && <aside className="hidden lg:block w-60 shrink-0 sticky top-20 self-start max-h-[calc(100vh-6rem)] overflow-y-auto card p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{sidebar}</aside>}
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" className="lg:hidden btn-ghost btn-sm" onClick={() => setMenu(true)} aria-label="Open library menu"><MenuIcon className="h-5 w-5" /></button>
            {hidden && <button type="button" className="hidden lg:grid h-8 w-8 place-items-center rounded-brand border border-line text-muted hover:bg-ink/5" onClick={() => setHiddenSaved(false)} aria-label="Show library menu"><PanelLeftOpen className="h-4 w-4" /></button>}
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-brand bg-accent text-white"><Library className="h-5 w-5" /></span>
            <h1 className="truncate text-xl font-medium">{WORKSPACE.name}</h1>
            <ul className="flex -space-x-1" aria-label="Workspace members">{MOCK_USERS.slice(0, 3).map((u) => <li key={u.id}><Avatar name={u.name} size={30} className="ring-2 ring-card" /></li>)}</ul>
            <button type="button" aria-label="Add member" className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-line text-muted hover:text-ink"><Plus className="h-3.5 w-3.5" /></button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-outline btn-sm"><Upload className="h-4 w-4" />Upload</button>
            <button type="button" className="btn-primary btn-sm" onClick={() => setCreate(true)}><Plus className="h-4 w-4" />New Content</button>
          </div>
        </header>
        <div className="mt-4" aria-label="Content types">
          <Tabs tabs={LIBRARY_TABS.map((t) => ({ id: t.id, label: t.label }))} value={tab} onChange={(t) => router.push(tabHref(t))} />
        </div>
        <div className="mt-6">
          <LibraryContent tab={tab} view={view} onNew={() => setCreate(true)} />
        </div>
      </div>
      <button type="button" onClick={() => setHelp(true)} aria-label="Help" className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-30 grid h-10 w-10 place-items-center rounded-full bg-ink text-bg shadow-lift hover:opacity-90"><HelpCircle className="h-5 w-5" /></button>
      <NewContentModal open={create} onClose={() => setCreate(false)} onPick={(k) => { setCreate(false); toast.info(k === 'path' ? 'The Create Learning Path wizard arrives in the next part of the prototype.' : 'This content type is not part of the prototype yet.'); }} />
      <Modal open={menu} onClose={() => setMenu(false)} title="Library menu" size="sm">{sidebar}</Modal>
      <Modal open={help} onClose={() => setHelp(false)} title="Help" size="sm" footer={<button className="btn-primary" onClick={() => setHelp(false)}>Got it</button>}>
        <p className="text-sm text-muted">This is a design prototype with sample data. Nothing you do here is saved yet.</p>
      </Modal>
      <Modal open={ai} onClose={() => setAi(false)} title="Get AI help" size="sm" footer={<button className="btn-primary" onClick={() => setAi(false)}>Close</button>}>
        <p className="text-sm text-muted">AI drafting is already available in the AI course builder. This card is a placeholder in the prototype.</p>
      </Modal>
    </div>
  );
}
