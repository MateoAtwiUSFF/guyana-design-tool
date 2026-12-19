import { BrickWall, ClipboardList, GraduationCap, House, Menu, Palette, Redo2, Sparkles, Undo2 } from 'lucide-react';
// The design app: header, floor tabs, 2D plan or 3D view, tools, and panels.
// Mobile: panels open as a bottom sheet. Desktop: panels sit on the right.
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { cloudEnabled } from '../cloud/client';
import { estimate as runEstimate } from '../estimator/estimate';
import { formatGyd } from '../estimator/money';
import { useDesign, useEditMode } from '../state/design-store';
import { useSettings } from '../state/settings-store';
import { Inspector } from './Inspector';
import { SaveButton } from '../cloud/AccountControls';
import { useAuth } from '../cloud/auth-store';
import { ShareIcon } from '../ui/ShareIcon';
import { useIsPhone, useSheetDrag } from '../ui/useSheetDrag';
import { ConcretePanel } from './ConcretePanel';
import { EstimatePanel, FinishesPanel, LearnPanel, RoofPanel, SharePanel } from './panels';
import { PlanEditor } from './PlanEditor';
import { BomModal, SpecsPanel } from './SpecsPanel';
import { exportDrawingSet } from '../export/exportPdf';
import { TemplatePicker } from './TemplatePicker';
import { Toolbar } from './Toolbar';
import { FloorPill, MobileBar } from './MobileBar';

const load3D = () => import('../three/View3D');
const View3D = lazy(() => load3D().then((m) => ({ default: m.View3D })));
// A speculative load can fail offline. Let the real view request retry.
const preload3D = () => { void load3D().catch(() => {}); };
if (typeof window !== 'undefined') {
  const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!network?.saveData && !network?.effectiveType?.includes('2g')) {
    const schedule = () => {
      if ('requestIdleCallback' in window) setTimeout(() => requestIdleCallback(preload3D, { timeout: 4000 }), 2500);
      else setTimeout(preload3D, 3500);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
  }
}

type PanelId = 'cost' | 'specs' | 'roof' | 'finishes' | 'learn' | 'share' | 'concrete';
const PANELS: { id: PanelId; label: string; icon: React.ReactNode }[] = [
  { id: 'cost', label: 'Cost', icon: 'G$' },
  { id: 'specs', label: 'Finish', icon: <Sparkles size={20} /> },
  { id: 'roof', label: 'Roof', icon: <House size={20} /> },
  { id: 'finishes', label: 'Colours', icon: <Palette size={20} /> },
  { id: 'learn', label: 'Learn', icon: <GraduationCap size={20} /> },
  { id: 'share', label: 'Share', icon: <ShareIcon size={16} /> },
];

/** View: 2D plan or 3D model, and the steel framing view. */
function ViewMenu() {
  const view = useDesign((s) => s.view);
  const framing = useDesign((s) => s.framing);
  const [open, setOpen] = useState(false);
  const { setView, setFraming } = useDesign.getState();
  return (
    <div className="view-menu">
      <button className="view-btn" onClick={() => { if (!open && view === '2d') preload3D(); setOpen(!open); }} aria-expanded={open} aria-haspopup="true" title="Change the view">
        <span className="view-now">{view === '2d' ? '2D' : framing ? 'Frame' : '3D'}</span>
        <span className="view-word">View</span> ▾
      </button>
      {open && (
        <>
          <div className="view-scrim" onClick={() => setOpen(false)} />
          <div className="view-pop card" role="menu">
            <button role="menuitemradio" aria-checked={view === '2d'} className={view === '2d' ? 'on' : ''} onClick={() => { setView('2d'); setOpen(false); }}>
              <b>2D</b> <span>Floor plan to draw on</span>
            </button>
            <button role="menuitemradio" aria-checked={view === '3d'} className={view === '3d' ? 'on' : ''} onClick={() => { setView('3d'); setOpen(false); }}>
              <b>3D</b> <span>The finished house</span>
            </button>
            <label className="view-check">
              <input type="checkbox" checked={framing} onChange={(e) => { setFraming(e.target.checked); if (e.target.checked) setView('3d'); setOpen(false); }} />
              <span><b>Framing view</b><br /><small>An approximation of the steel frame: studs, tracks, joists and trusses</small></span>
            </label>
          </div>
        </>
      )}
    </div>
  );
}

export function Designer() {
  const settings = useSettings((s) => s.settings);
  const design = useDesign((s) => s.design);
  const view = useDesign((s) => s.view);
  const storyIndex = useDesign((s) => s.storyIndex);
  const { setStory, addStory, removeStory, undo, redo, change } = useDesign.getState();
  const canUndo = useDesign((s) => s.past.length > 0);
  const canRedo = useDesign((s) => s.future.length > 0);
  const [panel, setPanel] = useState<PanelId | null>(() => (window.innerWidth >= 900 ? 'cost' : null));
  const [menu, setMenu] = useState(false);
  const phone = useIsPhone();
  const sheetDrag = useSheetDrag((vh) => [vh * 0.3, vh * 0.55, vh * 0.88], 1, () => setPanel(null));
  const user = useAuth((s) => s.user);
  const isAdmin = useAuth((s) => s.isAdmin);
  const picker = useDesign((s) => s.picker);
  const [firstVisit] = useState(() => useDesign.getState().picker);
  const mode = useEditMode();
  const chosenMode = useDesign((s) => s.mode);
  const [bomOpen, setBomOpen] = useState(false);

  // On desktop the side column always shows a panel (cost by default).
  const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches;
  const shown: PanelId | null = panel ?? (isDesktop ? 'cost' : null);

  const est = useMemo(() => runEstimate(settings, design), [settings, design]);
  const totalLabel =
    est.status === 'ok' ? formatGyd(est.totalUsd, settings.currency.gydPerUsd) : est.status === 'engineering-required' ? 'Needs engineering' : 'G$0';

  const historyButtons = (
    <>
      <button onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo"><Undo2 size={20} /></button>
      <button onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo"><Redo2 size={20} /></button>
    </>
  );

  const panelBody = (id: PanelId) => {
    switch (id) {
      case 'cost': return <EstimatePanel estimate={est} settings={settings} />;
      case 'specs': return <SpecsPanel settings={settings} onOpenBom={() => setBomOpen(true)} />;
      case 'roof': return <RoofPanel />;
      case 'finishes': return <FinishesPanel settings={settings} />;
      case 'learn': return <LearnPanel settings={settings} />;
      case 'share': return <SharePanel estimate={est} settings={settings} />;
      case 'concrete': return <ConcretePanel settings={settings} />;
    }
  };

  return (
    <div className={`app ${panel ? 'panel-open' : ''} ${phone ? 'phone' : ''}`}>
      <header className="topbar">
        <a className="brand" href={settings.education.websiteUrl} target="_blank" rel="noreferrer" title="Frames and Supplies (Guyana)">
          <span className="logo">GF</span>
          <span className="brand-text">House Designer</span>
        </a>
        <input className="design-name" value={design.name} onChange={(e) => change((d) => { d.name = e.target.value; })} aria-label="Design name" />
        <div className="top-actions">
          <SaveButton />
          <button className="share-btn" onClick={() => setPanel('share')} title="Share this design: a link to see it in 3D, Facebook, WhatsApp" aria-label="Share">
            <ShareIcon /><span className="share-label">Share</span>
          </button>
          {!phone && historyButtons}
          <ViewMenu />
          {isDesktop && (
            <div className="seg view-toggle mode-toggle" title="Advanced mode: choose every material and get the full materials list">
              <button className={chosenMode === 'simple' ? 'on' : ''} onClick={() => useDesign.getState().setMode('simple')}>Simple</button>
              <button className={chosenMode === 'advanced' ? 'on' : ''} onClick={() => useDesign.getState().setMode('advanced')}>Advanced</button>
            </div>
          )}
          <button onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><Menu size={20} /></button>
        </div>
        {phone && menu && <div className="view-scrim" onClick={() => setMenu(false)} />}
        {menu && (
          <div className="menu card" onClick={() => setMenu(false)}>
            {!isDesktop && (
              <div className="seg view-toggle menu-mode" role="group" aria-label="Editing mode">
                <button className={chosenMode === 'simple' ? 'on' : ''} onClick={() => useDesign.getState().setMode('simple')}>Simple</button>
                <button className={chosenMode === 'advanced' ? 'on' : ''} onClick={() => useDesign.getState().setMode('advanced')}>Advanced</button>
              </div>
            )}
            <button onClick={() => useDesign.getState().setPicker(true)}>New design…</button>
            {cloudEnabled && user && <button onClick={() => useAuth.getState().setMyDesigns(true)}>My designs…</button>}
            <button onClick={() => setPanel('share')}>Share</button>
            <button disabled={est.status !== 'ok'} onClick={() => exportDrawingSet(design, settings, est)}>Export drawing set (PDF)…</button>
            {mode === 'advanced' && <button onClick={() => setBomOpen(true)}>Materials list…</button>}
            {cloudEnabled && <Link to="/gallery">Community gallery</Link>}
            {cloudEnabled && isAdmin && <Link to="/admin">Admin</Link>}
            {cloudEnabled && <hr className="menu-sep" />}
            {cloudEnabled && (user ? (
              <>
                <span className="menu-note">Signed in as <b>{user.email}</b></span>
                <button onClick={() => useAuth.getState().signOut()}>Sign out</button>
              </>
            ) : (
              <button onClick={() => useAuth.getState().openSignIn()}>Sign in</button>
            ))}
            <span className="menu-legal"><Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link></span>
          </div>
        )}
      </header>

      {!phone && <div className="floors">
        {design.stories.map((s, i) => (
          <button key={s.id} className={`chip ${i === storyIndex ? 'on' : ''}`} onClick={() => setStory(i)}>
            Floor {i + 1}
          </button>
        ))}
        {design.stories.length < 4 && (
          <button className="chip ghost" onClick={() => addStory(true)} title="Add a floor on top, copying the outside walls">+ Floor</button>
        )}
        {design.stories.length > 1 && (
          <button className="chip ghost" onClick={() => confirm(`Remove floor ${storyIndex + 1}?`) && removeStory(storyIndex)}>Remove floor</button>
        )}
        <label className="chip ghost wall-h">
          Wall height
          <select value={design.wallHeightFt} onChange={(e) => change((d) => { d.wallHeightFt = Number(e.target.value); })}>
            {[8, 9, 10].map((h) => <option key={h} value={h}>{h} ft</option>)}
          </select>
        </label>
      </div>}

      <main className="stage">
        {view === '2d' ? (
          <PlanEditor />
        ) : (
          <Suspense fallback={<div className="loading">Loading 3D…</div>}>
            <View3D design={design} />
          </Suspense>
        )}
        {view === '2d' && <Inspector />}
        {phone && (
          <div className={view === '2d' ? 'plan-actions' : 'scene-actions'}>
            {view === '2d' && <FloorPill />}
            <div className="history-buttons">{historyButtons}</div>
          </div>
        )}
      </main>

      {view === '2d' && !phone && <Toolbar />}

      {phone && (
        <MobileBar
          totalLabel={totalLabel}
          costOn={panel === 'cost'}
          onCost={() => setPanel(panel === 'cost' ? null : 'cost')}
          onOpenDrawer={() => setPanel(null)}
          items={[
            ...PANELS.filter((p) => p.id !== 'cost').map((p) => ({ id: p.id, label: p.label, icon: p.icon, on: panel === p.id, open: () => setPanel(p.id) })),
            ...(mode === 'advanced'
              ? [
                  { id: 'concrete', label: 'Concrete', icon: <BrickWall size={20} />, on: panel === 'concrete', open: () => setPanel('concrete') },
                  { id: 'bom', label: 'Materials', icon: <ClipboardList size={20} />, on: false, open: () => setBomOpen(true) },
                ]
              : []),
          ]}
        />
      )}

      {!phone && <nav className="panel-tabs">
        <button className="total-pill" onClick={() => setPanel(panel === 'cost' ? null : 'cost')}>
          <span className="muted small">Estimate · subject to contractor</span>
          <b>{totalLabel}</b>
        </button>
        {mode === 'advanced' && (
          <button className="ptab" onClick={() => setBomOpen(true)}>
            <span className="ico"><ClipboardList size={20} /></span>
            <span className="lbl">Materials</span>
          </button>
        )}
        {mode === 'advanced' && (
          <button className={`ptab ${shown === 'concrete' ? 'on' : ''}`} onClick={() => setPanel(panel === 'concrete' ? null : 'concrete')}>
            <span className="ico"><BrickWall size={20} /></span>
            <span className="lbl">Concrete</span>
          </button>
        )}
        {PANELS.map((p) => (
          <button key={p.id} className={`ptab ptab-${p.id} ${shown === p.id ? 'on' : ''}`} onClick={() => setPanel(panel === p.id ? null : p.id)}>
            <span className="ico">{p.icon}</span>
            <span className="lbl">{p.label}</span>
          </button>
        ))}
      </nav>}

      {bomOpen && est.status === 'ok' && <BomModal estimate={est} settings={settings} name={design.name} onClose={() => setBomOpen(false)} />}
      {picker && <TemplatePicker firstVisit={firstVisit && !useDesign.getState().design.stories.some((s) => s.walls.length)} />}

      <aside
        className={`sheet ${panel ? 'open' : ''} ${sheetDrag.dragging ? 'dragging' : ''}`}
        aria-hidden={!shown}
        style={phone ? { height: sheetDrag.height } : undefined}
      >
        {shown && (
          <>
            <div className="drag-handle" {...sheetDrag.handleProps} aria-label="Drag to resize" role="separator"><span /></div>
            <button className="sheet-close" onClick={() => setPanel(null)} aria-label="Close panel">×</button>
            <div className="sheet-body">{panelBody(shown)}</div>
          </>
        )}
      </aside>
    </div>
  );
}
