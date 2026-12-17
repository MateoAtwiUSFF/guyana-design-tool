// The framing view: every steel member as a slim box, drawn with one
// instanced mesh per kind so a whole house stays fast.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { framingMembers, type Member, type MemberKind } from '../model/framing';
import type { Design } from '../model/types';

const COLORS: Record<MemberKind, string> = {
  track: '#8fa3b5',
  stud: '#b9c6d2',
  header: '#7f93a6',
  joist: '#a7b6c4',
  truss: '#c8d2dc',
};

function Members({ list, color }: { list: Member[]; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), x = new THREE.Vector3(1, 0, 0);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3();
    list.forEach((mem, i) => {
      a.set(...mem.a); b.set(...mem.b);
      d.subVectors(b, a);
      const len = d.length() || 0.01;
      q.setFromUnitVectors(x, d.normalize());
      s.set(len, mem.width, mem.depth);
      m.compose(a.clone().add(b).multiplyScalar(0.5), q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [list]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length]} castShadow receiveShadow key={list.length}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} metalness={0.55} roughness={0.35} />
    </instancedMesh>
  );
}

export function Framing3D({ design }: { design: Design }) {
  const byKind = useMemo(() => {
    const all = framingMembers(design);
    const out = {} as Record<MemberKind, Member[]>;
    for (const k of Object.keys(COLORS) as MemberKind[]) out[k] = all.filter((m) => m.kind === k);
    return out;
  }, [design]);
  return (
    <group>
      {(Object.keys(byKind) as MemberKind[]).map((k) => byKind[k].length > 0 && <Members key={k} list={byKind[k]} color={COLORS[k]} />)}
    </group>
  );
}
