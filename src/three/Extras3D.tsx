// Galleries/porches, stairs, carports and the columns under overhanging floors.
import { useMemo } from 'react';
import { columnPositions, exposedRects, porchSides } from '../model/geometry';
import { SLAB_FT, isOutsideStair, treadOf, stairGeometry, storyElevation } from '../model/levels';
import type { Design, Porch, Stair, Story } from '../model/types';
import { RoofSlab } from './RoofSlab';
import { type RectSide, pitchedRoof, shedRoof } from './roof-geometry';

const COL = 0.75; // column size, ft
const RAIL_H = 3.25;
const COLUMN_SPACING = 10;

function Column({ x, z, y0, y1, color }: { x: number; z: number; y0: number; y1: number; color: string }) {
  const h = y1 - y0;
  if (h <= 0.05) return null;
  return (
    <mesh position={[x, y0 + h / 2, z]} castShadow receiveShadow>
      <boxGeometry args={[COL, h, COL]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

/** Fretwork bracket: a decorative triangle of slats in the top corner beside a column. */
function Brackets({ x, z, y, color }: { x: number; z: number; y: number; color: string }) {
  return (
    <group position={[x, y, z]}>
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((r) => (
        <group key={r} rotation={[0, r, 0]}>
          {[0.25, 0.55, 0.85].map((d) => (
            <mesh key={d} position={[COL / 2 + d / 2, -d / 2, 0]}>
              <boxGeometry args={[d, 0.06, 0.08]} />
              <meshStandardMaterial color={color} />
            </mesh>
          ))}
          <mesh position={[COL / 2 + 0.5, -0.5, 0]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[1.4, 0.07, 0.08]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

type Seg = [number, number, number, number];

const sideSegs = (r: { x: number; y: number; w: number; h: number }, sides: Record<RectSide, string>): Seg[] =>
  (Object.keys(sides) as RectSide[])
    .filter((k) => sides[k] === 'edge')
    .map((k) =>
      k === 'top' ? [r.x, r.y, r.x + r.w, r.y]
        : k === 'bottom' ? [r.x, r.y + r.h, r.x + r.w, r.y + r.h]
          : k === 'left' ? [r.x, r.y, r.x, r.y + r.h]
            : [r.x + r.w, r.y, r.x + r.w, r.y + r.h],
    );

/** Cut stair openings out of railing segments. */
const withGaps = (segs: Seg[], gaps: { x: number; y: number; w: number }[]): Seg[] => {
  const out: Seg[] = [];
  for (const [x0, z0, x1, z1] of segs) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const ux = (x1 - x0) / L, uz = (z1 - z0) / L;
    const cuts: [number, number][] = [];
    for (const g of gaps) {
      const t = (g.x - x0) * ux + (g.y - z0) * uz;
      const off = Math.abs((g.x - x0) * uz - (g.y - z0) * ux);
      if (off < 0.6 && t > -g.w / 2 && t < L + g.w / 2) cuts.push([t - g.w / 2, t + g.w / 2]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    let s = 0;
    for (const [a, b] of cuts) {
      if (a > s + 0.3) out.push([x0 + ux * s, z0 + uz * s, x0 + ux * a, z0 + uz * a]);
      s = Math.max(s, b);
    }
    if (L > s + 0.3) out.push([x0 + ux * s, z0 + uz * s, x1, z1]);
  }
  return out;
};

export function Railing({ segs, y, color }: { segs: Seg[]; y: number; color: string }) {
  return (
    <group>
      {segs.map(([x0, z0, x1, z1], i) => {
        const L = Math.hypot(x1 - x0, z1 - z0);
        const a = Math.atan2(z1 - z0, x1 - x0);
        const balusters = Math.max(2, Math.round(L / 0.45));
        return (
          <group key={i} position={[x0, y, z0]} rotation={[0, -a, 0]}>
            <mesh position={[L / 2, RAIL_H, 0]} castShadow>
              <boxGeometry args={[L, 0.16, 0.3]} />
              <meshStandardMaterial color={color} roughness={0.6} />
            </mesh>
            <mesh position={[L / 2, 0.3, 0]}>
              <boxGeometry args={[L, 0.12, 0.2]} />
              <meshStandardMaterial color={color} roughness={0.6} />
            </mesh>
            {Array.from({ length: balusters + 1 }, (_, k) => (
              <mesh key={k} position={[(L * k) / balusters, RAIL_H / 2 + 0.15, 0]}>
                <boxGeometry args={[0.08, RAIL_H - 0.3, 0.08]} />
                <meshStandardMaterial color={color} roughness={0.6} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function PorchMesh({ design, story, index, porch }: { design: Design; story: Story; index: number; porch: Porch }) {
  const sides = useMemo(() => porchSides(porch, story), [porch, story]);
  const floorY = storyElevation(design, index);
  const onGround = index === 0 && design.foundation === 'slab';
  const H = design.wallHeightFt;
  const trim = design.finishes.trimColor;
  const cols = useMemo(() => columnPositions(sides, porch, COLUMN_SPACING), [sides, porch]);
  const segs = sideSegs(porch, sides);
  const gaps = (design.stairs ?? [])
    .filter((s) => (s.from < 0 ? index === 0 : s.from + 1 === index))
    .map((s) => ({ x: s.x, y: s.y, w: s.widthFt + 0.2 }));
  const highSide = (Object.keys(sides) as RectSide[]).find((k) => sides[k] === 'wall') ?? null;

  // 'main' only works on the top floor (the main roof covers it); lower down it acts as a lean-to.
  const topIndex = design.stories.length - 1;
  const kind = porch.roof === 'main' && index !== topIndex ? 'lean-to' : porch.roof;
  const eaveY = floorY + H;
  // A small gable over the porch, ridge running out from the house, like a front porch gable.
  const gable = useMemo(() => {
    if (kind !== 'gable') return null;
    const alongY = highSide === 'top' || highSide === 'bottom' || !highSide;
    const grow = (side: RectSide) => (sides[side] === 'wall' ? 0.6 : 0.25);
    const b = { minX: porch.x - grow('left'), maxX: porch.x + porch.w + grow('right'), minY: porch.y - grow('top'), maxY: porch.y + porch.h + grow('bottom') };
    const bounds = { ...b, width: b.maxX - b.minX, depth: b.maxY - b.minY };
    return pitchedRoof(bounds, { type: 'gable', pitch: Math.min(design.roof.pitch || 4, 6), overhangFt: 0.75, parapetFt: 0, ridgeAxis: alongY ? 'y' : 'x' }, eaveY - 0.15);
  }, [kind, highSide, sides, porch, design.roof.pitch, eaveY]);
  // Roof: lean-to from just under the house eave, sloping away; never below 7.5 ft over the floor.
  const roof = useMemo(() => {
    if (kind !== 'lean-to' || !highSide) return null;
    const depth = highSide === 'top' || highSide === 'bottom' ? porch.h : porch.w;
    const top = floorY + H - 0.2;
    const minLow = floorY + 7.5;
    const pitch = Math.min(porch.pitch, Math.max(0.5, ((top - minLow) / Math.max(depth, 1)) * 12));
    const low = top - (depth * pitch) / 12;
    const open = (Object.keys(sides) as RectSide[]).filter((k) => sides[k] === 'edge');
    return { mesh: shedRoof(porch, highSide, pitch, low, 1, open), low };
  }, [porch, highSide, floorY, H, sides]);
  const flatY = floorY + Math.min(H - 0.2, 8.5);
  const colTop = kind === 'lean-to' && roof ? roof.low : kind === 'flat' ? flatY : kind === 'gable' || kind === 'main' ? eaveY - 0.15 : floorY + RAIL_H;

  return (
    <group>
      {/* floor */}
      <mesh position={[porch.x + porch.w / 2, onGround ? floorY / 2 : floorY - SLAB_FT / 2, porch.y + porch.h / 2]} castShadow receiveShadow>
        <boxGeometry args={[porch.w, onGround ? floorY : SLAB_FT, porch.h]} />
        <meshStandardMaterial color={onGround ? '#c9c1b4' : '#b89a74'} roughness={0.85} />
      </mesh>
      {/* columns: to the ground when raised; up to the roof when roofed */}
      {cols.map((p, i) => (
        <group key={i}>
          {!onGround && <Column x={p.x} z={p.y} y0={0} y1={floorY - SLAB_FT} color="#efece6" />}
          {porch.roof !== 'none' && <Column x={p.x} z={p.y} y0={floorY} y1={colTop} color={trim} />}
          {porch.roof !== 'none' && design.fretwork && <Brackets x={p.x} z={p.y} y={colTop - 0.1} color={trim} />}
        </group>
      ))}
      {porch.railing && <Railing segs={withGaps(segs, gaps)} y={floorY} color={trim} />}
      {roof && <RoofSlab tris={roof.mesh.roof} gables={[]} design={design} />}
      {gable && <RoofSlab tris={gable.roof} gables={gable.gables} design={design} />}
      {kind === 'flat' && (
        <mesh position={[porch.x + porch.w / 2, flatY + 0.2, porch.y + porch.h / 2]} castShadow receiveShadow>
          <boxGeometry args={[porch.w + 1, 0.4, porch.h + 1]} />
          <meshStandardMaterial color={design.finishes.roofColor} roughness={0.8} />
        </mesh>
      )}
      {/* fretwork frieze along the open eaves */}
      {design.fretwork && porch.roof !== 'none' &&
        segs.map(([x0, z0, x1, z1], i) => {
          const L = Math.hypot(x1 - x0, z1 - z0);
          const a = Math.atan2(z1 - z0, x1 - x0);
          const n = Math.max(2, Math.round(L / 0.7));
          return (
            <group key={i} position={[x0, colTop - 0.55, z0]} rotation={[0, -a, 0]}>
              <mesh position={[L / 2, 0.45, 0]}>
                <boxGeometry args={[L, 0.1, 0.12]} />
                <meshStandardMaterial color={trim} />
              </mesh>
              {Array.from({ length: n }, (_, k) => (
                <mesh key={k} position={[((k + 0.5) * L) / n, 0.15, 0]} rotation={[0, 0, Math.PI / 4]}>
                  <boxGeometry args={[0.32, 0.32, 0.06]} />
                  <meshStandardMaterial color={trim} />
                </mesh>
              ))}
            </group>
          );
        })}
    </group>
  );
}

function StairMesh({ design, stair }: { design: Design; stair: Stair }) {
  const g = stairGeometry(design, stair);
  const outside = isOutsideStair(stair);
  const color = outside ? '#d9d4cc' : '#cdbda6';
  const rail = design.finishes.trimColor;
  const T = treadOf(stair);
  return (
    <group>
      {g.flights.map((f, fi) => {
        const angle = Math.atan2(f.dir.y, f.dir.x);
        const fall = f.risers * g.rise;
        const hyp = Math.hypot(f.run, fall);
        const slope = Math.atan2(fall, f.run);
        return (
          <group key={fi} position={[f.start.x, 0, f.start.y]} rotation={[0, -angle, 0]}>
            {Array.from({ length: f.risers }, (_, k) => {
              // Solid steps counted down from the top of the flight.
              const y = f.topLevel - (k + 1) * g.rise;
              if (y - g.bottom < 0.02) return null;
              return (
                <mesh key={k} position={[(k + 0.5) * T, (y + g.bottom) / 2, 0]} castShadow receiveShadow>
                  <boxGeometry args={[T + 0.02, y - g.bottom, f.width]} />
                  <meshStandardMaterial color={color} roughness={0.8} />
                </mesh>
              );
            })}
            {[-1, 1].map((sgn) => (
              <group key={sgn}>
                <mesh position={[f.run / 2, f.topLevel - fall / 2 + 3, (sgn * f.width) / 2]} rotation={[0, 0, -slope]}>
                  <boxGeometry args={[hyp, 0.14, 0.16]} />
                  <meshStandardMaterial color={outside ? '#9b2d24' : rail} roughness={0.5} />
                </mesh>
                {[0.1, 0.5, 0.9].map((t) => (
                  <mesh key={t} position={[f.run * t, f.topLevel - fall * t + 1.5, (sgn * f.width) / 2]}>
                    <boxGeometry args={[0.12, 3, 0.12]} />
                    <meshStandardMaterial color={rail} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}
      {g.landing && ((L) => (
        // A landing slab on four posts (not a solid block).
        <group>
          <mesh position={[g.landing.x + g.landing.w / 2, g.landing.level - 0.25, g.landing.y + g.landing.h / 2]} castShadow receiveShadow>
            <boxGeometry args={[g.landing.w, 0.5, g.landing.h]} />
            <meshStandardMaterial color={color} roughness={0.8} />
          </mesh>
          {g.landing.level - g.bottom > 0.6 &&
            [[0, 0], [1, 0], [0, 1], [1, 1]].map(([fx, fz], i) => (
              <mesh key={i} position={[L.x + 0.25 + fx! * (L.w - 0.5), (L.level - 0.5 + g.bottom) / 2, L.y + 0.25 + fz! * (L.h - 0.5)]} castShadow>
                <boxGeometry args={[0.4, L.level - 0.5 - g.bottom, 0.4]} />
                <meshStandardMaterial color={color} roughness={0.85} />
              </mesh>
            ))}
        </group>
      ))(g.landing)}
    </group>
  );
}

function CarportMesh({ design, c }: { design: Design; c: { x: number; y: number; w: number; h: number } }) {
  const h = 8.5;
  const cols = columnPositions({ top: 'edge', bottom: 'edge', left: 'edge', right: 'edge' }, c, 12);
  return (
    <group>
      <mesh position={[c.x + c.w / 2, 0.15, c.y + c.h / 2]} receiveShadow>
        <boxGeometry args={[c.w, 0.3, c.h]} />
        <meshStandardMaterial color="#bdb6aa" roughness={0.95} />
      </mesh>
      {cols.map((p, i) => (
        <mesh key={i} position={[p.x, h / 2, p.y]} castShadow>
          <boxGeometry args={[0.35, h, 0.35]} />
          <meshStandardMaterial color="#3a3f44" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[c.x + c.w / 2, h + 0.25, c.y + c.h / 2]} castShadow receiveShadow>
        <boxGeometry args={[c.w + 1, 0.5, c.h + 1]} />
        <meshStandardMaterial color={design.finishes.roofColor} roughness={0.7} metalness={0.2} />
      </mesh>
      <mesh position={[c.x + c.w / 2, h + 0.55, c.y + c.h / 2]}>
        <boxGeometry args={[c.w + 1.05, 0.15, c.h + 1.05]} />
        <meshStandardMaterial color={design.finishes.trimColor} />
      </mesh>
    </group>
  );
}

/** Columns holding up the parts of a floor that reach past the floor below. */
function OverhangColumns({ design, upper, lower, index }: { design: Design; upper: Story; lower: Story; index: number }) {
  const rects = useMemo(() => exposedRects(upper, lower), [upper, lower]);
  const y1 = storyElevation(design, index) - SLAB_FT;
  return (
    <group>
      {rects.flatMap((r, i) =>
        columnPositions(r.sides, r, COLUMN_SPACING).map((p, k) => (
          <Column key={`${i}-${k}`} x={p.x} z={p.y} y0={0} y1={y1} color="#efece6" />
        )),
      )}
    </group>
  );
}

export function Extras3D({ design, visibleStories }: { design: Design; visibleStories: number }) {
  return (
    <group>
      {design.stories.slice(0, visibleStories).map((st, i) =>
        (st.porches ?? []).map((p) => <PorchMesh key={p.id} design={design} story={st} index={i} porch={p} />),
      )}
      {design.stories.slice(1, visibleStories).map((st, k) => (
        <OverhangColumns key={st.id} design={design} upper={st} lower={design.stories[k]!} index={k + 1} />
      ))}
      {(design.stairs ?? [])
        .filter((s) => s.from < visibleStories - 1 || s.from < 0)
        .map((s) => <StairMesh key={s.id} design={design} stair={s} />)}
      {(design.carports ?? []).map((c) => <CarportMesh key={c.id} design={design} c={c} />)}
    </group>
  );
}
