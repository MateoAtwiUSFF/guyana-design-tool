import { BrickWall, CarFront, CornerDownRight, DoorOpen, Grid2X2, LandPlot, Landmark, Layers, MousePointer2, PanelLeft, RectangleHorizontal, RectangleVertical, Shovel, Sofa, Square, SquareDashed } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { FURNITURE, FURNITURE_GROUPS, ROOM_TYPES, type FurnitureGroup } from '../model/catalog';
import { CONCRETE_LABELS } from '../model/concrete-edit';
import { furnitureSymbol, tintOf, type Part } from '../model/furniture-symbol';
import type { FurnitureKind, RoomType } from '../model/types';
import { type Tool, useDesign, useEditMode } from '../state/design-store';

export const same = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);

export interface ToolDef { t: Tool; icon: ReactNode; label: string }

/** A low wall standing on the floor line. */
const KNEE_ICON = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d="M2 20h20M5 20v-8h14v8M9 12v8M15 12v8" /></svg>;

/** The drawing tools for each mode, in toolbar order (concrete and furniture have their own menus). */
export function toolsFor(mode: 'simple' | 'advanced'): ToolDef[] {
  return mode === 'simple'
    ? [
        { t: { kind: 'select' }, icon: <MousePointer2 />, label: 'Select' },
        { t: { kind: 'wall', exterior: true }, icon: <BrickWall />, label: 'Walls' },
        { t: { kind: 'wall', exterior: false, knee: true }, icon: KNEE_ICON, label: 'Knee wall' },
        { t: { kind: 'rect' }, icon: <Square />, label: 'Box' },
        { t: { kind: 'opening', opening: 'window' }, icon: <Grid2X2 />, label: 'Window' },
        { t: { kind: 'opening', opening: 'door' }, icon: <DoorOpen />, label: 'Door' },
      ]
    : [
        { t: { kind: 'select' }, icon: <MousePointer2 />, label: 'Select' },
        { t: { kind: 'rect' }, icon: <Square />, label: 'House' },
        { t: { kind: 'wall', exterior: true }, icon: <BrickWall />, label: 'Outside wall' },
        { t: { kind: 'wall', exterior: false }, icon: <PanelLeft />, label: 'Inside wall' },
        { t: { kind: 'wall', exterior: false, knee: true }, icon: KNEE_ICON, label: 'Knee wall' },
        { t: { kind: 'opening', opening: 'window' }, icon: <Grid2X2 />, label: 'Window' },
        { t: { kind: 'opening', opening: 'door' }, icon: <DoorOpen />, label: 'Door' },
        { t: { kind: 'porch' }, icon: <Landmark />, label: 'Gallery' },
        { t: { kind: 'stair' }, icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M2 20h5v-5h5v-5h5V5h5" /></svg>, label: 'Stairs' },
        { t: { kind: 'carport' }, icon: <CarFront />, label: 'Carport' },
        { t: { kind: 'site' }, icon: <LandPlot />, label: 'Land' },
      ];
}

export const CONCRETE_ITEMS = [
  ['column', <RectangleVertical />, 'Column', 'Square concrete column'],
  ['beam', <RectangleHorizontal />, 'Beam', 'Concrete beam between two points'],
  ['slab', <Layers />, 'Slab', 'Patio, path, driveway or tank stand'],
  ['footing', <SquareDashed />, 'Footing', 'Square pad under a point'],
  ['turndown', <CornerDownRight />, 'Turndown', 'Thickened edge along a slab'],
] as const;

/** Icon and name of the tool in hand, for the phone's tool button. */
export function toolLabel(tool: Tool, mode: 'simple' | 'advanced'): { icon: ReactNode; label: string } {
  if (tool.kind === 'furniture') return { icon: <Sofa />, label: FURNITURE[tool.furniture].label };
  if (tool.kind === 'concrete') return { icon: CONCRETE_ITEMS.find((c) => c[0] === tool.item)![1], label: CONCRETE_LABELS[tool.item] };
  const d = [...toolsFor(mode), ...toolsFor(mode === 'simple' ? 'advanced' : 'simple')].find((x) => same(x.t, tool));
  return d ? { icon: d.icon, label: d.label } : { icon: <MousePointer2 />, label: 'Select' };
}

export function Toolbar() {
  const tool = useDesign((s) => s.tool);
  const setTool = useDesign((s) => s.setTool);
  const [menu, setMenu] = useState<null | 'room' | 'furniture' | 'concrete' | 'foundation'>(null);
  const [group, setGroup] = useState<FurnitureGroup>(tool.kind === 'furniture' ? FURNITURE[tool.furniture].group : 'kitchen');
  const mode = useEditMode();

  const btn = (t: Tool, icon: ReactNode, label: string) => (
    <button className={`tool ${same(tool, t) ? 'on' : ''}`} onClick={() => { setTool(t); setMenu(null); }} title={label}>
      <span className="ico" aria-hidden>{icon}</span>
      <span className="lbl">{label}</span>
    </button>
  );

  const furnish = (
    <button className={`tool ${tool.kind === 'furniture' ? 'on' : ''}`} onClick={() => setMenu(menu === 'furniture' ? null : 'furniture')} aria-expanded={menu === 'furniture'}>
      <span className="ico" aria-hidden><Sofa /></span>
      <span className="lbl">{tool.kind === 'furniture' ? FURNITURE[tool.furniture].label : 'Furnish'} ▾</span>
    </button>
  );

  return (
    <div className="toolbar-wrap">
      {menu === 'room' && (
        <div className="tool-menu">
          {(Object.keys(ROOM_TYPES) as RoomType[]).map((k) => (
            <button key={k} className="chip" onClick={() => { setTool({ kind: 'room', room: k }); setMenu(null); }}>
              <i className="swatch" style={{ background: ROOM_TYPES[k].color }} /> {ROOM_TYPES[k].label}
            </button>
          ))}
        </div>
      )}
      {menu === 'furniture' && (
        <div className="tool-menu furn-menu">
          <div className="furn-tabs" role="tablist">
            {FURNITURE_GROUPS.map((g) => (
              <button key={g.id} role="tab" aria-selected={group === g.id} className={`furn-tab ${group === g.id ? 'on' : ''}`} onClick={() => setGroup(g.id)}>{g.label}</button>
            ))}
          </div>
          <div className="furn-items">
            {(Object.keys(FURNITURE) as FurnitureKind[]).filter((k) => FURNITURE[k].group === group).map((k) => (
              <button key={k} className={`furn-item ${tool.kind === 'furniture' && tool.furniture === k ? 'on' : ''}`} onClick={() => { setTool({ kind: 'furniture', furniture: k }); setMenu(null); }}>
                <FurnitureIcon kind={k} />
                <span>{FURNITURE[k].label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {(menu === 'concrete' || menu === 'foundation') && (
        <div className="tool-menu cc-menu">
          {CONCRETE_ITEMS.filter((c) => (menu === 'concrete') === ['column', 'beam', 'slab'].includes(c[0])).map(([k, ico, label, sub]) => (
            <button key={k} className={`furn-item ${tool.kind === 'concrete' && tool.item === k ? 'on' : ''}`} onClick={() => { setTool({ kind: 'concrete', item: k }); setMenu(null); }}>
              <span className="cc-ico" aria-hidden>{ico}</span>
              <span><b>{label}</b><br /><small>{sub}</small></span>
            </button>
          ))}
        </div>
      )}
      <div className="toolbar" role="toolbar" aria-label="Drawing tools">
        {toolsFor(mode).map((d) => <Fragment key={d.label}>{btn(d.t, d.icon, d.label)}</Fragment>)}
        {mode === 'advanced' && (<>
        <button className={`tool ${tool.kind === 'concrete' && ['column', 'beam', 'slab'].includes(tool.item) ? 'on' : ''}`} onClick={() => setMenu(menu === 'concrete' ? null : 'concrete')} aria-expanded={menu === 'concrete'}>
          <span className="ico" aria-hidden><BrickWall /></span>
          <span className="lbl">{tool.kind === 'concrete' && ['column', 'beam', 'slab'].includes(tool.item) ? CONCRETE_LABELS[tool.item] : 'Concrete'} ▾</span>
        </button>
        <button className={`tool ${tool.kind === 'concrete' && ['footing', 'turndown'].includes(tool.item) ? 'on' : ''}`} onClick={() => setMenu(menu === 'foundation' ? null : 'foundation')} aria-expanded={menu === 'foundation'}>
          <span className="ico" aria-hidden><Shovel /></span>
          <span className="lbl">{tool.kind === 'concrete' && ['footing', 'turndown'].includes(tool.item) ? CONCRETE_LABELS[tool.item] : 'Foundation'} ▾</span>
        </button>
        </>)}
        {furnish}
      </div>
    </div>
  );
}

/** The piece's plan symbol, fitted into a small square. */
export function FurnitureIcon({ kind }: { kind: FurnitureKind }) {
  const c = FURNITURE[kind];
  const size = Math.max(c.w, c.d) + 0.4;
  const px = size / 40;
  const tint = `rgb(${tintOf(c.color).join(',')})`;
  return (
    <svg className="furn-ico" viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden>
      {furnitureSymbol(kind, c.w, c.d).map((p: Part, i) => {
        const fill = 'fill' in p ? (p.fill === 'paper' ? '#fff' : p.fill === 'tint' ? tint : 'none') : 'none';
        const a = { fill, stroke: '#4b5563', strokeWidth: 1.2 * px, strokeDasharray: p.dash ? `${3 * px} ${2 * px}` : undefined };
        if (p.t === 'rect') return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.r ?? 0} {...a} />;
        if (p.t === 'ellipse') return <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} {...a} />;
        if (p.t === 'line') return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...a} />;
        return <polygon key={i} points={p.pts.map((q) => q.join(',')).join(' ')} {...a} />;
      })}
    </svg>
  );
}
