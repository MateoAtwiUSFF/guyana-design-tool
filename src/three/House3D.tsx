// The design as 3D meshes. Plan (x, y) maps to world (x, z); y is up. Feet.
import { useMemo } from 'react';
import * as THREE from 'three';
import { FURNITURE, ROOM_TYPES } from '../model/catalog';
import { DEFAULT_COVER } from '../model/factory';
import { type ExposedRect, exposedRects, outlinePolygon, shedHighSide, storyBounds, wallLength } from '../model/geometry';
import type { Design, Opening, Story, Wall } from '../model/types';
import { type RectSide, type V3, pitchedRoof, shedRoof, thicken } from './roof-geometry';

export const SLAB_FT = 0.67; // floor system depth between stories
export const RAISED_FT = 7; // a raised Guyana house sits about this high
const EXT_T = 0.5; // exterior wall thickness on screen
const INT_T = 0.35;
const ROOF_T = 0.35; // roof thickness (shows as fascia)
const RAIL_H = 3.25;

export const storyElevation = (design: Design, i: number) =>
  (design.foundation === 'raised' ? RAISED_FT : 0.5) + i * (design.wallHeightFt + SLAB_FT);

interface Props {
  design: Design;
  /** Stories above this index are hidden (to look inside). null = show all. */
  cutaway: number | null;
  showRoof: boolean;
}

export function House3D({ design: raw, cutaway, showRoof }: Props) {
  // Floors with nothing drawn on them are ignored, as in the estimate.
  const design = useMemo(() => ({ ...raw, stories: raw.stories.filter((s) => s.walls.length) }), [raw]);
  const n = design.stories.length;
  const visible = cutaway == null ? n : Math.min(n, cutaway + 1);
  const top = design.stories[n - 1];
  const topY = storyElevation(design, n - 1) + design.wallHeightFt;
  return (
    <group>
      {design.foundation === 'raised' && <Piers design={design} />}
      {design.stories.slice(0, visible).map((s, i) => (
        <StoryMeshes key={s.id} design={design} story={s} index={i} />
      ))}
      {showRoof &&
        design.stories.slice(0, Math.min(visible, n - 1)).map((s, i) => (
          // A lower floor's own roof or deck shows unless we are looking inside that floor.
          (cutaway == null || i < cutaway) && <LowerCoverMeshes key={s.id} design={design} story={s} upper={design.stories[i + 1]!} index={i} />
        ))}
      {showRoof && cutaway == null && top && <Roof design={design} story={top} topY={topY} />}
    </group>
  );
}

function StoryMeshes({ design, story, index }: { design: Design; story: Story; index: number }) {
  const y0 = storyElevation(design, index);
  return (
    <group>
      <Floor story={story} y={y0} />
      {story.rooms.map((r) => (
        <mesh key={r.id} position={[r.x + r.w / 2, y0 + 0.02, r.y + r.h / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[r.w, r.h]} />
          <meshStandardMaterial color={ROOM_TYPES[r.type].color} roughness={0.9} />
        </mesh>
      ))}
      {story.walls.map((w) => (
        <WallMesh key={w.id} design={design} wall={w} openings={story.openings.filter((o) => o.wallId === w.id)} y0={y0} rim={index > 0} />
      ))}
      {story.furniture.map((f) => {
        const c = FURNITURE[f.kind];
        return (
          <mesh key={f.id} position={[f.x, y0 + c.h / 2, f.y]} rotation={[0, (f.rotation * Math.PI) / 180, 0]} castShadow receiveShadow>
            <boxGeometry args={[c.w, c.h, c.d]} />
            <meshStandardMaterial color={c.color} roughness={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}

function Floor({ story, y }: { story: Story; y: number }) {
  const geom = useMemo(() => {
    const poly = outlinePolygon(story);
    const b = storyBounds(story);
    if (!b) return null;
    const pts = poly ?? [
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: b.maxY },
      { x: b.minX, y: b.maxY },
    ];
    // Shape in the XY plane, then rotate so plan y → world z.
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: SLAB_FT, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [story]);
  if (!geom) return null;
  return (
    <mesh geometry={geom} position={[0, y - SLAB_FT, 0]} receiveShadow castShadow>
      <meshStandardMaterial color="#cfc8bc" roughness={0.95} />
    </mesh>
  );
}

function WallMesh({ design, wall, openings, y0, rim }: { design: Design; wall: Wall; openings: Opening[]; y0: number; rim: boolean }) {
  const L = wallLength(wall);
  const H = design.wallHeightFt;
  const t = wall.exterior ? EXT_T : INT_T;
  const angle = Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x);
  const color = wall.exterior ? design.finishes.sidingColor : '#f5f3ee';
  const trim = design.finishes.trimColor;
  // Exterior walls run past their ends by half a thickness so corners close.
  const ext = wall.exterior ? t / 2 : 0;

  // Wall pieces: [start, end, bottom, top] in wall-local feet.
  const pieces: [number, number, number, number][] = [];
  const sorted = [...openings].sort((a, b) => a.offsetFt - b.offsetFt);
  let cursor = -ext;
  for (const o of sorted) {
    const s = Math.max(cursor, o.offsetFt - o.widthFt / 2);
    const e = Math.min(L, o.offsetFt + o.widthFt / 2);
    if (s > cursor) pieces.push([cursor, s, 0, H]);
    if (o.sillFt > 0) pieces.push([s, e, 0, o.sillFt]);
    const head = o.sillFt + o.heightFt;
    if (head < H) pieces.push([s, e, head, H]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < L + ext) pieces.push([cursor, L + ext, 0, H]);
  // Upper floors: the outside wall also covers the floor edge below it.
  if (rim && wall.exterior) pieces.push([-ext, L + ext, -SLAB_FT, 0]);

  return (
    <group position={[wall.a.x, y0, wall.a.y]} rotation={[0, -angle, 0]}>
      {pieces.map(([s, e, b, tp], i) => (
        <mesh key={i} position={[(s + e) / 2, (b + tp) / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[e - s, tp - b, t]} />
          <meshStandardMaterial color={color} roughness={0.85} />
        </mesh>
      ))}
      {sorted.map((o) => (
        <group key={o.id} position={[o.offsetFt, o.sillFt + o.heightFt / 2, 0]}>
          {o.kind === 'window' ? (
            <mesh>
              <boxGeometry args={[o.widthFt, o.heightFt, 0.06]} />
              <meshPhysicalMaterial color="#9cc3dc" transparent opacity={0.45} roughness={0.05} metalness={0.1} />
            </mesh>
          ) : (
            <mesh castShadow>
              <boxGeometry args={[o.widthFt - 0.1, o.heightFt, 0.15]} />
              <meshStandardMaterial color={wall.exterior ? '#6b4a2e' : '#d9cbb5'} roughness={0.6} />
            </mesh>
          )}
          {wall.exterior &&
            [
              [0, o.heightFt / 2 + 0.12, o.widthFt + 0.5, 0.25],
              ...(o.kind === 'window' ? [[0, -o.heightFt / 2 - 0.12, o.widthFt + 0.5, 0.25]] : []),
              [-o.widthFt / 2 - 0.12, 0, 0.25, o.heightFt],
              [o.widthFt / 2 + 0.12, 0, 0.25, o.heightFt],
            ].map(([x, y, w, h], i) => (
              <mesh key={i} position={[x!, y!, 0]}>
                <boxGeometry args={[w!, h!, t + 0.12]} />
                <meshStandardMaterial color={trim} roughness={0.6} />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  );
}

const trisToGeometry = (tris: V3[][]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.computeVertexNormals();
  return g;
};

/** A roof surface with thickness: coloured top, trim-coloured soffit and fascia. */
function RoofSlab({ tris, gables, design }: { tris: V3[][]; gables: V3[][]; design: Design }) {
  const g = useMemo(() => {
    const t = thicken(tris, ROOF_T);
    return {
      top: trisToGeometry(t.top),
      under: trisToGeometry(t.under),
      edges: trisToGeometry(t.edges),
      gables: gables.length ? trisToGeometry(gables) : null,
    };
  }, [tris, gables]);
  return (
    <group>
      <mesh geometry={g.top} castShadow receiveShadow>
        <meshStandardMaterial color={design.finishes.roofColor} roughness={0.55} metalness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.under} receiveShadow>
        <meshStandardMaterial color={design.finishes.trimColor} roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.edges} castShadow>
        <meshStandardMaterial color={design.finishes.trimColor} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {g.gables && (
        <mesh geometry={g.gables} castShadow receiveShadow>
          <meshStandardMaterial color={design.finishes.sidingColor} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/** Bounds of a story's outside faces (wall lines are wall centres). */
const outerBounds = (story: Story) => {
  const b = storyBounds(story);
  if (!b) return null;
  const h = EXT_T / 2;
  return { minX: b.minX - h, minY: b.minY - h, maxX: b.maxX + h, maxY: b.maxY + h, width: b.width + EXT_T, depth: b.depth + EXT_T };
};

function Roof({ design, story, topY }: { design: Design; story: Story; topY: number }) {
  const b = outerBounds(story);
  const mesh = useMemo(
    () => (b && design.roof.type !== 'flat' ? pitchedRoof(b, design.roof, topY) : null),
    [b?.minX, b?.minY, b?.maxX, b?.maxY, design.roof, topY], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!b) return null;

  if (design.roof.type === 'flat') {
    const p = design.roof.parapetFt;
    const deck = 0.5;
    return (
      <group>
        <mesh position={[b.minX + b.width / 2, topY + deck / 2, b.minY + b.depth / 2]} castShadow receiveShadow>
          <boxGeometry args={[b.width - 0.02, deck, b.depth - 0.02]} />
          <meshStandardMaterial color={design.finishes.roofColor} roughness={0.9} />
        </mesh>
        {p > 0 &&
          story.walls
            .filter((w) => w.exterior)
            .map((w) => {
              const L = wallLength(w);
              const a = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
              // Starts a little below the wall top and is a hair thicker, so no seam shows.
              const h = deck + p + 0.1;
              return (
                <mesh key={w.id} position={[(w.a.x + w.b.x) / 2, topY - 0.1 + h / 2, (w.a.y + w.b.y) / 2]} rotation={[0, -a, 0]} castShadow>
                  <boxGeometry args={[L + EXT_T + 0.02, h, EXT_T + 0.02]} />
                  <meshStandardMaterial color={design.finishes.sidingColor} roughness={0.85} />
                </mesh>
              );
            })}
      </group>
    );
  }
  return mesh ? <RoofSlab tris={mesh.roof} gables={mesh.gables} design={design} /> : null;
}

/** Grow a rectangle by half a wall on its building-edge sides (to the outside face). */
const toOuterFace = (r: ExposedRect) => {
  const h = EXT_T / 2;
  const x0 = r.x - (r.sides.left === 'edge' ? h : 0);
  const y0 = r.y - (r.sides.top === 'edge' ? h : 0);
  const x1 = r.x + r.w + (r.sides.right === 'edge' ? h : 0);
  const y1 = r.y + r.h + (r.sides.bottom === 'edge' ? h : 0);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

function LowerCoverMeshes({ design, story, upper, index }: { design: Design; story: Story; upper: Story; index: number }) {
  const rects = useMemo(() => exposedRects(story, upper), [story, upper]);
  const cover = story.cover ?? DEFAULT_COVER;
  const wallTop = storyElevation(design, index) + design.wallHeightFt;
  if (!rects.length) return null;
  return (
    <group>
      {rects.map((r, i) => {
        const o = toOuterFace(r);
        const edgeSides = (Object.keys(r.sides) as RectSide[]).filter((k) => r.sides[k] === 'edge');
        if (cover.kind === 'deck') {
          return (
            <group key={i}>
              <mesh position={[o.x + o.w / 2, wallTop + SLAB_FT / 2, o.y + o.h / 2]} castShadow receiveShadow>
                <boxGeometry args={[o.w, SLAB_FT, o.h]} />
                <meshStandardMaterial color="#b89a74" roughness={0.85} />
              </mesh>
              <Railings rect={o} sides={edgeSides} y={wallTop + SLAB_FT} color={design.finishes.trimColor} />
            </group>
          );
        }
        const high = design.roof.type === 'flat' ? null : shedHighSide(r);
        if (!high) {
          return (
            <mesh key={i} position={[o.x + o.w / 2, wallTop + 0.25, o.y + o.h / 2]} castShadow receiveShadow>
              <boxGeometry args={[o.w, 0.5, o.h]} />
              <meshStandardMaterial color={design.finishes.roofColor} roughness={0.9} />
            </mesh>
          );
        }
        return <ShedMesh key={i} rect={o} high={high} pitch={cover.pitch} baseY={wallTop} overhang={design.roof.overhangFt} edgeSides={edgeSides} design={design} />;
      })}
    </group>
  );
}

function ShedMesh({ rect, high, pitch, baseY, overhang, edgeSides, design }: { rect: { x: number; y: number; w: number; h: number }; high: RectSide; pitch: number; baseY: number; overhang: number; edgeSides: RectSide[]; design: Design }) {
  const m = useMemo(() => shedRoof(rect, high, pitch, baseY, overhang, edgeSides), [rect.x, rect.y, rect.w, rect.h, high, pitch, baseY, overhang, edgeSides.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return <RoofSlab tris={m.roof} gables={m.gables} design={design} />;
}

function Railings({ rect, sides, y, color }: { rect: { x: number; y: number; w: number; h: number }; sides: RectSide[]; y: number; color: string }) {
  const segs: [number, number, number, number][] = sides.map((s) =>
    s === 'top' ? [rect.x, rect.y, rect.x + rect.w, rect.y]
      : s === 'bottom' ? [rect.x, rect.y + rect.h, rect.x + rect.w, rect.y + rect.h]
        : s === 'left' ? [rect.x, rect.y, rect.x, rect.y + rect.h]
          : [rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + rect.h],
  );
  return (
    <group>
      {segs.map(([x0, z0, x1, z1], i) => {
        const L = Math.hypot(x1 - x0, z1 - z0);
        const a = Math.atan2(z1 - z0, x1 - x0);
        const posts = Math.max(2, Math.round(L / 4) + 1);
        return (
          <group key={i} position={[x0, y, z0]} rotation={[0, -a, 0]}>
            <mesh position={[L / 2, RAIL_H, 0]} castShadow>
              <boxGeometry args={[L, 0.18, 0.25]} />
              <meshStandardMaterial color={color} roughness={0.6} />
            </mesh>
            <mesh position={[L / 2, RAIL_H * 0.45, 0]}>
              <boxGeometry args={[L, 0.08, 0.08]} />
              <meshStandardMaterial color={color} roughness={0.6} />
            </mesh>
            {Array.from({ length: posts }, (_, k) => (
              <mesh key={k} position={[(L * k) / (posts - 1), RAIL_H / 2, 0]} castShadow>
                <boxGeometry args={[0.18, RAIL_H, 0.18]} />
                <meshStandardMaterial color={color} roughness={0.6} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function Piers({ design }: { design: Design }) {
  const s = design.stories[0];
  const b = s && storyBounds(s);
  if (!b) return null;
  const nx = Math.max(2, Math.round(b.width / 8) + 1);
  const nz = Math.max(2, Math.round(b.depth / 8) + 1);
  const h = RAISED_FT - SLAB_FT;
  const out = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1 && (i + j) % 2) continue;
      const x = b.minX + (b.width * i) / (nx - 1);
      const z = b.minY + (b.depth * j) / (nz - 1);
      out.push(
        <mesh key={`${i}-${j}`} position={[x, h / 2, z]} castShadow>
          <boxGeometry args={[0.8, h, 0.8]} />
          <meshStandardMaterial color="#b9b4ab" roughness={0.95} />
        </mesh>,
      );
    }
  return <group>{out}</group>;
}
