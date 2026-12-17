// Concrete the user drew: columns, beams, outside slabs, and the tops of
// footings and turndowns (the rest is under the ground).
import { useMemo } from 'react';
import * as THREE from 'three';
import type { ConcreteSlab, Design, Pt } from '../model/types';

const CONCRETE = '#bdb8ae';
const BELOW = '#a39d92';

function Bar({ a, b, y0, y1, w }: { a: Pt; b: Pt; y0: number; y1: number; w: number }) {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return (
    <mesh position={[(a.x + b.x) / 2, (y0 + y1) / 2, (a.y + b.y) / 2]} rotation={[0, -ang, 0]} castShadow receiveShadow>
      <boxGeometry args={[L + w, y1 - y0, w]} />
      <meshStandardMaterial color={y1 <= 0.05 ? BELOW : CONCRETE} roughness={0.95} />
    </mesh>
  );
}

function Slab({ s }: { s: ConcreteSlab }) {
  const geom = useMemo(() => {
    const shape = new THREE.Shape(s.pts.map((p) => new THREE.Vector2(p.x, -p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: s.thicknessIn / 12, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [s.pts, s.thicknessIn]);
  return (
    <mesh geometry={geom} receiveShadow castShadow>
      <meshStandardMaterial color="#cfcac1" roughness={0.95} />
    </mesh>
  );
}

export function Concrete3D({ design }: { design: Design }) {
  const c = design.concrete;
  if (!c) return null;
  return (
    <group>
      {(c.slabs ?? []).filter((s) => s.pts.length >= 3).map((s) => <Slab key={s.id} s={s} />)}
      {(c.columns ?? []).map((col) => (
        <mesh key={col.id} position={[col.x, col.heightFt / 2, col.y]} castShadow receiveShadow>
          <boxGeometry args={[col.sizeIn / 12, col.heightFt, col.sizeIn / 12]} />
          <meshStandardMaterial color={CONCRETE} roughness={0.95} />
        </mesh>
      ))}
      {(c.beams ?? []).map((b) => <Bar key={b.id} a={b.a} b={b.b} y0={b.topFt - b.depthIn / 12} y1={b.topFt} w={b.widthIn / 12} />)}
      {/* Footings and turndowns: their tops show just above the ground. */}
      {(c.footings ?? []).map((f) => (
        <mesh key={f.id} position={[f.x, (0.04 - f.depthIn / 12) / 2, f.y]} receiveShadow>
          <boxGeometry args={[f.sizeFt, f.depthIn / 12 + 0.04, f.sizeFt]} />
          <meshStandardMaterial color={BELOW} roughness={1} />
        </mesh>
      ))}
      {(c.turndowns ?? []).map((t) => <Bar key={t.id} a={t.a} b={t.b} y0={-t.depthIn / 12} y1={0.03} w={t.widthIn / 12} />)}
    </group>
  );
}
