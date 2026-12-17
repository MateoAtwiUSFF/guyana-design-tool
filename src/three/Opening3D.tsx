// The inside of a window or door opening, by style. Drawn in the wall's local
// frame, centred on the opening: x along the wall, y up, z through the wall.
// `out` is +1 or -1: the side of the wall that faces outside.
import { useMemo } from 'react';
import { ExtrudeGeometry, Shape } from 'three';
import { archRiseFt } from '../model/door-styles';
import type { Opening } from '../model/types';

const GLASS = <meshPhysicalMaterial color="#9cc3dc" transparent opacity={0.45} roughness={0.05} metalness={0.1} />;

function Bar({ x = 0, y = 0, z = 0, w, h, d = 0.1, color, rx = 0, rz = 0 }: { x?: number; y?: number; z?: number; w: number; h: number; d?: number; color: string; rx?: number; rz?: number }) {
  return (
    <mesh position={[x, y, z]} rotation={[rx, 0, rz]} castShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
}

/** The wall above an arched opening's curve: fills the top corners of the rectangular hole. */
function ArchSpandrel({ w, h, t, color }: { w: number; h: number; t: number; color: string }) {
  const geo = useMemo(() => {
    const half = w / 2, top = h / 2, rise = archRiseFt(w, h);
    const R = (half * half + rise * rise) / (2 * rise), cy = top - R;
    const a1 = Math.atan2(top - rise - cy, half), a2 = Math.PI - a1;
    const sh = new Shape();
    sh.moveTo(half, top - rise);
    sh.lineTo(half, top);
    sh.lineTo(-half, top);
    sh.lineTo(-half, top - rise);
    sh.absarc(0, cy, R, a2, a1, true);
    const g = new ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 24 });
    g.translate(0, 0, -t / 2);
    return g;
  }, [w, h, t]);
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

/** Painted trim around an open doorway, on both faces of the wall. */
function Casing({ w, h, t, head, color }: { w: number; h: number; t: number; head: boolean; color: string }) {
  return (
    <>
      <Bar x={-w / 2 - 0.1} w={0.22} h={h} d={t + 0.08} color={color} />
      <Bar x={w / 2 + 0.1} w={0.22} h={h} d={t + 0.08} color={color} />
      {head && <Bar y={h / 2 + 0.1} w={w + 0.42} h={0.22} d={t + 0.08} color={color} />}
    </>
  );
}

export function OpeningFill({ o, exterior, t, out, trim, fretwork, wallColor = '#f2efe9' }: { o: Opening; exterior: boolean; t: number; out: number; trim: string; fretwork: boolean; wallColor?: string }) {
  const w = o.widthFt, h = o.heightFt;
  const frame = exterior ? '#3b3f44' : '#d9d4cb';
  const face = out * (t / 2);

  if (o.kind === 'door') {
    const style = o.style ?? 'single';
    const leaf = exterior ? '#6b4a2e' : '#d9cbb5';
    // +z is the side a door swings or hangs to (the plan's left of the wall), unless flipped.
    const side = o.swingFlip ? -1 : 1;
    const dir = o.hingeFlip ? -1 : 1;
    const casing = exterior ? null : <Casing w={w} h={h} t={t} head={style !== 'arched'} color="#f6f3ee" />;
    if (style === 'cased') return <group>{casing}</group>;
    if (style === 'arched') return <group><ArchSpandrel w={w} h={h} t={t} color={wallColor} />{casing}</group>;
    if (style === 'pocket') {
      // Slid into the wall: only the pull edge shows at one jamb.
      return <group><Bar x={-dir * (w / 2 - 0.15)} w={0.3} h={h - 0.05} d={0.13} color={leaf} />{casing}</group>;
    }
    if (style === 'barn') {
      // Slid open beside the doorway on the wall face, hanging from a track.
      const z = side * (t / 2 + 0.12);
      return (
        <group>
          <Bar x={dir * w} y={0.1} z={z} w={w + 0.3} h={h + 0.2} d={0.14} color={exterior ? '#6b4a2e' : '#9a7650'} />
          {[-1, 1].map((k) => <Bar key={k} x={dir * w} y={0.1} z={z + side * 0.08} w={0.12} h={h} d={0.03} color="#7d5c3c" rz={k * 0.62} />)}
          <Bar x={dir * w / 2} y={h / 2 + 0.32} z={z} w={2 * w + 0.6} h={0.08} d={0.06} color="#2f3134" />
          {casing}
        </group>
      );
    }
    if (style === 'bifold') {
      // Panels folded in pairs, half open, into the room.
      const vees: [number, 1 | -1, number][] = w > 3.5 ? [[-w / 2, 1, w / 2], [w / 2, -1, w / 2]] : [[dir > 0 ? -w / 2 : w / 2, dir > 0 ? 1 : -1, w]];
      const th = 0.9;
      return (
        <group>
          {vees.flatMap(([jamb, d, span], vi) => {
            const p = span / 2;
            const apexX = jamb + d * p * Math.cos(th), apexZ = side * p * Math.sin(th);
            const seg = (x0: number, z0: number, x1: number, z1: number, k: string) => (
              <mesh key={k} position={[(x0 + x1) / 2, 0, (z0 + z1) / 2]} rotation={[0, Math.atan2(-(z1 - z0), x1 - x0), 0]} castShadow>
                <boxGeometry args={[p, h - 0.05, 0.1]} />
                <meshStandardMaterial color={leaf} roughness={0.6} />
              </mesh>
            );
            return [seg(jamb, 0, apexX, apexZ, `${vi}a`), seg(apexX, apexZ, jamb + d * 2 * p * Math.cos(th), 0, `${vi}b`)];
          })}
          {casing}
        </group>
      );
    }
    return (
      <group>
        {style === 'sliding' ? (
          <>
            <mesh>
              <boxGeometry args={[w, h, 0.06]} />
              {GLASS}
            </mesh>
            <Bar w={0.12} h={h} color={frame} />
            <Bar y={h / 2 - 0.05} w={w} h={0.1} color={frame} />
          </>
        ) : style === 'double' || style === 'french' ? (
          [-1, 1].map((sg) => (
            <group key={sg} position={[(sg * w) / 4, 0, 0]}>
              {style === 'french' ? (
                <>
                  {/* Frame round a tall glass panel, with glazing bars. */}
                  <Bar x={-(w / 4 - 0.12)} w={0.2} h={h} d={0.15} color={leaf} />
                  <Bar x={w / 4 - 0.12} w={0.2} h={h} d={0.15} color={leaf} />
                  <Bar y={h / 2 - 0.15} w={w / 2 - 0.08} h={0.3} d={0.15} color={leaf} />
                  <Bar y={-h / 2 + 0.4} w={w / 2 - 0.08} h={0.8} d={0.15} color={leaf} />
                  <mesh position={[0, 0.25, 0]}><boxGeometry args={[w / 2 - 0.4, h - 1.2, 0.04]} />{GLASS}</mesh>
                  {[-0.25, 0.25].map((f) => <Bar key={f} y={0.25 + f * (h - 1.2)} w={w / 2 - 0.4} h={0.05} d={0.07} color={leaf} />)}
                  <Bar y={0.25} w={0.05} h={h - 1.2} d={0.07} color={leaf} />
                </>
              ) : (
                <>
                  <Bar w={w / 2 - 0.08} h={h} d={0.15} color={leaf} />
                  <mesh position={[0, h * 0.18, out * 0.08]}>
                    <boxGeometry args={[w / 2 - 0.6, h * 0.45, 0.04]} />
                    {GLASS}
                  </mesh>
                </>
              )}
            </group>
          ))
        ) : (
          <>
            <Bar w={w - 0.1} h={h} d={0.15} color={leaf} />
            {[0.22, -0.22].map((f) => <Bar key={f} y={h * f} z={out * 0.08} w={w - 0.7} h={h * 0.32} d={0.03} color={exterior ? '#5a3d25' : '#cdbfa8'} />)}
          </>
        )}
        {exterior && fretwork && (
          // Fretwork transom panel over the door.
          <group position={[0, h / 2 + 0.55, face + out * 0.06]}>
            <Bar w={w + 0.4} h={0.08} d={0.06} color={trim} y={0.35} />
            <Bar w={w + 0.4} h={0.08} d={0.06} color={trim} y={-0.35} />
            {Array.from({ length: Math.max(3, Math.round(w / 0.5)) }, (_, k) => k).map((k, _i, arr) => (
              <Bar key={k} x={-w / 2 + ((k + 0.5) * w) / arr.length} w={0.3} h={0.3} d={0.05} color={trim} rz={Math.PI / 4} />
            ))}
          </group>
        )}
      </group>
    );
  }

  const style = o.style ?? 'sliding';
  if (style === 'jalousie') {
    const n = Math.max(3, Math.round(h / 0.33));
    return (
      <group>
        {Array.from({ length: n }, (_, k) => (
          <mesh key={k} position={[0, -h / 2 + ((k + 0.5) * h) / n, 0]} rotation={[out * 0.45, 0, 0]}>
            <boxGeometry args={[w - 0.1, h / n + 0.04, 0.03]} />
            {GLASS}
          </mesh>
        ))}
        <Bar x={-w / 2 + 0.05} w={0.08} h={h} color={frame} />
        <Bar x={w / 2 - 0.05} w={0.08} h={h} color={frame} />
      </group>
    );
  }

  const glass = (
    <mesh>
      <boxGeometry args={[w, h, 0.06]} />
      {GLASS}
    </mesh>
  );
  if (style === 'fixed') return glass;
  if (style === 'casement') {
    return (
      <group>
        {glass}
        <Bar w={0.1} h={h} color={frame} />
        <Bar y={h / 6} w={w} h={0.08} color={frame} />
        <Bar y={-h / 6} w={w} h={0.08} color={frame} />
      </group>
    );
  }
  if (style === 'demerara') {
    // The Demerara window: a sloping louvred hood hinged at the top, side
    // cheeks, and a sill on two brackets, over a multi-pane sash.
    const L = h * 0.8;
    const tilt = 0.45; // radians out from vertical
    const topY = h / 2 + 0.15;
    const cy = topY - (L / 2) * Math.cos(tilt);
    const cz = face + out * ((L / 2) * Math.sin(tilt) + 0.05);
    const slats = Math.max(5, Math.round(L / 0.3));
    return (
      <group>
        {glass}
        <Bar w={0.08} h={h} color={trim} />
        {[-1, 0, 1].map((k) => <Bar key={k} y={(k * h) / 4} w={w} h={0.06} color={trim} />)}
        <group position={[0, cy, cz]} rotation={[out * tilt, 0, 0]}>
          <Bar w={w + 0.4} h={L} d={0.06} color={trim} />
          {Array.from({ length: slats }, (_, k) => (
            <Bar key={k} y={-L / 2 + ((k + 0.5) * L) / slats} z={out * 0.06} w={w + 0.3} h={0.07} d={0.08} color={trim} rx={out * -0.5} />
          ))}
        </group>
        {[-1, 1].map((sg) => (
          <group key={sg} position={[(sg * (w + 0.4)) / 2, cy, face + out * ((L / 2) * Math.sin(tilt) * 0.5)]} rotation={[out * tilt * 0.5, 0, 0]}>
            <Bar w={0.06} h={L * 0.9} d={(L * Math.sin(tilt)) / 1.2} color={trim} />
          </group>
        ))}
        <Bar y={-h / 2 - 0.1} z={face + out * 0.35} w={w + 0.6} h={0.12} d={0.7} color={trim} />
        {[-1, 1].map((sg) => (
          <Bar key={sg} x={(sg * w) / 3} y={-h / 2 - 0.5} z={face + out * 0.3} w={0.12} h={0.7} d={0.12} color={trim} rx={out * 0.6} />
        ))}
      </group>
    );
  }
  // sliding
  return (
    <group>
      {glass}
      <Bar w={0.12} h={h} color={frame} />
    </group>
  );
}
