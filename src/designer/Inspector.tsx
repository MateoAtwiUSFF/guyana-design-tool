// Edit the selected wall, opening, room or furniture.
import { useIsPhone, useSheetDrag } from '../ui/useSheetDrag';
import { canNudge, nudgeSelection } from '../model/nudge';
import { DOOR_STYLES, doorStyle } from '../model/door-styles';
import { doorSymbol, swingArcPath } from '../model/door-symbol';
import { useState } from 'react';
import { FURNITURE, ROOM_TYPES, furnitureSize } from '../model/catalog';
import { uid } from '../model/factory';
import { concreteOf, footingsUnderColumns, turndownsAlongEdges, wallTop } from '../model/concrete-edit';
import { TREAD_MAX_FT, TREAD_MIN_FT, stairGeometry, treadOf } from '../model/levels';
import { isKneeWall, KNEE_DEFAULT_FT, KNEE_MIN_FT, wallHeightOf, wallLength } from '../model/geometry';
import type { Dir, DoorStyle, Opening, Porch, Room, RoomType, Stair, Wall, WindowStyle } from '../model/types';
import { CATEGORY_LABELS, type CatalogCategory } from '../estimator/catalog';
import { itemsOf } from '../estimator/specs';
import { polygonArea, roomArea } from '../model/geometry';
import { currentStory, useDesign, useEditMode } from '../state/design-store';
import { useSettings } from '../state/settings-store';
import { deleteFromStory } from './PlanEditor';

const ftIn = (ft: number) => `${Math.floor(ft)}' ${Math.round((ft % 1) * 12)}"`;

function Num({ label, value, onChange, step = 0.25, min = 0 }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="num">
        <button onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))} aria-label={`Less ${label}`}>−</button>
        <input type="number" inputMode="decimal" step={step} min={min} value={+value.toFixed(2)} onChange={(e) => onChange(Math.max(min, Number(e.target.value) || 0))} />
        <button onClick={() => onChange(+(value + step).toFixed(2))} aria-label={`More ${label}`}>+</button>
      </span>
    </label>
  );
}

/** A material picker for one surface; the first option keeps the default. */
function MaterialSelect({ label, category, value, onChange, defaultName }: { label: string; category: CatalogCategory; value: string | undefined; onChange: (v: string | undefined) => void; defaultName: string }) {
  const settings = useSettings((s) => s.settings);
  const design = useDesign((s) => s.design);
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">Default ({defaultName})</option>
        {itemsOf(settings, design, category).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
    </label>
  );
}

export function Inspector() {
  const state = useDesign();
  const mode = useEditMode();
  const settings = useSettings((s) => s.settings);
  const { selection, storyIndex, change, select } = state;
  const story = currentStory(state);
  const phone = useIsPhone();
  const drag = useSheetDrag((vh) => [58, vh * 0.3, vh * 0.6], 1);
  if (!selection) return null;

  const del = () => {
    change((d) => deleteFromStory(d, storyIndex, selection));
    select(null);
  };
  const edit = (fn: (s: typeof story) => void) => change((d) => fn(d.stories[storyIndex]!));

  let body: React.ReactNode = null;
  if (selection.kind === 'wall') {
    const w = story.walls.find((x) => x.id === selection.id);
    if (!w) return null;
    const full = state.design.wallHeightFt;
    body = (
      <>
        <h3>{w.exterior ? 'Outside wall' : isKneeWall(w, full) ? 'Knee wall' : 'Inside wall'} · {ftIn(wallLength(w))}</h3>
        {mode === 'advanced' ? (
          <>
            <label className="field check">
              <input type="checkbox" checked={w.exterior} onChange={(e) => edit((s) => { s.walls.find((x) => x.id === w.id)!.exterior = e.target.checked; })} />
              <span>Outside wall (gets cladding)</span>
            </label>
            {w.exterior && (
              <MaterialSelect label="Outside finish on this wall" category="siding" value={w.siding} defaultName={CATEGORY_LABELS.siding.toLowerCase()}
                onChange={(v) => edit((s) => { const t = s.walls.find((x) => x.id === w.id)!; if (v) t.siding = v; else delete t.siding; })} />
            )}
          </>
        ) : (
          <p className="muted small">Inside or outside is worked out for you: walls on the edge of the house are outside walls.</p>
        )}
        {!w.exterior && (() => {
          const knee = isKneeWall(w, full);
          const hasOpenings = story.openings.some((o) => o.wallId === w.id);
          const setH = (v: number | null) => edit((s) => {
            const t = s.walls.find((x) => x.id === w.id)!;
            if (v == null || v >= full - 0.01) delete t.heightFt;
            else t.heightFt = Math.max(KNEE_MIN_FT, v);
          });
          return (
            <>
              <div className="field">
                <span>Height</span>
                <div className="seg">
                  <button className={!knee ? 'on' : ''} onClick={() => setH(null)}>Full height</button>
                  <button className={knee ? 'on' : ''} disabled={hasOpenings} onClick={() => setH(KNEE_DEFAULT_FT)}>Knee wall</button>
                </div>
              </div>
              {knee && (
                <div className="fields">
                  <Num label="Height ft" value={wallHeightOf(w, full)} step={0.25} min={KNEE_MIN_FT} onChange={(v) => setH(Math.min(v, full - 0.25))} />
                </div>
              )}
              {knee
                ? <p className="muted small">A part-height wall: open above, so it never closes off a room. Good beside stairs, round a kitchen counter or between living and dining. It takes no doors or windows.</p>
                : hasOpenings && <p className="muted small">Take the doors and windows off this wall to make it a knee wall.</p>}
            </>
          );
        })()}
        <p className="muted small">Drag the round handles to move the wall ends.</p>
      </>
    );
  } else if (selection.kind === 'opening') {
    const o = story.openings.find((x) => x.id === selection.id);
    if (!o) return null;
    const set = (k: 'widthFt' | 'heightFt' | 'sillFt', v: number) => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t[k] = v; });
    const chooseStyle = (next: WindowStyle | DoorStyle) => edit((s) => {
      const t = s.openings.find((x) => x.id === o.id)!;
      // A door still at its style's usual width takes the new style's usual width.
      if (t.kind === 'door' && Math.abs(t.widthFt - doorStyle(t.style).widthFt) < 0.05) {
        const w = s.walls.find((x) => x.id === t.wallId);
        const L = w ? Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) : Infinity;
        t.widthFt = Math.min(doorStyle(next).widthFt, L - 0.5);
        t.offsetFt = Math.max(t.widthFt / 2, Math.min(L - t.widthFt / 2, t.offsetFt));
      }
      t.style = next;
    });
    body = (
      <>
        <h3>{o.kind === 'window' ? 'Window' : doorStyle(o.style).label}</h3>
        <div className="fields">
          <Num label="Width ft" value={o.widthFt} onChange={(v) => set('widthFt', Math.max(1, v))} />
          <Num label="Height ft" value={o.heightFt} onChange={(v) => set('heightFt', Math.max(1, v))} />
          {o.kind === 'window' && <Num label="Sill ft" value={o.sillFt} onChange={(v) => set('sillFt', v)} />}
          {o.kind === 'window' && <label className="field">
            <span>Style</span>
            <select
              value={o.style ?? (o.kind === 'window' ? 'sliding' : 'single')}
              onChange={(e) => chooseStyle(e.target.value as WindowStyle | DoorStyle)}
            >
              {(o.kind === 'window'
                ? [['sliding', 'Sliding'], ['casement', 'Casement'], ['jalousie', 'Jalousie (louvres)'], ['demerara', 'Demerara window'], ['fixed', 'Fixed']]
                : DOOR_STYLES.map((d) => [d.id, d.label])
              ).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>}
        </div>
        {o.kind === 'door' && (() => {
          const ds = doorStyle(o.style);
          const flipSide = ds.swings || ds.id === 'barn' || ds.id === 'bifold';
          const flipEnd = ds.id === 'single' || ds.id === 'pocket' || ds.id === 'barn' || (ds.id === 'bifold' && o.widthFt <= 3.5);
          return (
            <>
              <DoorStylePicker value={ds.id} onPick={chooseStyle} />
              {(flipSide || flipEnd) && (
                <div className="row-btns">
                  {flipSide && <button className="btn small" onClick={() => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t.swingFlip = !t.swingFlip; })}>⇅ {ds.swings ? 'Swing' : 'Move'} to other side</button>}
                  {flipEnd && <button className="btn small" onClick={() => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t.hingeFlip = !t.hingeFlip; })}>⇄ {ds.id === 'single' ? 'Hinge other end' : ds.id === 'bifold' ? 'Fold from other end' : 'Slide the other way'}</button>}
                </div>
              )}
              <p className="muted small">{ds.note}{ds.swings ? ` Shortcut: F flips the swing${ds.id === 'single' ? ', Shift+F the hinge' : ''}.` : ''}</p>
            </>
          );
        })()}
        {o.style === 'demerara' && <p className="muted small">The Demerara window: a sloping louvred shutter that shades the glass and lets air in even when it rains. A Guyanese original.</p>}
        {o.style === 'jalousie' && <p className="muted small">Jalousie windows are rows of glass louvres that tilt open for breeze.</p>}
        <p className="muted small">Each opening gets extra studs on both sides, a box header above and short "cripple" studs. Drag it along the wall to move it.</p>
      </>
    );
  } else if (selection.kind === 'room') {
    const r = story.rooms.find((x) => x.id === selection.id);
    if (!r) return null;
    const upd = (fn: (t: Room) => void) => edit((s) => fn(s.rooms.find((x) => x.id === r.id)!));
    body = (
      <>
        <h3>Room · {Math.round(roomArea(r))} sq ft</h3>
        <div className="fields">
          <label className="field"><span>Name</span><input value={r.name} onChange={(e) => upd((t) => { t.name = e.target.value; })} /></label>
          <label className="field">
            <span>Type</span>
            <select value={r.type} onChange={(e) => upd((t) => { t.type = e.target.value as RoomType; })}>
              {(Object.keys(ROOM_TYPES) as RoomType[]).map((k) => <option key={k} value={k}>{ROOM_TYPES[k].label}</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">Rooms are made from the walls. Move, add or remove walls to change a room's size; a space with no wall between two rooms becomes one combined room.</p>
        {mode === 'advanced' && (
          <div className="fields">
            {(['flooring', 'wallFinish', 'ceiling'] as const).map((k) => (
              <MaterialSelect key={k} label={k === 'flooring' ? 'Floor' : k === 'wallFinish' ? 'Walls' : 'Ceiling'}
                category={k === 'flooring' ? 'flooring' : k === 'wallFinish' ? 'wall-finish' : 'ceiling'}
                value={r.finishes?.[k]} defaultName={settings.trimTiers[state.design.specs?.trim ?? 'comfortable']?.label ?? 'trim level'}
                onChange={(v) => upd((t) => { t.finishes = { ...(t.finishes ?? {}), [k]: v }; if (!v) delete t.finishes[k]; })} />
            ))}
          </div>
        )}
        {r.type === 'bathroom' && <p className="muted small">Each bathroom adds a toilet, sink and shower to the estimate.</p>}
      </>
    );
  } else if (selection.kind === 'porch') {
    const p = story.porches?.find((x) => x.id === selection.id);
    if (!p) return null;
    const upd = (fn: (t: Porch) => void) => edit((s) => fn(s.porches!.find((x) => x.id === p.id)!));
    const name = storyIndex === 0 ? (state.design.foundation === 'raised' ? 'Gallery' : 'Porch') : 'Balcony';
    body = (
      <>
        <h3>{name} · {Math.round(p.w * p.h)} sq ft</h3>
        <div className="fields">
          <Num label="Width ft" value={p.w} step={0.5} onChange={(v) => upd((t) => { t.w = Math.max(3, v); })} />
          <Num label="Depth ft" value={p.h} step={0.5} onChange={(v) => upd((t) => { t.h = Math.max(3, v); })} />
          <label className="field">
            <span>Roof</span>
            <select value={p.roof} onChange={(e) => upd((t) => { t.roof = e.target.value as Porch['roof']; })}>
              <option value="gable">Small gable</option>
              <option value="main">Under the main roof</option>
              <option value="lean-to">Lean-to</option>
              <option value="flat">Flat</option>
              <option value="none">Open (no roof)</option>
            </select>
          </label>
          {p.roof === 'lean-to' && <Num label="Pitch /12" value={p.pitch} step={0.5} min={0.5} onChange={(v) => upd((t) => { t.pitch = v; })} />}
        </div>
        <label className="field check">
          <input type="checkbox" checked={p.railing} onChange={(e) => upd((t) => { t.railing = e.target.checked; })} />
          <span>Railing on the open sides</span>
        </label>
        <p className="muted small">Galleries are not counted as floor area. Draw them against a wall: the roof slopes away from the house.</p>
      </>
    );
  } else if (selection.kind === 'stair') {
    const st = state.design.stairs?.find((x) => x.id === selection.id);
    if (!st) return null;
    const upd = (fn: (t: Stair) => void) => change((d) => fn(d.stairs!.find((x) => x.id === st.id)!));
    const n = state.design.stories.length;
    const geo = stairGeometry(state.design, st);
    const treadIn = Math.round(treadOf(st) * 12 * 10) / 10;
    body = (
      <>
        <h3>Stair · {geo.risers} steps</h3>
        <div className="fields">
          <Num label="Width ft" value={st.widthFt} step={0.25} min={2.5} onChange={(v) => upd((t) => { t.widthFt = Math.min(12, Math.max(2.5, v)); })} />
          <Num label="Length ft" value={+geo.run.toFixed(2)} step={0.5} min={1} onChange={(v) => upd((t) => {
            // Length comes from the tread depth: the number of steps is set by the height.
            const steps = geo.flights[0]!.risers;
            t.treadFt = Math.min(TREAD_MAX_FT, Math.max(TREAD_MIN_FT, v / steps));
          })} />
          <label className="field">
            <span>Goes from</span>
            <select
              value={st.from < 0 ? 'g-1' : st.fromGround ? `g${st.from}` : `f${st.from}`}
              onChange={(e) => upd((t) => {
                const v = e.target.value;
                t.from = Number(v.slice(1));
                t.fromGround = v.startsWith('g') && t.from >= 0;
              })}
            >
              <option value="g-1">Ground up to floor 1</option>
              {Array.from({ length: Math.max(0, n - 1) }, (_, i) => <option key={`f${i}`} value={`f${i}`}>Floor {i + 1} up to floor {i + 2}</option>)}
              {Array.from({ length: Math.max(0, n - 1) }, (_, i) => <option key={`g${i}`} value={`g${i}`}>Ground up to floor {i + 2} (outside)</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">Each step: {treadIn}" deep, {Math.round(geo.rise * 12 * 10) / 10}" high. Steps of 10–11" are comfortable; the number of steps follows the floor height.</p>
        <div className="seg small">
          {([['n', 'Down ↑'], ['e', 'Down →'], ['s', 'Down ↓'], ['w', 'Down ←']] as [Dir, string][]).map(([d, l]) => (
            <button key={d} className={st.dir === d ? 'on' : ''} onClick={() => upd((t) => { t.dir = d; })}>{l}</button>
          ))}
        </div>
        <div className="seg small" style={{ marginTop: 8 }}>
          <button className={(st.shape ?? 'straight') === 'straight' ? 'on' : ''} onClick={() => upd((t) => { t.shape = 'straight'; })}>Straight</button>
          <button className={st.shape === 'u' && st.turn !== 'left' ? 'on' : ''} onClick={() => upd((t) => { t.shape = 'u'; t.turn = 'right'; })}>U-turn right</button>
          <button className={st.shape === 'u' && st.turn === 'left' ? 'on' : ''} onClick={() => upd((t) => { t.shape = 'u'; t.turn = 'left'; })}>U-turn left</button>
        </div>
        <p className="muted small">The dot marks the top step. A U-shaped stair with a landing takes about half the length: put it against a wall, not across a hallway.</p>
      </>
    );
  } else if (selection.kind === 'carport') {
    const c = state.design.carports?.find((x) => x.id === selection.id);
    if (!c) return null;
    const upd = (fn: (t: NonNullable<typeof c>) => void) => change((d) => fn(d.carports!.find((x) => x.id === c.id)!));
    body = (
      <>
        <h3>Carport · {Math.round(c.w * c.h)} sq ft</h3>
        <div className="fields">
          <Num label="Width ft" value={c.w} step={0.5} onChange={(v) => upd((t) => { t.w = Math.max(8, v); })} />
          <Num label="Depth ft" value={c.h} step={0.5} onChange={(v) => upd((t) => { t.h = Math.max(8, v); })} />
        </div>
        <p className="muted small">A roof on steel posts with a concrete parking slab. 12 × 20 ft fits one car; 20 × 20 ft fits two.</p>
      </>
    );
  } else if (selection.kind === 'concrete') {
    const cc = state.design.concrete;
    const vol = (ft3: number) => <p className="muted small">{(ft3 / 27).toFixed(2)} yd³ ({(ft3 * 0.0283168).toFixed(2)} m³) of concrete. It is priced with its rebar in the estimate.</p>;
    const tops = state.design.stories.map((_, i) => wallTop(state.design, i));
    const updC = (fn: (c: NonNullable<typeof cc>) => void) => change((d) => fn(concreteOf(d)));
    if (selection.item === 'column') {
      const c = cc?.columns.find((x) => x.id === selection.id);
      if (!c) return null;
      const u = (fn: (t: NonNullable<typeof c>) => void) => updC((k) => fn(k.columns.find((x) => x.id === c.id)!));
      body = (
        <>
          <h3>Concrete column</h3>
          <div className="fields">
            <Num label="Size in" value={c.sizeIn} step={1} min={6} onChange={(v) => u((t) => { t.sizeIn = Math.min(36, Math.max(6, v)); })} />
            <Num label="Height ft" value={c.heightFt} step={0.5} min={1} onChange={(v) => u((t) => { t.heightFt = Math.max(1, v); })} />
          </div>
          <div className="row-btns">
            {tops.map((h, i) => <button key={i} className={`btn ${Math.abs(c.heightFt - h) < 0.01 ? 'on' : ''}`} onClick={() => u((t) => { t.heightFt = h; })}>To top of floor {i + 1}</button>)}
          </div>
          <button className="btn" onClick={() => change((d) => { footingsUnderColumns(d); })}>Add a footing under it</button>
          {vol((c.sizeIn / 12) ** 2 * c.heightFt)}
        </>
      );
    } else if (selection.item === 'beam') {
      const b = cc?.beams.find((x) => x.id === selection.id);
      if (!b) return null;
      const L = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y);
      const u = (fn: (t: NonNullable<typeof b>) => void) => updC((k) => fn(k.beams.find((x) => x.id === b.id)!));
      body = (
        <>
          <h3>Concrete beam · {ftIn(L)}</h3>
          <div className="fields">
            <Num label="Width in" value={b.widthIn} step={1} min={4} onChange={(v) => u((t) => { t.widthIn = Math.min(24, Math.max(4, v)); })} />
            <Num label="Depth in" value={b.depthIn} step={1} min={4} onChange={(v) => u((t) => { t.depthIn = Math.min(36, Math.max(4, v)); })} />
            <Num label="Top at ft" value={b.topFt} step={0.5} min={0} onChange={(v) => u((t) => { t.topFt = Math.max(0, v); })} />
          </div>
          <div className="row-btns">
            {tops.map((h, i) => <button key={i} className={`btn ${Math.abs(b.topFt - h) < 0.01 ? 'on' : ''}`} onClick={() => u((t) => { t.topFt = h; })}>Top of floor {i + 1}</button>)}
          </div>
          {vol(L * (b.widthIn / 12) * (b.depthIn / 12))}
        </>
      );
    } else if (selection.item === 'slab') {
      const sl = cc?.slabs.find((x) => x.id === selection.id);
      if (!sl) return null;
      const area = polygonArea(sl.pts);
      body = (
        <>
          <h3>Concrete slab · {Math.round(area)} sq ft</h3>
          <div className="fields">
            <Num label="Thickness in" value={sl.thicknessIn} step={0.5} min={3} onChange={(v) => updC((k) => { k.slabs.find((x) => x.id === sl.id)!.thicknessIn = Math.min(12, Math.max(3, v)); })} />
          </div>
          <button className="btn" onClick={() => change((d) => { turndownsAlongEdges(d, sl.id); })}>Turndowns along its edges</button>
          <p className="muted small">4 in for paths and patios, 5–6 in where cars park. Drag to move it.</p>
          {vol(area * (sl.thicknessIn / 12))}
        </>
      );
    } else if (selection.item === 'footing') {
      const f = cc?.footings.find((x) => x.id === selection.id);
      if (!f) return null;
      const u = (fn: (t: NonNullable<typeof f>) => void) => updC((k) => fn(k.footings.find((x) => x.id === f.id)!));
      body = (
        <>
          <h3>Square footing</h3>
          <div className="fields">
            <Num label="Size ft" value={f.sizeFt} step={0.5} min={1} onChange={(v) => u((t) => { t.sizeFt = Math.min(10, Math.max(1, v)); })} />
            <Num label="Depth in" value={f.depthIn} step={1} min={6} onChange={(v) => u((t) => { t.depthIn = Math.min(48, Math.max(6, v)); })} />
          </div>
          {vol(f.sizeFt * f.sizeFt * (f.depthIn / 12))}
        </>
      );
    } else {
      const t0 = cc?.turndowns.find((x) => x.id === selection.id);
      if (!t0) return null;
      const L = Math.hypot(t0.b.x - t0.a.x, t0.b.y - t0.a.y);
      const u = (fn: (t: NonNullable<typeof t0>) => void) => updC((k) => fn(k.turndowns.find((x) => x.id === t0.id)!));
      body = (
        <>
          <h3>Turndown · {ftIn(L)}</h3>
          <div className="fields">
            <Num label="Width in" value={t0.widthIn} step={1} min={6} onChange={(v) => u((t) => { t.widthIn = Math.min(36, Math.max(6, v)); })} />
            <Num label="Depth in" value={t0.depthIn} step={1} min={8} onChange={(v) => u((t) => { t.depthIn = Math.min(48, Math.max(8, v)); })} />
          </div>
          <p className="muted small">The thickened edge of the slab. Turndowns you draw replace the standard perimeter footing in the price.</p>
          {vol(L * (t0.widthIn / 12) * (t0.depthIn / 12))}
        </>
      );
    }
  } else {
    const f = story.furniture.find((x) => x.id === selection.id);
    if (!f) return null;
    const updF = (fn: (t: NonNullable<typeof f>) => void) => edit((s) => fn(s.furniture.find((x) => x.id === f.id)!));
    body = (
      <>
        <h3>{FURNITURE[f.kind].label}</h3>
        <div className="row-btns">
          <button className="btn" onClick={() => updF((t) => { t.rotation = (t.rotation + 90) % 360; })}>Rotate 90°</button>
          <button className="btn" onClick={() => {
            const id = uid('f');
            const sz = furnitureSize(f);
            edit((s) => { s.furniture.push({ ...f, id, x: f.x + Math.min(sz.w, sz.d) / 2 + 1, y: f.y + Math.min(sz.w, sz.d) / 2 + 1 }); });
            select({ kind: 'furniture', id });
          }}>Duplicate</button>
        </div>
        <div className="fields">
          <Num label="Width ft" value={furnitureSize(f).w} step={0.25} min={0.5} onChange={(v) => updF((t) => { t.w = Math.max(0.5, v); })} />
          <Num label="Depth ft" value={furnitureSize(f).d} step={0.25} min={0.5} onChange={(v) => updF((t) => { t.d = Math.max(0.5, v); })} />
        </div>
        {(f.w != null || f.d != null) && <button className="btn" onClick={() => updF((t) => { delete t.w; delete t.d; })}>Standard size</button>}
        <p className="muted small">Drag it near a wall and it turns to back onto the wall. Furniture is for planning the space; it is not in the price.</p>
      </>
    );
  }

  return (
    <div
      className={`inspector card ${drag.dragging ? 'dragging' : ''} ${phone && drag.collapsed ? 'collapsed' : ''}`}
      style={phone ? { maxHeight: `min(${Math.round(drag.height)}px, calc(100% - 20px))` } : undefined}
    >
      <div className="drag-handle" {...drag.handleProps} aria-label="Drag to resize" role="separator"><span /></div>
      <button className="close" onClick={() => select(null)} aria-label="Close">×</button>
      <div className="inspector-body">
        {body}
      </div>
      <div className="inspector-foot">
        {canNudge(selection) && <Nudge along={selection.kind === 'opening'} onMove={(dx, dy) => change((d) => nudgeSelection(d, storyIndex, selection, dx, dy))} />}
        <button className="btn danger" onClick={del}>Delete</button>
      </div>
    </div>
  );
}

/** Arrow buttons that move the selection a small step: exact placement
 *  without dragging. Doors and windows slide along their wall. */
function Nudge({ along, onMove }: { along: boolean; onMove: (dx: number, dy: number) => void }) {
  const [step, setStep] = useState(0.25);
  return (
    <div className="nudge">
      <span className="nudge-label">{along ? 'Slide along the wall' : 'Move'}</span>
      <div className={`nudge-pad ${along ? "along" : ""}`}>
        {!along && <button className="nudge-up" onClick={() => onMove(0, -step)} aria-label="Move up">▲</button>}
        <button className="nudge-left" onClick={() => onMove(-step, 0)} aria-label={along ? 'Slide one way' : 'Move left'}>◀</button>
        <button className="nudge-right" onClick={() => onMove(step, 0)} aria-label={along ? 'Slide the other way' : 'Move right'}>▶</button>
        {!along && <button className="nudge-down" onClick={() => onMove(0, step)} aria-label="Move down">▼</button>}
      </div>
      <div className="seg nudge-step" role="group" aria-label="Step">
        <button className={step === 0.25 ? 'on' : ''} onClick={() => setStep(0.25)}>3 in</button>
        <button className={step === 1 ? 'on' : ''} onClick={() => setStep(1)}>1 ft</button>
      </div>
    </div>
  );
}

/** Door styles as small plan symbols to tap. */
function DoorStylePicker({ value, onPick }: { value: DoorStyle; onPick: (id: DoorStyle) => void }) {
  return (
    <div className="door-styles" role="radiogroup" aria-label="Door style">
      {DOOR_STYLES.map((d) => (
        <button key={d.id} role="radio" aria-checked={value === d.id} className={`door-style ${value === d.id ? 'on' : ''}`} onClick={() => onPick(d.id)} title={d.note}>
          <DoorStyleIcon style={d.id} />
          <span>{d.label}</span>
        </button>
      ))}
    </div>
  );
}

function DoorStyleIcon({ style }: { style: DoorStyle }) {
  const W = doorStyle(style).widthFt;
  const wall: Wall = { id: 'w', a: { x: -4, y: 0 }, b: { x: 4, y: 0 }, exterior: false };
  const o: Opening = { id: 'o', wallId: 'w', kind: 'door', offsetFt: 4, widthFt: Math.min(W, 4.4), heightFt: 7, sillFt: 0, style };
  const sym = doorSymbol(wall, o, 0.45);
  const s0 = 4 - o.widthFt / 2 - 4, s1 = 4 + o.widthFt / 2 - 4;
  return (
    <svg viewBox="-4.2 -3.2 8.4 4.6" className="door-style-ico" aria-hidden>
      <line x1={-4} y1={0} x2={s0} y2={0} stroke="#1d2733" strokeWidth={0.45} />
      <line x1={s1} y1={0} x2={4} y2={0} stroke="#1d2733" strokeWidth={0.45} />
      {sym.leaves.map((l, i) => (
        <g key={i}>
          <path d={swingArcPath(l)} fill="none" stroke="#1d2733" strokeWidth={0.08} />
          <polygon points={l.leaf.map((q) => `${q.x},${q.y}`).join(' ')} fill="#1d2733" />
        </g>
      ))}
      {sym.panels.map((pts, i) => <polygon key={i} points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="#1d2733" />)}
      {sym.strokes.map((st, i) => (
        <polyline key={i} points={st.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#1d2733" strokeWidth={st.heavy ? 0.2 : 0.08} strokeDasharray={st.dashed ? '0.3 0.2' : undefined} />
      ))}
    </svg>
  );
}
