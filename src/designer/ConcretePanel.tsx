// Concrete and rebar takeoff, by part, and the same walls in concrete block.
import { useMemo, useState } from 'react';
import { BAR_LB_PER_FT, concreteTakeoff, type ConcreteItem } from '../estimator/concrete';
import type { Settings } from '../estimator/settings';
import { useDesign } from '../state/design-store';

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString();
const n0 = (v: number) => Math.round(v).toLocaleString();
const lbOf = (i: ConcreteItem) => (i.rebar['#3'] ?? 0) * BAR_LB_PER_FT['#3'] + (i.rebar['#4'] ?? 0) * BAR_LB_PER_FT['#4'];

function Items({ items }: { items: ConcreteItem[] }) {
  return (
    <ul className="cc-items">
      {items.map((i) => (
        <li key={i.id}>
          <div><b>{i.label}</b>{i.drawn && <span className="cc-tag">drawn</span>}<br /><span className="muted small">{i.detail}</span></div>
          <div className="cc-num">{i.yd3.toFixed(2)} yd³<br /><span className="muted small">{n0(lbOf(i))} lb rebar</span></div>
        </li>
      ))}
    </ul>
  );
}

export function ConcretePanel({ settings }: { settings: Settings }) {
  const design = useDesign((s) => s.design);
  const t = useMemo(() => concreteTakeoff(settings, design), [settings, design]);
  const [open, setOpen] = useState<string | null>('foundation');
  const c = settings.concrete;
  return (
    <div className="panel concrete-panel">
      <h2>Concrete and rebar</h2>
      <div className="cc-tiles">
        <div className="cc-tile"><span className="muted small">Concrete</span><b>{n1(t.yd3)} yd³</b><span className="muted small">{n1(t.m3)} m³</span></div>
        <div className="cc-tile"><span className="muted small">Rebar</span><b>{n0(t.rebarLb)} lb</b><span className="muted small">{n0(t.rebarKg)} kg</span></div>
        <div className="cc-tile"><span className="muted small">Bars to buy ({c.rebarStockFt} ft)</span><b>{t.bars.map((b) => `${b.lengths} × ${b.size}`).join(', ') || 'None'}</b><span className="muted small">with {Math.round(c.rebarWaste * 100)}% for laps</span></div>
      </div>

      <div className="cc-parts">
        {t.parts.map((p) => (
          <section key={p.id} className={`cc-part ${open === p.id ? 'open' : ''}`}>
            <button className="cc-part-head" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
              <span>{p.label}</span>
              <span className="cc-num">{p.id === 'walls' ? 'Steel frame' : `${p.yd3.toFixed(2)} yd³ · ${n0(p.rebarLb)} lb`}</span>
            </button>
            {open === p.id && (p.id === 'walls'
              ? <p className="muted small cc-note">The walls are light-gauge steel, so they take no concrete. Below is what they would take in concrete block.</p>
              : p.items.length ? <Items items={p.items} /> : <p className="muted small cc-note">Nothing here yet. Draw it with the Concrete and Foundation tools.</p>)}
          </section>
        ))}
      </div>

      <h3>If the walls were concrete block</h3>
      <div className="cc-tiles">
        <div className="cc-tile"><span className="muted small">Blocks ({c.blockThicknessIn}" × {c.blockHeightIn}" × {c.blockLengthIn}")</span><b>{n0(t.block.blocks)}</b><span className="muted small">for {n0(t.block.wallAreaSqft)} sq ft of wall, +{Math.round(c.blockWaste * 100)}%</span></div>
        <div className="cc-tile"><span className="muted small">Cement for mortar</span><b>{t.block.mortarBags} bags</b><span className="muted small">94 lb (42.5 kg) bags</span></div>
        <div className="cc-tile"><span className="muted small">Extra concrete and rebar</span><b>{t.block.yd3.toFixed(1)} yd³</b><span className="muted small">{n0(t.block.rebarLb)} lb rebar</span></div>
      </div>
      <Items items={t.block.items} />

      <p className="muted small cc-note">
        Estimating quantities only. Slabs use #3 bars at 12 in each way; footings, turndowns, columns and beams use #4 bars with #3 ties.
        {` ${Math.round(c.concreteWaste * 100)}%`} extra concrete is included in the total. A structural engineer sets the real sizes and reinforcement.
      </p>
    </div>
  );
}
