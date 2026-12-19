// Phones: one bar at the bottom (Select, the tool in hand, Design, price) and
// a drawer that slides up with everything that can be placed, grouped in tabs.
// The floor switcher floats on the plan instead of taking a row.
import { useState, type ReactNode } from 'react';
import { FURNITURE, FURNITURE_GROUPS, type FurnitureGroup } from '../model/catalog';
import type { FurnitureKind } from '../model/types';
import { type Tool, useDesign, useEditMode } from '../state/design-store';
import { useSheetDrag } from '../ui/useSheetDrag';
import { CONCRETE_ITEMS, FurnitureIcon, same, toolLabel, toolsFor } from './Toolbar';

export interface DesignItem { id: string; label: string; icon: ReactNode; on: boolean; open: () => void }

type Tab = 'build' | 'furniture' | 'concrete' | 'design';

export function MobileBar({ totalLabel, onCost, costOn, items, onOpenDrawer }: {
  totalLabel: string;
  onCost: () => void;
  costOn: boolean;
  /** The panels (Finish, Roof, Colours, ...) for the Design tab. */
  items: DesignItem[];
  /** Called when the drawer opens, so the panel sheet can close. */
  onOpenDrawer: () => void;
}) {
  const tool = useDesign((s) => s.tool);
  const view = useDesign((s) => s.view);
  const { setTool, setView } = useDesign.getState();
  const mode = useEditMode();
  const [tab, setTab] = useState<Tab | null>(null);
  const [group, setGroup] = useState<FurnitureGroup>(tool.kind === 'furniture' ? FURNITURE[tool.furniture].group : 'kitchen');
  const drag = useSheetDrag((vh) => [Math.min(vh * 0.62, Math.max(252, vh * 0.36)), vh * 0.72], 0, () => setTab(null));

  const open = (t: Tab) => {
    if (tab === t) { setTab(null); return; }
    onOpenDrawer();
    setTab(t);
  };
  const pick = (t: Tool) => {
    setTool(t);
    if (view !== '2d') setView('2d');
    setTab(null);
  };

  const inHand = toolLabel(tool, mode);
  const selecting = tool.kind === 'select';
  const adding = tab !== null && tab !== 'design';
  const activeTool = !selecting && view === '2d';
  const tabs: [Tab, string][] = [
    ['build', 'Build'],
    ['furniture', 'Furniture'],
    ...(mode === 'advanced' ? [['concrete', 'Concrete'] as [Tab, string]] : []),
    ['design', 'Design'],
  ];

  return (
    <div className="mbar-wrap">
      {tab && (
        <>
          <div className="drawer-scrim" onClick={() => setTab(null)} />
          <div className={`drawer ${drag.dragging ? 'dragging' : ''}`} style={{ height: drag.height }} role="dialog" aria-label="Add to the design">
            <div className="drag-handle" {...drag.handleProps} aria-label="Drag to resize" role="separator"><span /></div>
            <div className="drawer-tabs" role="tablist">
              {tabs.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            <div key={tab} className="drawer-body">
              {tab === 'build' && (
                <div className="drawer-grid">
                  {toolsFor(mode).map((d) => (
                    <button key={d.label} className={`drawer-item ${same(tool, d.t) ? 'on' : ''}`} onClick={() => pick(d.t)}>
                      <span className="ico" aria-hidden>{d.icon}</span><span>{d.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {tab === 'furniture' && (
                <>
                  <div className="furn-tabs">
                    {FURNITURE_GROUPS.map((g) => (
                      <button key={g.id} className={`furn-tab ${group === g.id ? 'on' : ''}`} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.label}</button>
                    ))}
                  </div>
                  <div className="drawer-grid">
                    {(Object.keys(FURNITURE) as FurnitureKind[]).filter((k) => FURNITURE[k].group === group).map((k) => (
                      <button key={k} className={`drawer-item ${tool.kind === 'furniture' && tool.furniture === k ? 'on' : ''}`} onClick={() => pick({ kind: 'furniture', furniture: k })}>
                        <FurnitureIcon kind={k} /><span>{FURNITURE[k].label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {tab === 'concrete' && (
                <div className="drawer-grid">
                  {CONCRETE_ITEMS.map(([k, ico, label, sub]) => (
                    <button key={k} className={`drawer-item ${tool.kind === 'concrete' && tool.item === k ? 'on' : ''}`} onClick={() => pick({ kind: 'concrete', item: k })} title={sub}>
                      <span className="ico cc-ico" aria-hidden>{ico}</span><span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
              {tab === 'design' && (
                <div className="drawer-grid">
                  {items.map((it) => (
                    <button key={it.id} className={`drawer-item ${it.on ? 'on' : ''}`} onClick={() => { setTab(null); it.open(); }}>
                      <span className="ico" aria-hidden>{it.icon}</span><span>{it.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
      <nav className="mbar">
        <button className={`mbtn ${!tab && selecting && view === '2d' ? 'on' : ''}`} onClick={() => {
          // Keep what is selected: Select is also how you get back to it.
          const keep = useDesign.getState().selection;
          pick({ kind: 'select' });
          if (keep) useDesign.getState().select(keep);
        }}>
          <svg aria-hidden width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M4 3l16 9-7 1 4 7-3 1.5-4-7-4 5z" />
          </svg>
          <span className="lbl">Select</span>
        </button>
        <button className={`mbtn mbtn-tool ${(adding || (!tab && activeTool)) ? 'on' : ''}`} onClick={() => adding ? setTab(null) : open(tool.kind === 'furniture' ? 'furniture' : tool.kind === 'concrete' ? 'concrete' : 'build')} aria-expanded={adding}>
          <span className="ico" aria-hidden>{activeTool ? inHand.icon : '＋'}</span>
          <span className="lbl">{activeTool ? inHand.label : 'Add ▴'}</span>
        </button>
        <button className={`mbtn ${tab === 'design' || items.some((i) => i.on) ? 'on' : ''}`} onClick={() => open('design')} aria-expanded={tab === 'design'}>
          <svg aria-hidden width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
            <circle cx="8.5" cy="7" r="2.5" /><circle cx="15.5" cy="17" r="2.5" />
          </svg>
          <span className="lbl">Design ▴</span>
        </button>
        <button className={`total-pill ${costOn ? 'on' : ''}`} onClick={() => { setTab(null); onCost(); }}>
          <span className="muted small">Estimate · subject to contractor</span>
          <b>{totalLabel}</b>
        </button>
      </nav>
    </div>
  );
}

/** Floor switcher floating on the plan: which floor, add or remove one, wall height. */
export function FloorPill() {
  const design = useDesign((s) => s.design);
  const storyIndex = useDesign((s) => s.storyIndex);
  const { setStory, addStory, removeStory, change } = useDesign.getState();
  const [open, setOpen] = useState(false);
  return (
    <div className="floor-pill">
      {open && (
        <>
          <div className="view-scrim" onClick={() => setOpen(false)} />
          <div className="floor-pop card">
            {design.stories.map((s, i) => (
              <button key={s.id} className={`chip ${i === storyIndex ? 'on' : ''}`} onClick={() => { setStory(i); setOpen(false); }}>Floor {i + 1}</button>
            ))}
            {design.stories.length < 4 && (
              <button className="chip ghost" onClick={() => { addStory(true); setOpen(false); }}>+ Add a floor</button>
            )}
            {design.stories.length > 1 && (
              <button className="chip ghost" onClick={() => { if (confirm(`Remove floor ${storyIndex + 1}?`)) removeStory(storyIndex); setOpen(false); }}>Remove floor {storyIndex + 1}</button>
            )}
            <label className="chip ghost wall-h">
              Wall height
              <select value={design.wallHeightFt} onChange={(e) => change((d) => { d.wallHeightFt = Number(e.target.value); })}>
                {[8, 9, 10].map((h) => <option key={h} value={h}>{h} ft</option>)}
              </select>
            </label>
          </div>
        </>
      )}
      <button className="floor-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        Floor {storyIndex + 1}{design.stories.length > 1 ? ` of ${design.stories.length}` : ''} ▾
      </button>
    </div>
  );
}
