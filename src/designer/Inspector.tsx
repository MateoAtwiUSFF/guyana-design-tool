// Edit the selected wall, opening, room or furniture.
import { FURNITURE, ROOM_TYPES, furnitureSize } from '../model/catalog';
import { uid } from '../model/factory';
import { TREAD_MAX_FT, TREAD_MIN_FT, stairGeometry, treadOf } from '../model/levels';
import { wallLength } from '../model/geometry';
import type { Dir, DoorStyle, Porch, Room, RoomType, Stair, WindowStyle } from '../model/types';
import { CATEGORY_LABELS, type CatalogCategory } from '../estimator/catalog';
import { itemsOf } from '../estimator/specs';
import { roomArea } from '../model/geometry';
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
    body = (
      <>
        <h3>{w.exterior ? 'Outside wall' : 'Inside wall'} · {ftIn(wallLength(w))}</h3>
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
        <p className="muted small">Drag the round handles to move the wall ends.</p>
      </>
    );
  } else if (selection.kind === 'opening') {
    const o = story.openings.find((x) => x.id === selection.id);
    if (!o) return null;
    const set = (k: 'widthFt' | 'heightFt' | 'sillFt', v: number) => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t[k] = v; });
    body = (
      <>
        <h3>{o.kind === 'window' ? 'Window' : 'Door'}</h3>
        <div className="fields">
          <Num label="Width ft" value={o.widthFt} onChange={(v) => set('widthFt', Math.max(1, v))} />
          <Num label="Height ft" value={o.heightFt} onChange={(v) => set('heightFt', Math.max(1, v))} />
          {o.kind === 'window' && <Num label="Sill ft" value={o.sillFt} onChange={(v) => set('sillFt', v)} />}
          <label className="field">
            <span>Style</span>
            <select
              value={o.style ?? (o.kind === 'window' ? 'sliding' : 'single')}
              onChange={(e) => edit((s) => { s.openings.find((x) => x.id === o.id)!.style = e.target.value as WindowStyle | DoorStyle; })}
            >
              {(o.kind === 'window'
                ? [['sliding', 'Sliding'], ['casement', 'Casement'], ['jalousie', 'Jalousie (louvres)'], ['demerara', 'Demerara window'], ['fixed', 'Fixed']]
                : [['single', 'Single door'], ['double', 'Double doors'], ['sliding', 'Glass sliding door']]
              ).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        {o.kind === 'door' && o.style !== 'sliding' && (
          <div className="row-btns">
            <button className="btn small" onClick={() => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t.swingFlip = !t.swingFlip; })}>⇅ Swing to other side</button>
            {(o.style ?? 'single') === 'single' && (
              <button className="btn small" onClick={() => edit((s) => { const t = s.openings.find((x) => x.id === o.id)!; t.hingeFlip = !t.hingeFlip; })}>⇄ Hinge other end</button>
            )}
          </div>
        )}
        {o.kind === 'door' && o.style !== 'sliding' && <p className="muted small">Shortcut: F flips the swing{(o.style ?? 'single') === 'single' ? ', Shift+F the hinge' : ''}.</p>}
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
    <div className="inspector card">
      <button className="close" onClick={() => select(null)} aria-label="Close">×</button>
      {body}
      <button className="btn danger" onClick={del}>Delete</button>
    </div>
  );
}
