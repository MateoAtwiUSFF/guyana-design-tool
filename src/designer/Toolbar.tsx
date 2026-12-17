import { useState } from 'react';
import { FURNITURE, FURNITURE_GROUPS, ROOM_TYPES, type FurnitureGroup } from '../model/catalog';
import { CONCRETE_LABELS } from '../model/concrete-edit';
import { furnitureSymbol, tintOf, type Part } from '../model/furniture-symbol';
import type { FurnitureKind, RoomType } from '../model/types';
import { type Tool, useDesign, useEditMode } from '../state/design-store';

const same = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);

export function Toolbar() {
  const tool = useDesign((s) => s.tool);
  const setTool = useDesign((s) => s.setTool);
  const [menu, setMenu] = useState<null | 'room' | 'furniture' | 'concrete' | 'foundation'>(null);
  const [group, setGroup] = useState<FurnitureGroup>(tool.kind === 'furniture' ? FURNITURE[tool.furniture].group : 'kitchen');
  const mode = useEditMode();

  const btn = (t: Tool, icon: string, label: string) => (
    <button className={`tool ${same(tool, t) ? 'on' : ''}`} onClick={() => { setTool(t); setMenu(null); }} title={label}>
      <span className="ico" aria-hidden>{icon}</span>
      <span className="lbl">{label}</span>
    </button>
  );

  const furnish = (
    <button className={`tool ${tool.kind === 'furniture' ? 'on' : ''}`} onClick={() => setMenu(menu === 'furniture' ? null : 'furniture')} aria-expanded={menu === 'furniture'}>
      <span className="ico" aria-hidden>🛋</span>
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
          {(menu === 'concrete'
            ? ([['column', '■', 'Column', 'Square concrete column'], ['beam', '▭', 'Beam', 'Concrete beam between two points'], ['slab', '▱', 'Slab', 'Patio, path, driveway or tank stand']] as const)
            : ([['footing', '⬚', 'Footing', 'Square pad under a point'], ['turndown', '⊓', 'Turndown', 'Thickened edge along a slab']] as const)
          ).map(([k, ico, label, sub]) => (
            <button key={k} className={`furn-item ${tool.kind === 'concrete' && tool.item === k ? 'on' : ''}`} onClick={() => { setTool({ kind: 'concrete', item: k }); setMenu(null); }}>
              <span className="cc-ico" aria-hidden>{ico}</span>
              <span><b>{label}</b><br /><small>{sub}</small></span>
            </button>
          ))}
        </div>
      )}
      {mode === 'simple' ? (
      <div className="toolbar" role="toolbar" aria-label="Drawing tools">
        {btn({ kind: 'select' }, '👆', 'Select')}
        {btn({ kind: 'wall', exterior: true }, '▬', 'Walls')}
        {btn({ kind: 'rect' }, '⬜', 'Box')}
        {btn({ kind: 'opening', opening: 'window' }, '🪟', 'Window')}
        {btn({ kind: 'opening', opening: 'door' }, '🚪', 'Door')}
        {furnish}
      </div>
      ) : (
      <div className="toolbar" role="toolbar" aria-label="Drawing tools">
        {btn({ kind: 'select' }, '👆', 'Select')}
        {btn({ kind: 'rect' }, '⬜', 'House')}
        {btn({ kind: 'wall', exterior: true }, '▬', 'Outside wall')}
        {btn({ kind: 'wall', exterior: false }, '┃', 'Inside wall')}
        {btn({ kind: 'opening', opening: 'window' }, '🪟', 'Window')}
        {btn({ kind: 'opening', opening: 'door' }, '🚪', 'Door')}
        {btn({ kind: 'porch' }, '🏛', 'Gallery')}
        {btn({ kind: 'stair' }, '🪜', 'Stairs')}
        {btn({ kind: 'carport' }, '🚗', 'Carport')}
        {btn({ kind: 'site' }, '📐', 'Land')}
        <button className={`tool ${tool.kind === 'concrete' && ['column', 'beam', 'slab'].includes(tool.item) ? 'on' : ''}`} onClick={() => setMenu(menu === 'concrete' ? null : 'concrete')} aria-expanded={menu === 'concrete'}>
          <span className="ico" aria-hidden>🧱</span>
          <span className="lbl">{tool.kind === 'concrete' && ['column', 'beam', 'slab'].includes(tool.item) ? CONCRETE_LABELS[tool.item] : 'Concrete'} ▾</span>
        </button>
        <button className={`tool ${tool.kind === 'concrete' && ['footing', 'turndown'].includes(tool.item) ? 'on' : ''}`} onClick={() => setMenu(menu === 'foundation' ? null : 'foundation')} aria-expanded={menu === 'foundation'}>
          <span className="ico" aria-hidden>⛏</span>
          <span className="lbl">{tool.kind === 'concrete' && ['footing', 'turndown'].includes(tool.item) ? CONCRETE_LABELS[tool.item] : 'Foundation'} ▾</span>
        </button>
{furnish}
      </div>
      )}
    </div>
  );
}

/** The piece's plan symbol, fitted into a small square. */
function FurnitureIcon({ kind }: { kind: FurnitureKind }) {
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
