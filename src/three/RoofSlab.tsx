// A roof surface with thickness: coloured top, trim-coloured soffit and fascia.
import { useMemo } from 'react';
import * as THREE from 'three';
import type { Design } from '../model/types';
import { type V3, thicken } from './roof-geometry';

const ROOF_T = 0.35; // roof thickness (shows as fascia)

const trisToGeometry = (tris: V3[][]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.computeVertexNormals();
  return g;
};

export function RoofSlab({ tris, gables, design }: { tris: V3[][]; gables: V3[][]; design: Design }) {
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

