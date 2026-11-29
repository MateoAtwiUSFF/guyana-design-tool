// The inside of a window or door opening, by style. Drawn in the wall's local
// frame, centred on the opening: x along the wall, y up, z through the wall.
// `out` is +1 or -1: the side of the wall that faces outside.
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

export function OpeningFill({ o, exterior, t, out, trim, fretwork }: { o: Opening; exterior: boolean; t: number; out: number; trim: string; fretwork: boolean }) {
  const w = o.widthFt, h = o.heightFt;
  const frame = exterior ? '#3b3f44' : '#d9d4cb';
  const face = out * (t / 2);

  if (o.kind === 'door') {
    const style = o.style ?? 'single';
    const leaf = exterior ? '#6b4a2e' : '#d9cbb5';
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
        ) : style === 'double' ? (
          [-1, 1].map((sg) => (
            <group key={sg} position={[(sg * w) / 4, 0, 0]}>
              <Bar w={w / 2 - 0.08} h={h} d={0.15} color={leaf} />
              <mesh position={[0, h * 0.18, out * 0.08]}>
                <boxGeometry args={[w / 2 - 0.6, h * 0.45, 0.04]} />
                {GLASS}
              </mesh>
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
