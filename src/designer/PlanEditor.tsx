// 2D plan editor: draw walls, rooms, doors, windows and furniture with a
// finger or mouse. One finger draws or moves; two fingers pan and zoom.
import { doorSymbol, swingArcPath } from '../model/door-symbol';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FURNITURE, OPENING_DEFAULTS, ROOM_TYPES, furnitureSize, planToFurniture } from '../model/catalog';
import { furnitureSymbol, tintOf, type Part } from '../model/furniture-symbol';
import { uid } from '../model/factory';
import { dist, pointAlong, pointInPolygon, roomArea, roomCenter, roomPolygon, samePt, storyBounds, wallLength, isKneeWall, wallHeightOf, KNEE_DEFAULT_FT } from '../model/geometry';
import { stairGeometry } from '../model/levels';
import { snapPoint } from './snapping';
import { boundaryEdges, isAutoSite, siteBoundary } from '../model/site';
import { CONCRETE_DEFAULTS, CONCRETE_LABELS, beamStory, columnOnStory, concreteOf, removeConcrete, turndownsAlongEdges, footingsUnderColumns, wallTop, type ConcreteKind } from '../model/concrete-edit';
import type { Design, Furniture, Pt, Stair, Story, Wall } from '../model/types';
import { currentStory, useDesign, useEditMode, type Selection } from '../state/design-store';

const fmtLen = (ft: number) => {
  const inches = Math.round(ft * 12);
  const f = Math.floor(inches / 12);
  const i = inches % 12;
  return i ? `${f}' ${i}"` : `${f}'`;
};

interface ViewBox {
  cx: number;
  cy: number;
  scale: number; // px per foot
}

type Drag =
  | { kind: 'pan'; start: Pt; vb: ViewBox }
  | { kind: 'rect'; a: Pt; b: Pt }
  | { kind: 'room'; a: Pt; b: Pt }
  | { kind: 'wallPoint'; p: Pt }
  | { kind: 'endpoint'; from: Pt; anchor: Pt | null }
  | { kind: 'furniture'; id: string; offset: Pt }
  | { kind: 'roomMove'; id: string; offset: Pt }
  | { kind: 'area'; target: 'porch' | 'carport'; a: Pt; b: Pt }
  | { kind: 'move'; target: 'porch' | 'carport' | 'stair'; id: string; offset: Pt }
  | { kind: 'opening'; id: string; delta: number }
  | { kind: 'sitePoint'; index: number }
  | { kind: 'concreteMove'; item: ConcreteKind; id: string; last: Pt; offset: Pt }
  | null;

/** Things a finger can drag to move. */
const MOVABLE = new Set<string>(['furniture', 'concrete', 'porch', 'carport', 'stair', 'opening']);

/** Drags that move something already placed (they wait for a real drag on touch). */
const MOVES = new Set<string>(['endpoint', 'furniture', 'roomMove', 'move', 'opening', 'sitePoint', 'concreteMove']);

const projectOnWall = (p: Pt, w: Wall) => {
  const L = wallLength(w) || 1;
  const t = ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (L * L);
  const tc = Math.max(0, Math.min(1, t));
  const q = { x: w.a.x + tc * (w.b.x - w.a.x), y: w.a.y + tc * (w.b.y - w.a.y) };
  return { offset: tc * L, d: dist(p, q) };
};

const nearestWall = (story: Story, p: Pt, maxFt: number) => {
  let best: { wall: Wall; offset: number; d: number } | null = null;
  for (const w of story.walls) {
    const r = projectOnWall(p, w);
    if (r.d <= maxFt && (!best || r.d < best.d)) best = { wall: w, ...r };
  }
  return best;
};

export function PlanEditor() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const design = useDesign((s) => s.design);
  const storyIndex = useDesign((s) => s.storyIndex);
  const story = currentStory({ design, storyIndex });
  const below = storyIndex > 0 ? design.stories[storyIndex - 1] : undefined;
  const tool = useDesign((s) => s.tool);
  const selection = useDesign((s) => s.selection);
  const { change, replace, checkpoint, select } = useDesign.getState();

  const [vb, setVb] = useState<ViewBox>(() => fitView(design.stories[0]!, 800, 600));
  const [drag, setDrag] = useState<Drag>(null);
  const [chain, setChain] = useState<Pt[]>([]);
  const [cursor, setCursor] = useState<Pt | null>(null);
  /** Phones: where the finger is (screen px in the plan) while dragging, for the magnifier. */
  const [loupe, setLoupe] = useState<{ finger: Pt; target: Pt } | null>(null);
  const pointers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ d: number; mid: Pt; vb: ViewBox } | null>(null);
  const downAt = useRef<{ x: number; y: number; live: boolean } | null>(null);
  /** A press that may turn out to be a tap: on release without moving, select this. */
  const tapSelect = useRef<{ hit: Selection } | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (!e) return;
      setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Refit on rotation, preserving pan and zoom on height-only changes
  // such as the keyboard or browser controls opening.
  // A different design (picked from the start screen, opened from a link) is fitted too.
  const previousSize = useRef(size);
  const fittedDesign = useRef<string | null>(null);
  useEffect(() => {
    if (!size.w || !size.h) return;
    const prev = previousSize.current;
    previousSize.current = size;
    const otherDesign = fittedDesign.current !== design.id;
    fittedDesign.current = design.id;
    const rotated = prev.w !== size.w && (prev.w > prev.h) !== (size.w > size.h);
    if ((!prev.w || rotated || otherDesign) && tool.kind !== 'site') {
      setVb(fitView(story.walls.length ? story : design.stories[0]!, size.w, size.h));
    }
  }, [size, story, design.id, design.stories, tool.kind]);

  // Changing tools ends any line being drawn.
  useEffect(() => {
    setChain([]);
  }, [tool]);
  const drawsChain = tool.kind === 'wall' || tool.kind === 'site' || (tool.kind === 'concrete' && (tool.item === 'beam' || tool.item === 'turndown' || tool.item === 'slab'));
  // Footings, turndowns and outside slabs are on the ground.
  const groundOnly = tool.kind === 'concrete' && (tool.item === 'footing' || tool.item === 'turndown' || tool.item === 'slab');
  useEffect(() => {
    if (groundOnly && storyIndex !== 0) useDesign.getState().setStory(0);
  }, [groundOnly, storyIndex]);

  // The land boundary: shown on the ground floor in advanced mode.
  const lot = useMemo(() => siteBoundary(design), [design]);
  const lotAuto = isAutoSite(design);
  // The Land tool works on the ground floor, zoomed out to the whole lot.
  useEffect(() => {
    if (tool.kind !== 'site' || !size.w || !size.h) return;
    if (storyIndex !== 0) useDesign.getState().setStory(0);
    const xs = lot.map((p) => p.x), ys = lot.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    // Keep the top clear for the hint.
    const top = Math.min(140, size.h * 0.25);
    const scale = clampScale(Math.min(size.w / (w + 12), (size.h - top) / (h + 12)));
    setVb({ cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 - top / 2 / scale, scale });
    // Refit on tool selection or width changes, preserving zoom during edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, size.w]);

  const toPlan = (clientX: number, clientY: number): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: vb.cx + (clientX - r.left - size.w / 2) / vb.scale,
      y: vb.cy + (clientY - r.top - size.h / 2) / vb.scale,
    };
  };

  // Fingers get wider snapping than a mouse; zooming out widens it further.
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []);
  const [guide, setGuide] = useState<{ a: Pt; b: Pt } | null>(null);
  const editMode = useEditMode();
  const allEndpoints = useMemo(() => story.walls.flatMap((w) => [w.a, w.b]), [story]);
  /**
   * Snap a point. `anchor` is the fixed end of the line being drawn (locks
   * it to horizontal / vertical); `extra` adds corners to snap to; `skip`
   * leaves out the corner being dragged.
   */
  const snap = (p: Pt, anchor: Pt | null = null, extra: Pt[] = [], skip: Pt | null = null): Pt => {
    const corners = [...allEndpoints, ...extra].filter((q) => !skip || !samePt(q, skip));
    const r = snapPoint(p, { scale: vb.scale, coarse, corners, anchor, angleStepDeg: editMode === 'simple' ? 15 : undefined });
    setGuide(r.guide);
    return r.p;
  };
  const chainSnap = (p: Pt) => {
    // Tapping near the first point always closes the shape, even off the 15° steps.
    const first = chain[0];
    if (first && chain.length >= 3 && dist(p, first) < (coarse ? 22 : 14) / vb.scale) {
      setGuide(null);
      return { ...first };
    }
    return snap(p, chain[chain.length - 1] ?? null, chain);
  };


  const finishChain = (close: boolean) => {
    if (tool.kind === 'concrete') {
      const pts = chain.map((p) => ({ ...p }));
      if (tool.item === 'slab' && pts.length >= 3) {
        const id = uid('slab');
        change((d) => { concreteOf(d).slabs.push({ id, pts, thicknessIn: CONCRETE_DEFAULTS.slabIn }); });
        select({ kind: 'concrete', item: 'slab', id });
      } else if (pts.length >= 2) {
        const segs: [Pt, Pt][] = pts.slice(1).map((b, i) => [pts[i]!, b]);
        if (close && pts.length >= 3) segs.push([pts[pts.length - 1]!, pts[0]!]);
        change((d) => {
          const c = concreteOf(d);
          for (const [a, b] of segs) {
            if (tool.item === 'beam') c.beams.push({ id: uid('beam'), a, b, widthIn: CONCRETE_DEFAULTS.beamWidthIn, depthIn: CONCRETE_DEFAULTS.beamDepthIn, topFt: wallTop(d, storyIndex) });
            else c.turndowns.push({ id: uid('td'), a, b, widthIn: CONCRETE_DEFAULTS.turndownWidthIn, depthIn: CONCRETE_DEFAULTS.turndownDepthIn });
          }
        });
      }
      setChain([]);
      setGuide(null);
      return;
    }
    if (tool.kind === 'site') {
      if (chain.length >= 3) change((d) => { d.site = { boundary: chain.map((p) => ({ ...p })) }; });
      setChain([]);
      setGuide(null);
      return;
    }
    if (tool.kind !== 'wall') return;
    const pts = chain;
    const kind = tool.knee ? { exterior: false, heightFt: KNEE_DEFAULT_FT } : { exterior: tool.exterior };
    if (pts.length >= 2) {
      change((d) => {
        const st = d.stories[storyIndex]!;
        for (let i = 0; i < pts.length - 1; i++) {
          st.walls.push({ id: uid('wall'), a: pts[i]!, b: pts[i + 1]!, ...kind });
        }
        if (close && pts.length >= 3) {
          st.walls.push({ id: uid('wall'), a: pts[pts.length - 1]!, b: pts[0]!, ...kind });
        }
      });
    }
    setChain([]);
    setGuide(null);
  };

  const visibleStairs = (design.stairs ?? []).filter((s) => (s.from < 0 ? storyIndex === 0 : s.from === storyIndex || s.from + 1 === storyIndex));
  const visibleCarports = storyIndex === 0 ? design.carports ?? [] : [];

  const hitTest = (p: Pt) => {
    const tol = (coarse ? 22 : 12) / vb.scale;
    // Doors and windows: a band along the wall over the opening. A tight band
    // first, so a sofa against the wall is not lost to the window behind it,
    // then the full finger-sized band once furniture has had its turn.
    const opening = (band: number) => {
      for (const o of story.openings) {
        const w = story.walls.find((x) => x.id === o.wallId);
        if (!w) continue;
        const pr = projectOnWall(p, w);
        if (pr.d < band && Math.abs(pr.offset - o.offsetFt) < o.widthFt / 2 + tol * 0.25) return { kind: 'opening' as const, id: o.id };
      }
      return null;
    };
    const tight = opening(Math.max(0.4, tol * 0.35));
    if (tight) return tight;
    // Rugs last, so the piece standing on a rug is picked first.
    for (const f of [...story.furniture].reverse().sort((a, b) => Number(a.kind === 'rug') - Number(b.kind === 'rug'))) {
      const sz = furnitureSize(f);
      const { u, v } = planToFurniture(f, p);
      if (Math.abs(u) < sz.w / 2 && Math.abs(v) < sz.d / 2) return { kind: 'furniture' as const, id: f.id };
    }
    const loose = opening(tol);
    if (loose) return loose;
    const cc = design.concrete;
    for (const c of cc?.columns ?? []) {
      const h = Math.max(c.sizeIn / 24, tol);
      if (columnOnStory(design, c.heightFt, storyIndex) && Math.abs(p.x - c.x) < h && Math.abs(p.y - c.y) < h) return { kind: 'concrete' as const, item: 'column' as const, id: c.id };
    }
    if (storyIndex === 0) for (const f of cc?.footings ?? []) {
      if (Math.abs(p.x - f.x) < f.sizeFt / 2 && Math.abs(p.y - f.y) < f.sizeFt / 2) return { kind: 'concrete' as const, item: 'footing' as const, id: f.id };
    }
    for (const b of cc?.beams ?? []) {
      if (beamStory(design, b.topFt) === storyIndex && projectOnWall(p, { id: '', a: b.a, b: b.b, exterior: false }).d < Math.max(tol, b.widthIn / 24)) return { kind: 'concrete' as const, item: 'beam' as const, id: b.id };
    }
    if (storyIndex === 0) for (const t of cc?.turndowns ?? []) {
      if (projectOnWall(p, { id: '', a: t.a, b: t.b, exterior: false }).d < Math.max(tol * 0.6, t.widthIn / 24) && !nearestWall(story, p, tol * 0.5)) return { kind: 'concrete' as const, item: 'turndown' as const, id: t.id };
    }
    for (const s of visibleStairs) {
      const r = stairGeometry(design, s).rect;
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return { kind: 'stair' as const, id: s.id };
    }
    const nw = nearestWall(story, p, tol);
    if (nw) return { kind: 'wall' as const, id: nw.wall.id };
    for (const r of story.porches ?? []) {
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return { kind: 'porch' as const, id: r.id };
    }
    for (const r of visibleCarports) {
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return { kind: 'carport' as const, id: r.id };
    }
    for (const r of [...story.rooms].reverse()) {
      if (pointInPolygon(p, roomPolygon(r))) return { kind: 'room' as const, id: r.id };
    }
    if (storyIndex === 0) for (const sl of [...(cc?.slabs ?? [])].reverse()) {
      if (pointInPolygon(p, sl.pts)) return { kind: 'concrete' as const, item: 'slab' as const, id: sl.id };
    }
    return null;
  };

  /** Start moving a placed thing; the offset keeps it where it is relative to the finger. */
  const beginMove = (hit: NonNullable<Selection>, raw: Pt): boolean => {
    if (hit.kind === 'furniture') {
      const f = story.furniture.find((x) => x.id === hit.id);
      if (!f) return false;
      checkpoint();
      setDrag({ kind: 'furniture', id: hit.id, offset: { x: raw.x - f.x, y: raw.y - f.y } });
      return true;
    }
    if (hit.kind === 'concrete') {
      if (hit.item === 'beam' || hit.item === 'turndown') return false;
      const c = concreteOf(design);
      const o = hit.item === 'column' ? c.columns.find((x) => x.id === hit.id) : hit.item === 'footing' ? c.footings.find((x) => x.id === hit.id) : null;
      checkpoint();
      setDrag({ kind: 'concreteMove', item: hit.item, id: hit.id, last: raw, offset: o ? { x: raw.x - o.x, y: raw.y - o.y } : { x: 0, y: 0 } });
      return true;
    }
    if (hit.kind === 'porch' || hit.kind === 'carport' || hit.kind === 'stair') {
      const obj =
        hit.kind === 'porch' ? story.porches?.find((x) => x.id === hit.id)
          : hit.kind === 'carport' ? design.carports?.find((x) => x.id === hit.id)
            : design.stairs?.find((x) => x.id === hit.id);
      if (!obj) return false;
      checkpoint();
      setDrag({ kind: 'move', target: hit.kind, id: hit.id, offset: { x: raw.x - obj.x, y: raw.y - obj.y } });
      return true;
    }
    if (hit.kind === 'opening') {
      const o = story.openings.find((x) => x.id === hit.id);
      const w = o && story.walls.find((x) => x.id === o.wallId);
      if (!o || !w) return false;
      checkpoint();
      setDrag({ kind: 'opening', id: hit.id, delta: projectOnWall(raw, w).offset - o.offsetFt });
      return true;
    }
    return false;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    tapSelect.current = null;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    svgRef.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [Pt, Pt];
      pinch.current = { d: dist(a, b), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, vb };
      setDrag(null);
      return;
    }
    if (pointers.current.size > 2) return;
    downAt.current = { x: e.clientX, y: e.clientY, live: false };
    const raw = toPlan(e.clientX, e.clientY);

    switch (tool.kind) {
      case 'site': {
        // Drag a corner of the boundary, or start drawing a new one.
        if (!chain.length) {
          const i = lot.findIndex((q) => dist(q, raw) < (coarse ? 24 : 16) / vb.scale);
          if (i >= 0) {
            checkpoint();
            setDrag({ kind: 'sitePoint', index: i });
            return;
          }
        }
        const p = chainSnap(raw);
        setDrag({ kind: 'wallPoint', p });
        setCursor(p);
        return;
      }
      case 'wall': {
        const p = chainSnap(raw);
        setDrag({ kind: 'wallPoint', p });
        setCursor(p);
        return;
      }
      case 'concrete': {
        if (drawsChain) {
          const p = chainSnap(raw);
          setDrag({ kind: 'wallPoint', p });
          setCursor(p);
          return;
        }
        const p = snap(raw);
        const id = uid(tool.item);
        change((d) => {
          const c = concreteOf(d);
          if (tool.item === 'column') c.columns.push({ id, x: p.x, y: p.y, sizeIn: CONCRETE_DEFAULTS.columnSizeIn, heightFt: wallTop(d, storyIndex) });
          else c.footings.push({ id, x: p.x, y: p.y, sizeFt: CONCRETE_DEFAULTS.footingFt, depthIn: CONCRETE_DEFAULTS.footingDepthIn });
        });
        select({ kind: 'concrete', item: tool.item, id });
        return;
      }
      case 'rect': {
        const p = snap(raw);
        setDrag({ kind: 'rect', a: p, b: p });
        return;
      }
      case 'room': {
        const p = snap(raw);
        setDrag({ kind: 'room', a: p, b: p });
        return;
      }
      case 'opening': {
        // Knee walls take no doors or windows.
        const nw = nearestWall({ ...story, walls: story.walls.filter((w) => !isKneeWall(w, design.wallHeightFt)) }, raw, (coarse ? 32 : 24) / vb.scale);
        if (!nw) {
          // Missed every wall: let the finger move the plan instead.
          setDrag({ kind: 'pan', start: { x: e.clientX, y: e.clientY }, vb });
          return;
        }
        const def =
          tool.opening === 'window' ? OPENING_DEFAULTS.window : nw.wall.exterior ? OPENING_DEFAULTS.door : OPENING_DEFAULTS.interiorDoor;
        const L = wallLength(nw.wall);
        if (L < def.widthFt + 0.5) return;
        const offset = Math.max(def.widthFt / 2 + 0.25, Math.min(L - def.widthFt / 2 - 0.25, Math.round(nw.offset * 2) / 2));
        const id = uid('op');
        change((d) => {
          d.stories[storyIndex]!.openings.push({ id, wallId: nw.wall.id, kind: tool.opening, offsetFt: offset, ...def });
        });
        select({ kind: 'opening', id });
        return;
      }
      case 'porch':
      case 'carport': {
        const p = snap(raw);
        setDrag({ kind: 'area', target: tool.kind, a: p, b: p });
        return;
      }
      case 'stair': {
        const p = snap(raw);
        const id = uid('stair');
        const above = storyIndex < design.stories.length - 1;
        const from = above ? storyIndex : storyIndex === 0 ? -1 : storyIndex - 1;
        change((d) => {
          d.stairs = [...(d.stairs ?? []), { id, x: p.x, y: p.y, widthFt: from < 0 ? 4 : 3.5, dir: 's', from }];
        });
        select({ kind: 'stair', id });
        return;
      }
      case 'furniture': {
        const id = uid('f');
        const placed = againstWall(story, { kind: tool.furniture, x: raw.x, y: raw.y, rotation: 0 }, null);
        change((d) => {
          d.stories[storyIndex]!.furniture.push({ id, kind: tool.furniture, ...placed });
        });
        select({ kind: 'furniture', id });
        return;
      }
      case 'select': {
        // Wall endpoint handles of the selected wall come first.
        if (selection?.kind === 'wall') {
          const w = story.walls.find((x) => x.id === selection.id);
          const end = w && [w.a, w.b].find((q) => dist(q, raw) < (coarse ? 24 : 16) / vb.scale);
          if (w && end) {
            checkpoint();
            const other = samePt(end, w.a) ? w.b : w.a;
            setDrag({ kind: 'endpoint', from: { ...end }, anchor: { ...other } });
            return;
          }
        }
        const hit = hitTest(raw);
        // Phones: with something movable selected, a drag anywhere that does
        // not land on another movable thing moves the selection, so the finger
        // never has to cover it. A plain tap still selects what is under it.
        const sel = selection;
        if (coarse && sel && MOVABLE.has(sel.kind) && (!hit || !MOVABLE.has(hit.kind) || hit.id === sel.id)) {
          if (beginMove(sel, raw)) {
            tapSelect.current = { hit };
            return;
          }
        }
        select(hit);
        if (hit && MOVABLE.has(hit.kind)) beginMove(hit, raw);
        else if (!hit) setDrag({ kind: 'pan', start: { x: e.clientX, y: e.clientY }, vb });
        return;
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [Pt, Pt];
      const p0 = pinch.current;
      const scale = clampScale(p0.vb.scale * (dist(a, b) / (p0.d || 1)));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      setVb({
        scale,
        cx: p0.vb.cx - (mid.x - p0.mid.x) / scale,
        cy: p0.vb.cy - (mid.y - p0.mid.y) / scale,
      });
      return;
    }
    const raw = toPlan(e.clientX, e.clientY);
    if (drawsChain && !drag) setCursor(chainSnap(raw));
    if (!drag) return;
    // On touch, a tap that wobbles a few pixels must not nudge what it selected.
    if (coarse && downAt.current && !downAt.current.live && MOVES.has(drag.kind)) {
      if (Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y) < 10) return;
      downAt.current.live = true;
    }
    if (coarse && drag.kind !== 'pan') {
      // Magnify what is being moved (it may be away from the finger), shown above the finger.
      const r = svgRef.current!.getBoundingClientRect();
      const t: Pt =
        drag.kind === 'furniture' || drag.kind === 'move' ? { x: raw.x - drag.offset.x, y: raw.y - drag.offset.y }
          : drag.kind === 'concreteMove' && drag.item !== 'slab' ? { x: raw.x - drag.offset.x, y: raw.y - drag.offset.y }
            : drag.kind === 'endpoint' ? drag.from
              : drag.kind === 'opening' ? (() => {
                  const o = story.openings.find((x) => x.id === drag.id);
                  const w = o && story.walls.find((x) => x.id === o.wallId);
                  return o && w ? pointAlong(w, o.offsetFt) : raw;
                })()
                : raw;
      setLoupe({
        finger: { x: e.clientX - r.left, y: e.clientY - r.top },
        target: { x: size.w / 2 + (t.x - vb.cx) * vb.scale, y: size.h / 2 + (t.y - vb.cy) * vb.scale },
      });
    }
    switch (drag.kind) {
      case 'pan':
        setVb({
          ...drag.vb,
          cx: drag.vb.cx - (e.clientX - drag.start.x) / drag.vb.scale,
          cy: drag.vb.cy - (e.clientY - drag.start.y) / drag.vb.scale,
        });
        return;
      case 'rect':
      case 'room':
        setDrag({ ...drag, b: snap(raw) });
        return;
      case 'wallPoint': {
        const p = chainSnap(raw);
        setDrag({ kind: 'wallPoint', p });
        setCursor(p);
        return;
      }
      case 'endpoint': {
        const to = snap(raw, drag.anchor, [], drag.from);
        const from = drag.from;
        if (samePt(to, from)) return;
        replace((d) => {
          const st = d.stories[storyIndex]!;
          for (const w of st.walls) {
            if (samePt(w.a, from)) w.a = { ...to };
            if (samePt(w.b, from)) w.b = { ...to };
          }
        });
        setDrag({ kind: 'endpoint', from: to, anchor: drag.anchor });
        return;
      }
      case 'furniture':
        replace((d) => {
          const f = d.stories[storyIndex]!.furniture.find((x) => x.id === drag.id);
          if (f) Object.assign(f, againstWall(d.stories[storyIndex]!, { ...f, x: raw.x - drag.offset.x, y: raw.y - drag.offset.y }, f.rotation));
        });
        return;
      case 'area':
        setDrag({ ...drag, b: snap(raw) });
        return;
      case 'move': {
        const nx = Math.round((raw.x - drag.offset.x) * 2) / 2;
        const ny = Math.round((raw.y - drag.offset.y) * 2) / 2;
        replace((d) => {
          const obj =
            drag.target === 'porch' ? d.stories[storyIndex]!.porches?.find((x) => x.id === drag.id)
              : drag.target === 'carport' ? d.carports?.find((x) => x.id === drag.id)
                : d.stairs?.find((x) => x.id === drag.id);
          if (obj) { obj.x = nx; obj.y = ny; }
        });
        return;
      }
      case 'concreteMove': {
        // Columns and footings snap to corners and the grid; slabs move by half feet.
        if (drag.item === 'slab') {
          const dx = Math.round((raw.x - drag.last.x) * 2) / 2, dy = Math.round((raw.y - drag.last.y) * 2) / 2;
          if (!dx && !dy) return;
          replace((d) => { const sl = concreteOf(d).slabs.find((x) => x.id === drag.id); if (sl) sl.pts = sl.pts.map((q) => ({ x: q.x + dx, y: q.y + dy })); });
          setDrag({ ...drag, last: { x: drag.last.x + dx, y: drag.last.y + dy } });
          return;
        }
        const q = snap({ x: raw.x - drag.offset.x, y: raw.y - drag.offset.y });
        replace((d) => {
          const c = concreteOf(d);
          const o = drag.item === 'column' ? c.columns.find((x) => x.id === drag.id) : c.footings.find((x) => x.id === drag.id);
          if (o) { o.x = q.x; o.y = q.y; }
        });
        return;
      }
      case 'roomMove':
        replace((d) => {
          const r = d.stories[storyIndex]!.rooms.find((x) => x.id === drag.id);
          if (r) {
            r.x = Math.round((raw.x - drag.offset.x) * 2) / 2;
            r.y = Math.round((raw.y - drag.offset.y) * 2) / 2;
          }
        });
        return;
      case 'sitePoint': {
        const others = lot.filter((_, i) => i !== drag.index);
        const p = snap(raw, null, others);
        replace((d) => {
          const pts = siteBoundary(d).map((q) => ({ ...q }));
          pts[drag.index] = p;
          d.site = { boundary: pts };
        });
        return;
      }
      case 'opening':
        replace((d) => {
          const st = d.stories[storyIndex]!;
          const o = st.openings.find((x) => x.id === drag.id);
          const w = o && st.walls.find((x) => x.id === o.wallId);
          if (!o || !w) return;
          const L = wallLength(w);
          const off = Math.round((projectOnWall(raw, w).offset - drag.delta) * 4) / 4;
          o.offsetFt = Math.max(o.widthFt / 2, Math.min(L - o.widthFt / 2, off));
        });
        return;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (!drawsChain) setGuide(null);
    if (pointers.current.size < 2) pinch.current = null;
    setLoupe(null);
    if (tapSelect.current) {
      const t = tapSelect.current;
      tapSelect.current = null;
      if (!downAt.current?.live) select(t.hit);
    }
    if (!drag) return;
    switch (drag.kind) {
      case 'wallPoint': {
        const p = drag.p;
        const first = chain[0];
        if (first && chain.length >= 3 && samePt(p, first)) {
          finishChain(true);
        } else if (chain.length && samePt(p, chain[chain.length - 1]!)) {
          // Tapping the last point again finishes the chain.
          finishChain(false);
        } else {
          setChain([...chain, p]);
        }
        break;
      }
      case 'rect': {
        const { a, b } = drag;
        const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w >= 4 && h >= 4) {
          const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
          change((d) => {
            const st = d.stories[storyIndex]!;
            const pts = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
            pts.forEach((p, i) => st.walls.push({ id: uid('wall'), a: p, b: pts[(i + 1) % 4]!, exterior: true }));
          });
        }
        break;
      }
      case 'area': {
        const { a, b, target } = drag;
        const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w >= 3 && h >= 3) {
          const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
          const id = uid(target);
          change((d) => {
            if (target === 'porch') {
              const st = d.stories[storyIndex]!;
              st.porches = [...(st.porches ?? []), { id, x, y, w, h, roof: 'lean-to', pitch: 3, railing: d.foundation === 'raised' || storyIndex > 0 }];
            } else {
              d.carports = [...(d.carports ?? []), { id, x, y, w, h }];
            }
          });
          select({ kind: target, id });
        }
        break;
      }
      case 'room': {
        if (tool.kind !== 'room') break;
        const { a, b } = drag;
        const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
        if (w >= 3 && h >= 3) {
          const id = uid('room');
          const type = tool.room;
          change((d) => {
            const st = d.stories[storyIndex]!;
            const n = st.rooms.filter((r) => r.type === type).length + 1;
            st.rooms.push({ id, type, name: `${ROOM_TYPES[type].label}${n > 1 ? ' ' + n : ''}`, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w, h });
          });
          select({ kind: 'room', id });
        }
        break;
      }
    }
    setDrag(null);
  };

  const onWheel = (e: React.WheelEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const before = toPlan(e.clientX, e.clientY);
    const scale = clampScale(vb.scale * Math.exp(-e.deltaY * 0.0015));
    setVb({
      scale,
      cx: before.x - (e.clientX - r.left - size.w / 2) / scale,
      cy: before.y - (e.clientY - r.top - size.h / 2) / scale,
    });
  };

  // Keyboard: Escape ends a chain, Enter finishes it, Delete removes selection, F flips a door.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'Escape') setChain([]);
      if (e.key === 'Enter') finishChain(false);
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) deleteSelection();
      // F flips a selected door's swing to the other side; Shift+F moves its hinge.
      if ((e.key === 'f' || e.key === 'F') && selection?.kind === 'opening' && !e.ctrlKey && !e.metaKey) {
        change((d) => {
          const o = d.stories[storyIndex]!.openings.find((x) => x.id === selection.id);
          if (o?.kind !== 'door') return;
          if (e.shiftKey) o.hingeFlip = !o.hingeFlip;
          else o.swingFlip = !o.swingFlip;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const transform = `translate(${size.w / 2 - vb.cx * vb.scale} ${size.h / 2 - vb.cy * vb.scale}) scale(${vb.scale})`;
  const px = 1 / vb.scale; // one screen pixel in feet

  return (
    <div className="plan-wrap">
      <svg
        ref={svgRef}
        className="plan"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => { setCursor(null); setGuide(null); }}
        onWheel={onWheel}
      >
        <g id="plan-g" transform={transform}>
          <Grid vb={vb} size={size} />
          {editMode === 'advanced' && storyIndex === 0 && <LotLines pts={lot} auto={lotAuto} px={px} editing={tool.kind === 'site'} />}
          {below && <Ghost story={below} px={px} />}
          {visibleCarports.map((c) => (
            <g key={c.id}>
              <rect x={c.x} y={c.y} width={c.w} height={c.h} className="carport" strokeWidth={(selection?.id === c.id ? 3 : 1.5) * px} stroke={selection?.id === c.id ? 'var(--accent)' : '#8a939c'} strokeDasharray={`${8 * px} ${5 * px}`} />
              <text x={c.x + c.w / 2} y={c.y + c.h / 2 + 4 * px} fontSize={12 * px} textAnchor="middle" className="room-sub">Carport</text>
            </g>
          ))}
          {(story.porches ?? []).map((p) => (
            <g key={p.id}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} className="porch" strokeWidth={(selection?.id === p.id ? 3 : 1.5) * px} stroke={selection?.id === p.id ? 'var(--accent)' : '#a08463'} />
              <text x={p.x + p.w / 2} y={p.y + p.h / 2 + 4 * px} fontSize={12 * px} textAnchor="middle" className="room-label">
                {storyIndex === 0 ? (design.foundation === 'raised' ? 'Gallery' : 'Porch') : 'Balcony'}
              </text>
            </g>
          ))}
          {storyIndex === 0 && <ConcreteBelow design={design} px={px} selectedId={selection?.kind === 'concrete' ? selection.id : null} />}
          {story.rooms.map((r) => {
            return (
            <g key={r.id}>
              <polygon points={roomPolygon(r).map((p) => `${p.x},${p.y}`).join(' ')} fill={ROOM_TYPES[r.type].color} opacity={0.85}
                stroke={selection?.id === r.id ? 'var(--accent)' : 'none'} strokeWidth={3 * px} />
            </g>
            );
          })}
          {story.walls.map((w) => (
            <WallShape key={w.id} wall={w} story={story} px={px} selected={selection?.id === w.id} selectedOpening={selection?.kind === 'opening' ? selection.id : null} fullFt={design.wallHeightFt} />
          ))}
          <ConcreteAbove design={design} story={storyIndex} px={px} selectedId={selection?.kind === 'concrete' ? selection.id : null} />
          {visibleStairs.map((s) => <StairPlan key={s.id} design={design} stair={s} px={px} selected={selection?.id === s.id} ghost={s.from >= 0 && s.from + 1 === storyIndex} />)}
          {[...story.furniture].sort((a, b) => Number(b.kind === 'rug') - Number(a.kind === 'rug')).map((f) => {
            const c = FURNITURE[f.kind];
            const sz = furnitureSize(f);
            const on = selection?.id === f.id;
            return (
              <g key={f.id} transform={`translate(${f.x} ${f.y}) rotate(${-f.rotation})`}>
                <FurnitureShape kind={f.kind} w={sz.w} d={sz.d} color={c.color} px={px} />
                {on && <rect x={-sz.w / 2 - 2 * px} y={-sz.d / 2 - 2 * px} width={sz.w + 4 * px} height={sz.d + 4 * px} fill="none" stroke="var(--accent)" strokeWidth={2.5 * px} />}
                {on && <text y={sz.d / 2 + 13 * px} fontSize={10 * px} textAnchor="middle" className="furn-label" transform={`rotate(${f.rotation} 0 ${sz.d / 2 + 13 * px})`}>{c.label}</text>}
              </g>
            );
          })}
          {/* Room labels on top of furniture and stairs so they stay readable. */}
          {story.rooms.map((r) => {
            const c = roomCenter(r);
            return (
              <g key={`label-${r.id}`} pointerEvents="none">
                <text x={c.x} y={c.y} fontSize={13 * px} textAnchor="middle" className="room-label room-label-halo" strokeWidth={3 * px}>{r.name}</text>
                <text x={c.x} y={c.y} fontSize={13 * px} textAnchor="middle" className="room-label">{r.name}</text>
                <text x={c.x} y={c.y + 15 * px} fontSize={11 * px} textAnchor="middle" className="room-sub">{Math.round(roomArea(r))} sq ft</text>
              </g>
            );
          })}
          {selection?.kind === 'wall' &&
            (() => {
              const w = story.walls.find((x) => x.id === selection.id);
              return w ? [w.a, w.b].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={(coarse ? 13 : 9) * px} className="handle" strokeWidth={2 * px} />) : null;
            })()}
          {/* in-progress drawing */}
          {drawsChain && chain.length > 0 && (
            <>
              <polyline points={[...chain, ...(cursor ? [cursor] : [])].map((p) => `${p.x},${p.y}`).join(' ')} className="draft" strokeWidth={tool.kind === 'wall' ? (tool.exterior ? 0.5 : 0.35) : 2.5 * px} />
              {chain.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={(i === 0 ? 8 : 5) * px} className="draft-pt" />)}
              {cursor && chain.length > 0 && <Dim a={chain[chain.length - 1]!} b={cursor} px={px} />}
            </>
          )}
          {drawsChain && cursor && <circle cx={cursor.x} cy={cursor.y} r={5 * px} className="cursor-pt" />}
          {guide && (drawsChain || drag?.kind === 'endpoint' || drag?.kind === 'sitePoint') && (
            <line x1={guide.a.x} y1={guide.a.y} x2={guide.b.x} y2={guide.b.y} className="snap-guide" strokeWidth={1.2 * px} strokeDasharray={`${6 * px} ${4 * px}`} />
          )}
          {drag && (drag.kind === 'rect' || drag.kind === 'room' || drag.kind === 'area') && (
            <>
              <rect x={Math.min(drag.a.x, drag.b.x)} y={Math.min(drag.a.y, drag.b.y)} width={Math.abs(drag.b.x - drag.a.x)} height={Math.abs(drag.b.y - drag.a.y)} className="draft-rect" strokeWidth={2 * px} />
              <Dim a={{ x: Math.min(drag.a.x, drag.b.x), y: Math.min(drag.a.y, drag.b.y) }} b={{ x: Math.max(drag.a.x, drag.b.x), y: Math.min(drag.a.y, drag.b.y) }} px={px} />
              <Dim a={{ x: Math.max(drag.a.x, drag.b.x), y: Math.min(drag.a.y, drag.b.y) }} b={{ x: Math.max(drag.a.x, drag.b.x), y: Math.max(drag.a.y, drag.b.y) }} px={px} />
            </>
          )}
        </g>
        {loupe && <Loupe finger={loupe.finger} at={loupe.target} size={size} />}
      </svg>
      {tool.kind === 'wall' && (
        <div className="plan-hint">
          {chain.length === 0 ? (tool.knee ? `Knee wall (${fmtLen(KNEE_DEFAULT_FT)} high): tap to start, tap again for each corner. Change the height in the wall's panel.` : 'Tap to start a wall. Tap again for each corner.') : 'Tap the first point to close, or'}
          {chain.length > 0 && (
            <>
              <button className="chip" onClick={() => finishChain(false)}>Done</button>
              <button className="chip ghost" onClick={() => setChain([])}>Cancel</button>
            </>
          )}
        </div>
      )}
      {tool.kind === 'concrete' && (
        <div className="plan-hint">
          {tool.item === 'column' && 'Tap to place a concrete column. It snaps to wall corners.'}
          {tool.item === 'footing' && 'Tap to place a square footing.'}
          {tool.item === 'footing' && (design.concrete?.columns?.length ?? 0) > 0 && (
            <button className="chip" onClick={() => change((d) => { footingsUnderColumns(d); })}>Footings under every column</button>
          )}
          {(tool.item === 'beam' || tool.item === 'turndown') && (chain.length === 0
            ? `Tap where the ${CONCRETE_LABELS[tool.item].toLowerCase()} starts, then each corner.`
            : 'Tap the next point, or')}
          {tool.item === 'turndown' && chain.length === 0 && (
            <button className="chip" onClick={() => change((d) => { turndownsAlongEdges(d); })}>Along the house slab edges</button>
          )}
          {tool.item === 'slab' && (chain.length < 3 ? 'Tap each corner of the slab (patio, path, driveway, tank stand).' : 'Tap the first corner to close, or')}
          {chain.length >= (tool.item === 'slab' ? 3 : 2) && <button className="chip" onClick={() => finishChain(false)}>Done</button>}
          {chain.length > 0 && <button className="chip ghost" onClick={() => setChain([])}>Cancel</button>}
        </div>
      )}
      {tool.kind === 'site' && (
        <div className="plan-hint">
          {chain.length === 0
            ? lotAuto
              ? 'Land boundary: automatic, around the house. Drag a corner, or tap to draw your own lot corner by corner.'
              : 'Drag a corner to move it, or tap to draw the lot again corner by corner.'
            : chain.length < 3 ? 'Tap the next corner of the land.' : 'Tap the first corner to close, or'}
          {chain.length >= 3 && <button className="chip" onClick={() => finishChain(true)}>Done</button>}
          {chain.length > 0 && <button className="chip ghost" onClick={() => setChain([])}>Cancel</button>}
          {chain.length === 0 && !lotAuto && (
            <button className="chip ghost" onClick={() => change((d) => { delete d.site; })}>Use automatic</button>
          )}
        </div>
      )}
      {tool.kind === 'rect' && <div className="plan-hint">Drag from one corner of the house to the other.</div>}
      {tool.kind === 'porch' && <div className="plan-hint">Drag along a wall to add a {storyIndex === 0 ? (design.foundation === 'raised' ? 'gallery' : 'porch') : 'balcony'}.</div>}
      {tool.kind === 'carport' && <div className="plan-hint">Drag to place the carport beside the house.</div>}
      {tool.kind === 'stair' && <div className="plan-hint">Tap where the top of the stair is. Turn it in the panel that opens.</div>}
      {tool.kind === 'room' && <div className="plan-hint">Drag to mark the {ROOM_TYPES[tool.room].label.toLowerCase()}.</div>}
      {tool.kind === 'opening' && <div className="plan-hint">Tap a wall to add a {tool.opening}.</div>}
      {tool.kind === 'furniture' && <div className="plan-hint">Tap to place the {FURNITURE[tool.furniture].label.toLowerCase()}.</div>}
      <div className="zoom-btns">
        <button aria-label="Zoom in" onClick={() => setVb({ ...vb, scale: clampScale(vb.scale * 1.25) })}>+</button>
        <button aria-label="Zoom out" onClick={() => setVb({ ...vb, scale: clampScale(vb.scale / 1.25) })}>−</button>
        <button aria-label="Fit" onClick={() => setVb(fitView(story.walls.length ? story : design.stories[0]!, size.w, size.h))}>⤢</button>
      </div>
    </div>
  );

  function deleteSelection() {
    const sel = useDesign.getState().selection;
    if (!sel) return;
    change((d) => deleteFromStory(d, storyIndex, sel));
    select(null);
  }
}

export const deleteFromStory = (d: Design, storyIndex: number, sel: NonNullable<ReturnType<typeof useDesign.getState>['selection']>) => {
  const st = d.stories[storyIndex]!;
  if (sel.kind === 'wall') {
    st.walls = st.walls.filter((w) => w.id !== sel.id);
    st.openings = st.openings.filter((o) => o.wallId !== sel.id);
  } else if (sel.kind === 'opening') st.openings = st.openings.filter((o) => o.id !== sel.id);
  else if (sel.kind === 'room') st.rooms = st.rooms.filter((r) => r.id !== sel.id);
  else if (sel.kind === 'porch') st.porches = (st.porches ?? []).filter((p) => p.id !== sel.id);
  else if (sel.kind === 'stair') d.stairs = (d.stairs ?? []).filter((s) => s.id !== sel.id);
  else if (sel.kind === 'carport') d.carports = (d.carports ?? []).filter((c) => c.id !== sel.id);
  else if (sel.kind === 'concrete') removeConcrete(d, sel.item, sel.id);
  else st.furniture = st.furniture.filter((f) => f.id !== sel.id);
};

/** The land boundary: a property line with each side's length, and corner handles while editing. */
function LotLines({ pts, auto, px, editing }: { pts: Pt[]; auto: boolean; px: number; editing: boolean }) {
  if (pts.length < 3) return null;
  // Labels go outside the lot: the side's outward normal depends on the winding.
  let area2 = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; area2 += p.x * q.y - q.x * p.y; });
  const outSign = area2 > 0 ? -1 : 1;
  return (
    <g className={`lot ${auto ? 'auto' : ''}`} pointerEvents="none">
      <polygon points={pts.map((p) => `${p.x},${p.y}`).join(' ')} className="lot-line" strokeWidth={(editing ? 2.5 : 1.6) * px} strokeDasharray={`${14 * px} ${4 * px} ${3 * px} ${4 * px}`} />
      {boundaryEdges(pts).map(({ a, b, length }, i) => {
        if (length < 1) return null;
        const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
        const nx = -uy * outSign, ny = ux * outSign;
        const off = 12 * px;
        const mx = (a.x + b.x) / 2 + nx * off, my = (a.y + b.y) / 2 + ny * off;
        let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
        if (ang >= 89.9) ang -= 180;
        if (ang < -90.1) ang += 180;
        return (
          <text key={i} x={mx} y={my} fontSize={11 * px} textAnchor="middle" dominantBaseline="middle" className="lot-dim" transform={`rotate(${ang} ${mx} ${my})`}>
            {fmtLen(length)}
          </text>
        );
      })}
      {editing && pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={8 * px} className="handle" strokeWidth={2 * px} />)}
    </g>
  );
}

const clampScale = (s: number) => Math.max(4, Math.min(120, s));

const fitView = (story: Story, w: number, h: number): ViewBox => {
  const b = storyBounds(story);
  if (!b || b.width === 0) return { cx: 15, cy: 12, scale: Math.max(6, Math.min(w, h) / 45) };
  // Galleries and porches are part of the picture.
  const ps = story.porches ?? [];
  const x0 = Math.min(b.minX, ...ps.map((p) => p.x)), x1 = Math.max(b.minX + b.width, ...ps.map((p) => p.x + p.w));
  const y0 = Math.min(b.minY, ...ps.map((p) => p.y)), y1 = Math.max(b.minY + b.depth, ...ps.map((p) => p.y + p.h));
  // Phones: use the width, and keep clear of the buttons floating along the bottom.
  const phone = w < 600 && h > w;
  const pad = phone ? 2.5 : 8, low = phone ? 60 : 0;
  const scale = clampScale(Math.min(w / (x1 - x0 + pad * 2), (h - low) / (y1 - y0 + pad * 2)));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + low / 2 / scale, scale };
};

function Grid({ vb, size }: { vb: ViewBox; size: { w: number; h: number } }) {
  const x0 = Math.floor(vb.cx - size.w / 2 / vb.scale) - 1;
  const x1 = Math.ceil(vb.cx + size.w / 2 / vb.scale) + 1;
  const y0 = Math.floor(vb.cy - size.h / 2 / vb.scale) - 1;
  const y1 = Math.ceil(vb.cy + size.h / 2 / vb.scale) + 1;
  const step = vb.scale < 8 ? 5 : 1;
  const lines = [];
  for (let x = Math.floor(x0 / step) * step; x <= x1; x += step)
    lines.push(<line key={`x${x}`} x1={x} y1={y0} x2={x} y2={y1} className={x % 10 === 0 ? 'grid-major' : 'grid-minor'} strokeWidth={1 / vb.scale} />);
  for (let y = Math.floor(y0 / step) * step; y <= y1; y += step)
    lines.push(<line key={`y${y}`} x1={x0} y1={y} x2={x1} y2={y} className={y % 10 === 0 ? 'grid-major' : 'grid-minor'} strokeWidth={1 / vb.scale} />);
  return <g>{lines}</g>;
}

function Ghost({ story, px }: { story: Story; px: number }) {
  return (
    <g opacity={0.35}>
      {story.walls.map((w) => (
        <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="#6b7785" strokeDasharray={`${6 * px} ${4 * px}`} strokeWidth={w.exterior ? 0.5 : 0.3} />
      ))}
    </g>
  );
}

function Dim({ a, b, px }: { a: Pt; b: Pt; px: number }) {
  const L = dist(a, b);
  if (L < 0.5) return null;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  return (
    <g>
      <rect x={mx - 22 * px} y={my - 20 * px} width={44 * px} height={16 * px} rx={4 * px} className="dim-bg" />
      <text x={mx} y={my - 8 * px} fontSize={11 * px} textAnchor="middle" className="dim-text">{fmtLen(L)}</text>
    </g>
  );
}

function WallShape({ wall, story, px, selected, selectedOpening, fullFt }: { wall: Wall; story: Story; px: number; selected: boolean; selectedOpening: string | null; fullFt: number }) {
  const L = wallLength(wall);
  const knee = isKneeWall(wall, fullFt);
  const t = wall.exterior ? 0.5 : knee ? 0.3 : 0.35;
  const ux = (wall.b.x - wall.a.x) / (L || 1), uy = (wall.b.y - wall.a.y) / (L || 1);
  const nx = -uy, ny = ux;
  const ops = story.openings.filter((o) => o.wallId === wall.id);
  const mid = pointAlong(wall, L / 2);
  return (
    <g>
      <line x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y} className={wall.exterior ? 'wall ext' : knee ? 'wall knee' : 'wall int'} strokeWidth={t} strokeLinecap="square" />
      {knee && <line x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y} className="knee-core" strokeWidth={1 * px} strokeDasharray={`${4 * px} ${3 * px}`} />}
      {selected && <line x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y} stroke="var(--accent)" strokeWidth={t + 4 * px} opacity={0.35} />}
      {ops.map((o) => {
        const c = pointAlong(wall, o.offsetFt);
        const h = o.widthFt / 2;
        const p1 = { x: c.x - ux * h, y: c.y - uy * h }, p2 = { x: c.x + ux * h, y: c.y + uy * h };
        const sel = selectedOpening === o.id;
        return (
          <g key={o.id}>
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#fff" strokeWidth={t + 0.06} />
            {o.kind === 'window' ? (
              <>
                <line x1={p1.x + nx * t * 0.3} y1={p1.y + ny * t * 0.3} x2={p2.x + nx * t * 0.3} y2={p2.y + ny * t * 0.3} className="win" strokeWidth={1.5 * px} />
                <line x1={p1.x - nx * t * 0.3} y1={p1.y - ny * t * 0.3} x2={p2.x - nx * t * 0.3} y2={p2.y - ny * t * 0.3} className="win" strokeWidth={1.5 * px} />
              </>
            ) : (
              ((sym) => (
                <>
                  {sym.leaves.map((l, i) => (
                    <g key={i}>
                      <path d={swingArcPath(l)} className="door-swing" strokeWidth={1 * px} />
                      <polygon points={l.leaf.map((q) => `${q.x},${q.y}`).join(' ')} className="door-leaf" />
                    </g>
                  ))}
                  {sym.panels.map((pts, i) => (
                    <polygon key={i} points={pts.map((q) => `${q.x},${q.y}`).join(' ')} className="door-leaf" />
                  ))}
                  {sym.strokes.map((st, i) => (
                    <polyline
                      key={`s${i}`}
                      points={st.pts.map((q) => `${q.x},${q.y}`).join(' ')}
                      fill="none"
                      className={st.heavy ? 'door-fold' : 'door-hidden'}
                      strokeWidth={(st.heavy ? 3 : 1.2) * px}
                      strokeDasharray={st.dashed ? `${5 * px} ${3.5 * px}` : undefined}
                    />
                  ))}
                </>
              ))(doorSymbol(wall, o, t))
            )}
            {sel && <circle cx={c.x} cy={c.y} r={Math.max(h, 10 * px)} fill="none" stroke="var(--accent)" strokeWidth={2.5 * px} />}
          </g>
        );
      })}
      {L > 2 && (
        <text x={mid.x + nx * (t / 2 + 10 * px)} y={mid.y + ny * (t / 2 + 10 * px) + 4 * px} fontSize={10 * px} textAnchor="middle" className="wall-dim">
          {fmtLen(L)}
        </text>
      )}
      {knee && L > 1.5 && (
        <text x={mid.x - nx * (t / 2 + 6 * px)} y={mid.y - ny * (t / 2 + 6 * px) + 3.5 * px} fontSize={9 * px} textAnchor="middle" className="knee-label">
          {fmtLen(wallHeightOf(wall, fullFt))} high
        </text>
      )}
    </g>
  );
}

function StairPlan({ design, stair, px, selected, ghost }: { design: Design; stair: Stair; px: number; selected: boolean; ghost: boolean }) {
  const g = stairGeometry(design, stair);
  const stroke = selected ? 'var(--accent)' : '#55606b';
  return (
    <g opacity={ghost ? 0.45 : 1}>
      {g.landing && <rect x={g.landing.x} y={g.landing.y} width={g.landing.w} height={g.landing.h} fill="#fff" stroke={stroke} strokeWidth={(selected ? 3 : 1.5) * px} />}
      {g.flights.map((f, fi) => {
        const n = { x: -f.dir.y, y: f.dir.x };
        const hw = f.width / 2;
        const c = (t: number, k: number) => ({ x: f.start.x + f.dir.x * t + n.x * k, y: f.start.y + f.dir.y * t + n.y * k });
        const outline = [c(0, -hw), c(0, hw), c(f.run, hw), c(f.run, -hw)];
        const lines = [];
        for (let k = 1; k < f.risers; k++) {
          const a = c((k * f.run) / f.risers, -hw), b = c((k * f.run) / f.risers, hw);
          lines.push(<line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#7b8794" strokeWidth={1 * px} />);
        }
        // Arrow points UP the flight.
        const tip = c(0.5, 0), tail = c(f.run - 0.5, 0);
        return (
          <g key={fi}>
            <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} fill="#fff" stroke={stroke} strokeWidth={(selected ? 3 : 1.5) * px} />
            {lines}
            <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke="#2b3540" strokeWidth={1.5 * px} />
            <circle cx={tip.x} cy={tip.y} r={3 * px} fill="#2b3540" />
          </g>
        );
      })}
      <text x={g.rect.x + g.rect.w / 2} y={g.rect.y + g.rect.h / 2} fontSize={9 * px} textAnchor="middle" className="room-sub">{ghost ? 'down' : 'up'}</text>
    </g>
  );
}

/**
 * Where a piece lands: within 1.5 ft of a wall it turns its back to the
 * wall and sits flush against it; elsewhere it keeps its rotation (or
 * `keep`) on a 3-inch grid.
 */
export function againstWall(story: Story, f: { kind: Furniture['kind']; x: number; y: number; rotation: number; w?: number; d?: number }, keep: number | null) {
  const sz = furnitureSize(f);
  const grid = (n: number) => Math.round(n * 4) / 4;
  if (FURNITURE[f.kind].group === 'dining' || f.kind === 'rug' || f.kind === 'coffeeTable' || f.kind === 'island' || f.kind === 'plant') {
    return { x: grid(f.x), y: grid(f.y), rotation: keep ?? f.rotation };
  }
  let best: { d: number; x: number; y: number; rotation: number } | null = null;
  for (const w of story.walls) {
    const L = wallLength(w);
    if (L < 1) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const t = (f.x - w.a.x) * ux + (f.y - w.a.y) * uy;
    if (t < 0 || t > L) continue;
    const side = (f.x - w.a.x) * -uy + (f.y - w.a.y) * ux; // signed distance from the wall's centre line
    const nx = -uy * Math.sign(side || 1), ny = ux * Math.sign(side || 1); // into the room
    const half = (w.exterior ? 0.5 : 0.35) / 2;
    // Rotation that points the piece's back (-v) at the wall: front = (nx, ny).
    const rot = Math.round((Math.atan2(-nx, ny) * 180) / Math.PI / 90) * 90;
    const rotation = ((-rot % 360) + 360) % 360;
    const depthIn = half + sz.d / 2 + 0.05;
    const gap = Math.abs(side) - depthIn;
    if (Math.abs(gap) > 1.5) continue;
    if (!best || Math.abs(gap) < best.d) {
      const along = Math.min(Math.max(t, sz.w / 2), L - sz.w / 2);
      best = { d: Math.abs(gap), x: w.a.x + ux * along + nx * depthIn, y: w.a.y + uy * along + ny * depthIn, rotation };
    }
  }
  if (best) {
    // Grid only along the wall so the back stays flush.
    const horiz = best.rotation % 180 === 0;
    return { x: horiz ? grid(best.x) : best.x, y: horiz ? best.y : grid(best.y), rotation: best.rotation };
  }
  return { x: grid(f.x), y: grid(f.y), rotation: keep ?? f.rotation };
}

function FurnitureShape({ kind, w, d, color, px }: { kind: Furniture['kind']; w: number; d: number; color: string; px: number }) {
  const parts = useMemo(() => furnitureSymbol(kind, w, d), [kind, w, d]);
  const tint = `rgb(${tintOf(color).join(',')})`;
  return <>{parts.map((p, i) => <PartShape key={i} p={p} tint={tint} px={px} />)}</>;
}

function PartShape({ p, tint, px }: { p: Part; tint: string; px: number }) {
  const fill = 'fill' in p ? (p.fill === 'paper' ? '#fff' : p.fill === 'tint' ? tint : 'none') : 'none';
  const common = { fill, stroke: '#6b7785', strokeWidth: 1 * px, strokeDasharray: p.dash ? `${4 * px} ${3 * px}` : undefined };
  switch (p.t) {
    case 'rect': return <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.r ?? 0} {...common} />;
    case 'ellipse': return <ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} {...common} />;
    case 'line': return <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} {...common} />;
    case 'path': return p.closed ? <polygon points={p.pts.map((q) => q.join(',')).join(' ')} {...common} /> : <polyline points={p.pts.map((q) => q.join(',')).join(' ')} {...common} />;
  }
}

/** A band of `widthFt` along a segment, as polygon points. */
const band = (a: Pt, b: Pt, widthFt: number) => {
  const L = dist(a, b) || 1;
  const nx = (-(b.y - a.y) / L) * (widthFt / 2), ny = ((b.x - a.x) / L) * (widthFt / 2);
  return [`${a.x + nx},${a.y + ny}`, `${b.x + nx},${b.y + ny}`, `${b.x - nx},${b.y - ny}`, `${a.x - nx},${a.y - ny}`].join(' ');
};

/** Ground-floor concrete under the house: outside slabs, and footings and turndowns (dashed: below ground). */
function ConcreteBelow({ design, px, selectedId }: { design: Design; px: number; selectedId: string | null }) {
  const c = design.concrete;
  if (!c) return null;
  const sel = (id: string) => (id === selectedId ? { stroke: 'var(--accent)', strokeWidth: 3 * px } : {});
  return (
    <g className="concrete-below">
      {(c.slabs ?? []).map((s) => {
        const cx = s.pts.reduce((a, p) => a + p.x, 0) / s.pts.length, cy = s.pts.reduce((a, p) => a + p.y, 0) / s.pts.length;
        return (
          <g key={s.id}>
            <polygon points={s.pts.map((p) => `${p.x},${p.y}`).join(' ')} className="cc-slab" strokeWidth={1.4 * px} {...sel(s.id)} />
            <text x={cx} y={cy + 4 * px} fontSize={10 * px} textAnchor="middle" className="cc-label" pointerEvents="none">{s.thicknessIn}" slab</text>
          </g>
        );
      })}
      {(c.turndowns ?? []).map((t) => (
        <polygon key={t.id} points={band(t.a, t.b, t.widthIn / 12)} className="cc-hidden" strokeWidth={1.2 * px} strokeDasharray={`${5 * px} ${3 * px}`} {...sel(t.id)} />
      ))}
      {(c.footings ?? []).map((f) => (
        <rect key={f.id} x={f.x - f.sizeFt / 2} y={f.y - f.sizeFt / 2} width={f.sizeFt} height={f.sizeFt} className="cc-hidden" strokeWidth={1.2 * px} strokeDasharray={`${5 * px} ${3 * px}`} {...sel(f.id)} />
      ))}
    </g>
  );
}

/** Columns (solid) and beams (dashed outline: overhead) on this floor's plan. */
function ConcreteAbove({ design, story, px, selectedId }: { design: Design; story: number; px: number; selectedId: string | null }) {
  const c = design.concrete;
  if (!c) return null;
  return (
    <g className="concrete-above">
      {(c.beams ?? []).filter((b) => beamStory(design, b.topFt) === story).map((b) => {
        const on = b.id === selectedId;
        const L = dist(b.a, b.b);
        let ang = (Math.atan2(b.b.y - b.a.y, b.b.x - b.a.x) * 180) / Math.PI;
        if (ang >= 89.9) ang -= 180;
        if (ang < -90.1) ang += 180;
        const m = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
        return (
          <g key={b.id}>
            <polygon points={band(b.a, b.b, b.widthIn / 12)} className="cc-beam" strokeWidth={(on ? 3 : 1.4) * px} stroke={on ? 'var(--accent)' : undefined} strokeDasharray={`${8 * px} ${3 * px}`} />
            {L > 3 && <text x={m.x} y={m.y} dy={-6 * px} fontSize={9 * px} textAnchor="middle" className="cc-label" transform={`rotate(${ang} ${m.x} ${m.y})`} pointerEvents="none">BEAM {b.widthIn}×{b.depthIn}</text>}
          </g>
        );
      })}
      {(c.columns ?? []).filter((col) => columnOnStory(design, col.heightFt, story)).map((col) => {
        const h = col.sizeIn / 24;
        const on = col.id === selectedId;
        return (
          <g key={col.id}>
            <rect x={col.x - h} y={col.y - h} width={2 * h} height={2 * h} className="cc-column" strokeWidth={(on ? 3 : 1) * px} stroke={on ? 'var(--accent)' : undefined} />
            <line x1={col.x - h} y1={col.y - h} x2={col.x + h} y2={col.y + h} stroke="#fff" strokeWidth={0.8 * px} />
            <line x1={col.x - h} y1={col.y + h} x2={col.x + h} y2={col.y - h} stroke="#fff" strokeWidth={0.8 * px} />
          </g>
        );
      })}
    </g>
  );
}

/** A magnifier above the finger: the plan at twice the size, so what is under
 *  the fingertip can be seen while placing or moving it. */
function Loupe({ finger, at, size }: { finger: Pt; at: Pt; size: { w: number; h: number } }) {
  const R = 58, ZOOM = 2;
  // Sit above the finger; near the top edge, go to the side instead.
  let cx = finger.x, cy = finger.y - R - 46;
  if (cy < R + 4) { cy = Math.max(R + 4, finger.y); cx = finger.x + (finger.x < size.w / 2 ? 1 : -1) * (R + 46); }
  cx = Math.max(R + 4, Math.min(size.w - R - 4, cx));
  return (
    <g className="loupe" pointerEvents="none">
      <clipPath id="loupe-clip"><circle cx={cx} cy={cy} r={R} /></clipPath>
      <circle cx={cx} cy={cy} r={R} className="loupe-bg" />
      <g clipPath="url(#loupe-clip)">
        <use href="#plan-g" transform={`translate(${cx} ${cy}) scale(${ZOOM}) translate(${-at.x} ${-at.y})`} />
      </g>
      <circle cx={cx} cy={cy} r={R} className="loupe-ring" />
      <path d={`M${cx - 9} ${cy}h18M${cx} ${cy - 9}v18`} className="loupe-cross" />
    </g>
  );
}
