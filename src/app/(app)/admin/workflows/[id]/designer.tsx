'use client';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Background, BackgroundVariant, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, useViewport, type Connection, type Edge, type Node } from '@xyflow/react';
import { AlignHorizontalDistributeCenter, Eye, FileText, HelpCircle, Info, Map as MapIcon, Maximize, Maximize2, Minimize2, PanelRightClose, PanelRightOpen, Play, Redo2, Save, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, Select, Spinner, Switch, Tabs, toast, useConfirm } from '@/components/ui';
import { ENTITY_TYPES } from '@/lib/workflow/entities';
import { autoLayout, cloneSelection, errorsOf, lint } from '@/lib/workflow/graph-utils';
import type { NodeData, NodeType, WfGraph } from '@/lib/workflow/types';
import { cn, uid } from '@/lib/utils';
import { META, RolesContext, defaultData, edgeStyle, fromRf, labelFor, nodeTypes, toRfEdge, toRfNode } from './wf-nodes';
import { CompareDialog, Inspector, Palette, QuickAdd, ShortcutsDialog, SimulationDrawer, TemplatePicker, ValidationPanel, VersionPanel, type Version } from './wf-panels';

type Def = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Props = { def: Def; roles: { key: string; name: string }[]; people: { id: string; full_name: string }[]; versions: Version[]; authors: Record<string, string>; me: { id: string } };
type Snap = { graph: WfGraph };
const isTyping = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable=true],[role=listbox],[role=menu]');

function Inner({ def, roles, people, versions, authors, me }: Props) {
  const router = useRouter(); const flow = useReactFlow(); const { zoom } = useViewport(); const { confirm, node: confirmNode } = useConfirm(); const wrap = useRef<HTMLDivElement>(null);
  RolesContext.current = Object.fromEntries(roles.map((r) => [r.key, r.name]));
  const names = useMemo(() => ({ roles: RolesContext.current, people: Object.fromEntries(people.map((p) => [p.id, p.full_name])) }), [roles, people]);
  const g0 = def.graph as WfGraph;
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(g0.nodes.map(toRfNode));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(g0.edges.map(toRfEdge));
  const [name, setName] = useState<string>(def.name); const [desc, setDesc] = useState<string>(def.description ?? ''); const [active, setActive] = useState<boolean>(!!def.is_active);
  const [isDefault, setIsDefault] = useState<boolean>(!!def.is_default); const [etype, setEtype] = useState<string>(def.entity_type); const [versionNo, setVersionNo] = useState<number>(def.version_no);
  const [busy, setBusy] = useState(false); const [saveOpen, setSaveOpen] = useState(false); const [note, setNote] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(true); const [dockOpen, setDockOpen] = useState(true); const [tab, setTab] = useState<'details' | 'checks' | 'versions'>('details');
  const [minimap, setMinimap] = useState(false); const [focus, setFocus] = useState(false); const [simOpen, setSimOpen] = useState(false); const [quick, setQuick] = useState(false); const [help, setHelp] = useState(false);
  const [descOpen, setDescOpen] = useState(false); const [hl, setHl] = useState<{ active: string | null; done: string[] } | null>(null);
  const [templatesDismissed, setTemplatesDismissed] = useState(false); const [viewing, setViewing] = useState<number | null>(null); const [compare, setCompare] = useState<Version | null>(null);
  const [, setTick] = useState(0);

  // ---- derived
  const graph = useMemo(() => fromRf(nodes, edges), [nodes, edges]);
  const issues = useMemo(() => lint(graph), [graph]); const errors = errorsOf(issues);
  const issueCount = useMemo(() => { const m: Record<string, number> = {}; errors.forEach((i) => { if (i.nodeId) m[i.nodeId] = (m[i.nodeId] ?? 0) + 1; }); return m; }, [errors]);
  const sig = useMemo(() => JSON.stringify({ graph, name, desc, etype, active, isDefault }), [graph, name, desc, etype, active, isDefault]);
  const savedSig = useRef(sig); const savedState = useRef({ graph: g0, name: def.name as string, desc: (def.description ?? '') as string, etype: def.entity_type as string, active: !!def.is_active, isDefault: !!def.is_default });
  const dirty = viewing === null && sig !== savedSig.current;
  const selNodes = nodes.filter((n) => n.selected); const selEdges = edges.filter((e) => e.selected);
  const nodesRef = useRef(nodes); const edgesRef = useRef(edges); nodesRef.current = nodes; edgesRef.current = edges;
  const shown = useMemo(() => nodes.map((n) => ({ ...n, data: { ...n.data, __issues: issueCount[n.id] ?? 0, __sim: hl ? (hl.active === n.id ? 'active' : hl.done.includes(n.id) ? 'done' : undefined) : undefined } })), [nodes, issueCount, hl]);
  const empty = graph.nodes.length <= 1 && viewing === null;
  const readOnly = viewing !== null;
  const blockReason = readOnly ? 'You are viewing an old version. Restore it or go back to the current design first.' : !name.trim() ? 'Give the workflow a name.' : active && errors.length ? `Fix ${errors.length} problem${errors.length > 1 ? 's' : ''} (see Checks) before making the workflow available, or turn Available off to save a draft.` : '';

  // ---- history (undo / redo)
  const past = useRef<Snap[]>([]); const future = useRef<Snap[]>([]); const lastKey = useRef<{ k: string; t: number } | null>(null);
  const commit = useCallback((key?: string) => {
    const now = Date.now(); if (key && lastKey.current?.k === key && now - lastKey.current.t < 800) { lastKey.current.t = now; return; }
    lastKey.current = key ? { k: key, t: now } : null; past.current.push({ graph: fromRf(nodesRef.current, edgesRef.current) }); if (past.current.length > 100) past.current.shift(); future.current = []; setTick((t) => t + 1);
  }, []);
  const apply = useCallback((gr: WfGraph) => { setNodes(gr.nodes.map(toRfNode)); setEdges(gr.edges.map(toRfEdge)); }, [setNodes, setEdges]);
  const fit = useCallback((ids?: string[]) => { setTimeout(() => flow.fitView({ padding: ids ? 0.6 : 0.2, duration: 280, maxZoom: ids ? 1.2 : 1.1, ...(ids ? { nodes: ids.map((id) => ({ id })) } : {}) }), 60); }, [flow]);
  const undo = useCallback(() => { const s = past.current.pop(); if (!s || readOnly) return; future.current.push({ graph: fromRf(nodesRef.current, edgesRef.current) }); apply(s.graph); lastKey.current = null; setTick((t) => t + 1); }, [apply, readOnly]);
  const redo = useCallback(() => { const s = future.current.pop(); if (!s || readOnly) return; past.current.push({ graph: fromRf(nodesRef.current, edgesRef.current) }); apply(s.graph); lastKey.current = null; setTick((t) => t + 1); }, [apply, readOnly]);

  // ---- editing
  const addNode = useCallback((type: NodeType, at?: { x: number; y: number }) => {
    if (readOnly) return; commit();
    const r = wrap.current?.getBoundingClientRect(); const j = (nodesRef.current.length % 5) * 28;
    const pos = at ?? (r ? flow.screenToFlowPosition({ x: r.left + r.width / 2 - 125 + j, y: r.top + r.height / 2 - 40 + j }) : { x: 100, y: 100 });
    const id = uid(type.slice(0, 3));
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { ...toRfNode({ id, type, position: pos, data: defaultData(type) }), selected: true }]); setTab('details'); setDockOpen(true); fit();
  }, [commit, fit, flow, readOnly, setNodes]);
  function onDrop(e: React.DragEvent) { e.preventDefault(); const t = e.dataTransfer.getData('application/wf') as NodeType; if (t && META[t]) addNode(t, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })); }
  const onConnect = useCallback((c: Connection) => {
    if (readOnly || !c.source || !c.target || c.source === c.target) return; commit();
    const srcType = nodesRef.current.find((n) => n.id === c.source)?.type as NodeType; const multi = (META[srcType]?.outs.length ?? 0) > 1;
    setEdges((es) => {
      const kept = es.filter((e) => !(e.source === c.source && (e.sourceHandle ?? null) === (c.sourceHandle ?? null) && (multi || e.target === c.target)));
      return [...kept, toRfEdge({ id: uid('e'), source: c.source!, target: c.target!, sourceHandle: c.sourceHandle ?? null })];
    });
  }, [commit, readOnly, setEdges]);
  const patch = useCallback((p: Partial<NodeData>) => { const id = selNodes[0]?.id; if (!id) return; commit(`patch:${id}:${Object.keys(p).join(',')}`); setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...p } } : n))); }, [commit, selNodes, setNodes]);
  const deleteNode = useCallback(() => { const id = selNodes[0]?.id; if (!id) return; commit(); setNodes((ns) => ns.filter((n) => n.id !== id)); setEdges((es) => es.filter((e) => e.source !== id && e.target !== id)); }, [commit, selNodes, setNodes, setEdges]);
  const setEdgeLabel = (label: string) => { const id = selEdges[0]?.id; if (!id) return; commit(`edge:${id}`); setEdges((es) => es.map((e) => (e.id === id ? { ...e, label: label || labelFor(e.sourceHandle) } : e))); };
  const deleteEdge = () => { const id = selEdges[0]?.id; if (!id) return; commit(); setEdges((es) => es.filter((e) => e.id !== id)); };
  const clip = useRef<{ nodes: WfGraph['nodes']; edges: WfGraph['edges']; n: number } | null>(null);
  const copy = useCallback(() => { const ids = new Set(selNodes.map((n) => n.id)); if (!ids.size) return false; const gr = fromRf(nodesRef.current, edgesRef.current); clip.current = { nodes: gr.nodes.filter((n) => ids.has(n.id)), edges: gr.edges, n: 0 }; return true; }, [selNodes]);
  const paste = useCallback(() => {
    const c = clip.current; if (!c || readOnly) return; c.n++; commit(); const off = 40 * c.n;
    const out = cloneSelection(c.nodes, c.edges, new Set(c.nodes.map((n) => n.id)), { x: off, y: off }, uid);
    if (!out.nodes.length) return; setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...out.nodes.map((n) => ({ ...toRfNode(n), selected: true }))]); setEdges((es) => [...es, ...out.edges.map(toRfEdge)]);
  }, [commit, readOnly, setEdges, setNodes]);
  const duplicate = useCallback(() => { if (copy()) paste(); }, [copy, paste]);
  const tidy = () => { if (readOnly) return; commit(); const p = autoLayout(graph); setNodes((ns) => ns.map((n) => ({ ...n, position: p[n.id] ?? n.position }))); fit(); };
  const focusIssue = useCallback((id?: string) => { if (!id) return; setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id }))); setTab('details'); setDockOpen(true); fit([id]); }, [fit, setNodes]);

  // ---- viewing / restoring old versions
  const backup = useRef<WfGraph | null>(null);
  function viewVersion(v: Version) { if (!backup.current) backup.current = graph; apply(v.graph); setViewing(v.version_no); setSimOpen(false); fit(); }
  function backToCurrent() { if (backup.current) apply(backup.current); backup.current = null; setViewing(null); fit(); }
  async function restoreVersion(v: Version) {
    if (!(await confirm(`Restore version ${v.version_no}? It becomes your working copy, and saving creates a new version. Nothing is lost.`))) return;
    const before = backup.current ?? graph; past.current.push({ graph: before }); future.current = []; backup.current = null; apply(v.graph); setViewing(null); toast.info(`Version ${v.version_no} loaded. Save to keep it as a new version.`); fit();
  }

  // ---- save / discard / drafts
  async function save() {
    if (blockReason) return; setBusy(true); const sb = supabaseBrowser(); const v = versionNo + 1;
    try {
      if (isDefault && active) { const { error } = await sb.from('workflow_definitions').update({ is_default: false }).eq('org_id', def.org_id).eq('entity_type', etype).neq('id', def.id); if (error) throw error; }
      const { error } = await sb.from('workflow_definitions').update({ name: name.trim(), description: desc, entity_type: etype, graph, version_no: v, is_active: active, is_default: isDefault && active, updated_at: new Date().toISOString() }).eq('id', def.id); if (error) throw error;
      const { error: e2 } = await sb.from('workflow_definition_versions').insert({ definition_id: def.id, org_id: def.org_id, version_no: v, graph, created_by: me.id, change_note: note.trim() || null }); if (e2) throw e2;
      toast.success(`Saved as v${v}${active ? (isDefault ? ' · default workflow' : ' · available to submitters') : ' · draft'}`);
      setVersionNo(v); savedSig.current = sig; savedState.current = { graph, name: name.trim(), desc, etype, active, isDefault: isDefault && active }; setNote(''); setSaveOpen(false); try { localStorage.removeItem(`wf-draft:${def.id}`); } catch { /* storage unavailable */ }
      router.refresh();
    } catch (e) { toast.error(`Could not save: ${(e as Error).message}`); } finally { setBusy(false); }
  }
  async function discard() {
    if (!(await confirm('Discard all unsaved changes and go back to the last saved version?', true))) return; const s = savedState.current;
    apply(s.graph); setName(s.name); setDesc(s.desc); setEtype(s.etype); setActive(s.active); setIsDefault(s.isDefault); past.current = []; future.current = []; try { localStorage.removeItem(`wf-draft:${def.id}`); } catch { /* ignore */ } fit();
  }
  const [draft, setDraft] = useState<{ ts: number; state: { graph: WfGraph; name: string; desc: string; etype: string; active: boolean; isDefault: boolean } } | null>(null);
  useEffect(() => { try { const raw = localStorage.getItem(`wf-draft:${def.id}`); if (raw) { const d = JSON.parse(raw); if (d.sig !== savedSig.current) setDraft(d); else localStorage.removeItem(`wf-draft:${def.id}`); } } catch { /* ignore */ } }, [def.id]);
  useEffect(() => {                                                   // auto-save an unsaved draft locally every moment of inactivity
    if (!dirty) return; const t = setTimeout(() => { try { localStorage.setItem(`wf-draft:${def.id}`, JSON.stringify({ sig, ts: Date.now(), state: { graph, name, desc, etype, active, isDefault } })); } catch { /* ignore */ } }, 1500); return () => clearTimeout(t);
  }, [dirty, sig, graph, name, desc, etype, active, isDefault, def.id]);

  // ---- leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const click = async (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null; if (!a || a.target === '_blank' || a.origin !== location.origin || a.pathname === location.pathname) return;
      e.preventDefault(); e.stopPropagation(); if (await confirm('You have unsaved changes. Leave without saving? A local draft is kept on this device.', true)) { const to = a.pathname + a.search; setTimeout(() => router.push(to), 0); }
    };
    window.addEventListener('beforeunload', before); document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', before); document.removeEventListener('click', click, true); };
  }, [dirty, confirm, router]);

  // ---- keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('[role=dialog][aria-modal=true]')) return; const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (mod && k === 'y') { e.preventDefault(); redo(); }
      else if (mod && k === 'c') { copy(); } else if (mod && k === 'v') { e.preventDefault(); paste(); } else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
      else if (mod && k === 's') { e.preventDefault(); if (!blockReason) setSaveOpen(true); else toast.info(blockReason); }
      else if (!mod && e.key === '/') { e.preventDefault(); setQuick(true); } else if (!mod && e.key === '?') { e.preventDefault(); setHelp(true); }
      else if (e.key === 'Escape' && focus) setFocus(false);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [undo, redo, copy, paste, duplicate, blockReason, focus]);
  useEffect(() => { if (typeof window !== 'undefined' && window.innerWidth < 1200) setPaletteOpen(false); fit(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const status = dirty ? { t: 'Unsaved changes', c: 'border-warning/50 text-warning' } : active ? { t: 'Published', c: 'border-success/50 text-success' } : { t: 'Draft', c: 'border-line text-muted' };
  const single = selNodes.length === 1 && selEdges.length === 0 ? selNodes[0] : undefined; const singleEdge = selEdges.length === 1 && selNodes.length === 0 ? selEdges[0] : undefined;
  const tools = 'btn-ghost btn-sm !px-2 disabled:opacity-40';

  return (
    <div className={cn('flex flex-col gap-2', focus ? 'fixed inset-0 z-[110] bg-bg p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]' : 'h-[calc(100dvh-12.5rem)] min-h-[520px]')}>
      {confirmNode}
      {/* ---- toolbar: identity and publishing */}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2 shrink-0">
        {!focus && <Link href="/admin/workflows" className="text-sm text-muted pb-2">← Workflows</Link>}
        <div className="min-w-[220px] flex-1 basis-[260px] max-w-xl relative">
          <label htmlFor="wf-name" className="text-[11px] uppercase tracking-wider text-muted">Workflow name</label>
          <div className="flex items-center gap-2">
            <input id="wf-name" className="w-full bg-transparent border-b border-transparent hover:border-line focus:border-accent focus:outline-none text-xl font-light py-0.5 truncate" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this workflow" />
            <button className={tools} onClick={() => setDescOpen((o) => !o)} aria-expanded={descOpen} aria-label="Edit description" title="Description"><FileText className="h-4 w-4" /></button>
            <span className={cn('chip border whitespace-nowrap', status.c)} role="status">{status.t}</span>
          </div>
          {descOpen && <div className="absolute z-30 top-full left-0 mt-1 card shadow-lift p-3 w-full"><Field label="Description (optional)" hint="Who this is for and when it applies."><textarea className="input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} data-autofocus /></Field></div>}
        </div>
        <div className="w-52"><span className="text-[11px] uppercase tracking-wider text-muted block">Applies to</span>
          <Select value={etype} onChange={(e) => setEtype(e.target.value)} aria-label="Applies to" disabled={readOnly}>{[...ENTITY_TYPES.map((e) => ({ key: e.key as string, label: e.label })), { key: 'any', label: 'Any item' }].map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}</Select></div>
        <div className="flex items-center gap-4 pb-1.5">
          <span className="inline-flex items-center gap-1" title="Available: submitters can pick this workflow when they send an item for review."><Switch checked={active} onChange={(v) => { setActive(v); if (!v) setIsDefault(false); }} label="Available" disabled={readOnly} /><Info className="h-3.5 w-3.5 text-muted" aria-hidden /></span>
          <span className="inline-flex items-center gap-1" title="Default: auto-applied to new items of this type. Only one default per item type."><Switch checked={isDefault} onChange={(v) => { setIsDefault(v); if (v) setActive(true); }} label="Default" disabled={readOnly} /><Info className="h-3.5 w-3.5 text-muted" aria-hidden /></span>
        </div>
        <div className="flex items-center gap-2 pb-0.5 ml-auto">
          <button className="btn-outline" onClick={discard} disabled={!dirty}>Discard changes</button>
          <span title={blockReason || `Save as version ${versionNo + 1}`} className={cn(blockReason && 'cursor-not-allowed')}>
            <button className="btn-primary" onClick={() => setSaveOpen(true)} disabled={busy || !!blockReason} aria-describedby={blockReason ? 'wf-block' : undefined}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save as v{versionNo + 1}</button></span>
        </div>
      </div>
      {blockReason && !readOnly && <p id="wf-block" className="text-xs text-warning -mt-1 shrink-0" role="status">{blockReason}</p>}
      {draft && <div className="card p-2.5 px-3 text-sm flex items-center gap-3 shrink-0 border-accent/40 bg-accent/5" role="status">
        <span className="flex-1">An unsaved draft from {new Date(draft.ts).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} was found on this device.</span>
        <button className="btn-outline btn-sm" onClick={() => { const s = draft.state; apply(s.graph); setName(s.name); setDesc(s.desc); setEtype(s.etype); setActive(s.active); setIsDefault(s.isDefault); setDraft(null); fit(); }}>Restore draft</button>
        <button className="btn-ghost btn-sm" onClick={() => { try { localStorage.removeItem(`wf-draft:${def.id}`); } catch { /* ignore */ } setDraft(null); }}>Dismiss</button></div>}
      {viewing !== null && <div className="card p-2.5 px-3 text-sm flex items-center gap-3 shrink-0 border-accent/40 bg-accent/5" role="status"><Eye className="h-4 w-4" aria-hidden /><span className="flex-1">Viewing version {viewing}. This is read-only.</span>
        <button className="btn-outline btn-sm" onClick={() => { const v = versions.find((x) => x.version_no === viewing); if (v) restoreVersion(v); }}>Restore this version</button><button className="btn-ghost btn-sm" onClick={backToCurrent}>Back to current design</button></div>}

      {/* ---- canvas tools */}
      <div className="flex flex-wrap items-center gap-1 shrink-0" role="toolbar" aria-label="Canvas tools">
        <button className={tools} onClick={undo} disabled={!past.current.length || readOnly} aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)"><Undo2 className="h-4 w-4" /></button>
        <button className={tools} onClick={redo} disabled={!future.current.length || readOnly} aria-label="Redo (Ctrl+Shift+Z)" title="Redo (Ctrl+Shift+Z)"><Redo2 className="h-4 w-4" /></button>
        <span className="w-px h-5 bg-line mx-1" aria-hidden />
        <button className={tools} onClick={tidy} disabled={readOnly} title="Tidy the layout left to right"><AlignHorizontalDistributeCenter className="h-4 w-4" /><span className="hidden lg:inline">Auto-layout</span></button>
        <button className={tools} onClick={() => flow.zoomOut({ duration: 150 })} aria-label="Zoom out" title="Zoom out"><ZoomOut className="h-4 w-4" /></button>
        <span className="text-xs tabular-nums w-10 text-center" aria-live="off" title="Zoom level">{Math.round(zoom * 100)}%</span>
        <button className={tools} onClick={() => flow.zoomIn({ duration: 150 })} aria-label="Zoom in" title="Zoom in"><ZoomIn className="h-4 w-4" /></button>
        <button className={tools} onClick={() => fit()} aria-label="Fit to view" title="Fit to view"><Maximize className="h-4 w-4" /></button>
        <button className={cn(tools, minimap && 'bg-ink/10')} onClick={() => setMinimap((m) => !m)} aria-pressed={minimap} title="Show or hide the minimap"><MapIcon className="h-4 w-4" /><span className="hidden lg:inline">Map</span></button>
        <span className="w-px h-5 bg-line mx-1" aria-hidden />
        <button className={cn('btn-outline btn-sm', simOpen && 'bg-ink/10')} onClick={() => setSimOpen((o) => !o)} aria-pressed={simOpen} disabled={!!errors.length && false}><Play className="h-3.5 w-3.5" />Test run</button>
        <div className="ml-auto flex items-center gap-1">
          <button className={tools} onClick={() => setHelp(true)} aria-label="Keyboard shortcuts (?)" title="Keyboard shortcuts (?)"><HelpCircle className="h-4 w-4" /></button>
          <button className={tools} onClick={() => setFocus((f) => !f)} aria-pressed={focus} title={focus ? 'Leave focus mode (Esc)' : 'Focus mode: hide the app chrome'}>{focus ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}<span className="hidden lg:inline">{focus ? 'Exit focus' : 'Focus'}</span></button>
          <button className={tools} onClick={() => setDockOpen((o) => !o)} aria-expanded={dockOpen} aria-label={dockOpen ? 'Hide the side panel' : 'Show the side panel'} title="Side panel">{dockOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}</button>
        </div>
      </div>

      {/* ---- workspace */}
      <div className="flex gap-3 flex-1 min-h-0">
        <Palette open={paletteOpen} onToggle={() => setPaletteOpen((o) => !o)} onAdd={(t) => addNode(t)} />
        <div ref={wrap} className="card relative flex-1 min-w-0 overflow-hidden" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }} onDrop={onDrop}>
          <ReactFlow nodes={shown} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} isValidConnection={(c) => c.source !== c.target}
            onNodeDragStart={() => commit()} onBeforeDelete={async () => { if (readOnly) return false; commit(); return true; }} deleteKeyCode={['Backspace', 'Delete']} snapToGrid snapGrid={[20, 20]}
            fitView fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }} minZoom={0.2} maxZoom={1.8} multiSelectionKeyCode={['Meta', 'Control']} selectionKeyCode="Shift"
            nodesDraggable={!readOnly} nodesConnectable={!readOnly} proOptions={{ hideAttribution: true }} defaultEdgeOptions={edgeStyle()} aria-label="Workflow canvas">
            <Background gap={20} variant={BackgroundVariant.Dots} />
            {minimap && <MiniMap pannable zoomable style={{ width: 140, height: 90 }} className="!bg-surface !border !border-line !rounded-brand" ariaLabel="Workflow minimap" />}
          </ReactFlow>
          {empty && !templatesDismissed && <TemplatePicker onPick={(gr) => { commit(); apply(gr); setTemplatesDismissed(true); fit(); }} onDismiss={() => setTemplatesDismissed(true)} />}
          {empty && templatesDismissed && <p className="absolute bottom-6 left-1/2 -translate-x-1/2 card px-4 py-2 text-sm text-muted shadow-card pointer-events-none">Add a step: click one in the palette, drag it here, or press <kbd className="border border-line rounded px-1">/</kbd>.</p>}
          {simOpen && <div className="absolute right-3 top-3 bottom-3 z-20 flex items-start"><SimulationDrawer open={simOpen} onClose={() => { setSimOpen(false); setHl(null); }} graph={graph} onHighlight={setHl} /></div>}
        </div>
        {dockOpen && (
          <aside className="card w-[300px] xl:w-[340px] 2xl:w-[360px] shrink-0 flex flex-col min-h-0" aria-label="Side panel">
            <div className="p-2 border-b border-line"><Tabs variant="segmented" value={tab} onChange={setTab} tabs={[{ id: 'details', label: 'Details' }, { id: 'checks', label: <span className="inline-flex items-center gap-1">Checks{errors.length > 0 && <span className="h-4 min-w-4 px-1 rounded-full bg-danger text-white text-[10px] font-semibold inline-flex items-center justify-center">{errors.length}</span>}</span> }, { id: 'versions', label: 'Versions' }]} /></div>
            <fieldset disabled={readOnly} className="flex-1 min-h-0 overflow-y-auto p-4">
              {tab === 'details' && (selNodes.length + selEdges.length > 1
                ? <div className="space-y-3"><p className="font-medium">{selNodes.length} step{selNodes.length === 1 ? '' : 's'} selected</p><p className="text-sm text-muted">Drag to move them together, or use Ctrl+C / Ctrl+V to copy.</p><div className="flex gap-2"><button className="btn-outline btn-sm" onClick={duplicate}>Duplicate</button></div></div>
                : <Inspector node={single} edge={singleEdge} graph={graph} names={names} roles={roles} people={people} issues={issues} onPatch={patch} onDeleteNode={deleteNode} onEdgeLabel={setEdgeLabel} onDeleteEdge={deleteEdge} onDuplicate={duplicate} />)}
              {tab === 'checks' && <ValidationPanel issues={issues} onFocus={focusIssue} />}
              {tab === 'versions' && <VersionPanel versions={versions} liveNo={versionNo} active={active} authors={authors} viewing={viewing} onView={viewVersion} onRestore={restoreVersion} onCompare={setCompare} />}
            </fieldset>
          </aside>)}
      </div>

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title={`Save as version ${versionNo + 1}`} size="sm"
        footer={<><button className="btn-outline" onClick={() => setSaveOpen(false)}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy && <Spinner />}Save version</button></>}>
        <div className="space-y-3">
          <Field label="Change note (optional)" hint="What changed and why. Shown in the version history."><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} data-autofocus placeholder="e.g. Added legal review before final approval" /></Field>
          <p className="text-sm text-muted">{active ? (isDefault ? 'This becomes the default workflow for new items of this type.' : 'Submitters will be able to choose this workflow.') : 'Saved as a draft. Submitters cannot use it until you turn Available on.'}</p>
          {errors.length > 0 && <p className="text-sm text-warning">{errors.length} problem{errors.length > 1 ? 's' : ''} remain. That is fine for a draft.</p>}
        </div>
      </Modal>
      <QuickAdd open={quick} onClose={() => setQuick(false)} onAdd={(t) => addNode(t)} />
      <ShortcutsDialog open={help} onClose={() => setHelp(false)} />
      <CompareDialog from={compare?.graph ?? null} to={viewing !== null && backup.current ? backup.current : graph} fromLabel={`Version ${compare?.version_no}`} onClose={() => setCompare(null)} />
    </div>
  );
}
export function Designer(p: Props) { return <ReactFlowProvider><Inner {...p} /></ReactFlowProvider>; }
