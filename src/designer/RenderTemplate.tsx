// /render/:id shows one starting design in 3D with no buttons. Used by
// scripts/render-thumbnails.cjs to make the start-screen pictures.
import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { View3D } from '../three/View3D';
import { TEMPLATES } from '../templates/catalog';

export function RenderTemplate() {
  const { id } = useParams();
  const design = useMemo(() => TEMPLATES.find((t) => t.id === id)?.build(), [id]);
  if (!design) return <div>Unknown design</div>;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <View3D design={design} bare />
    </div>
  );
}
