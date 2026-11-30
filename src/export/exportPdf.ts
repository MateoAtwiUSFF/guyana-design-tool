// Builds and downloads the drawing set; jsPDF loads only when asked for.
import type { Estimate } from '../estimator/estimate';
import type { Settings } from '../estimator/settings';
import type { Design } from '../model/types';

export const exportDrawingSet = async (design: Design, settings: Settings, estimate: Estimate) => {
  const { buildDrawingSet, snapshot3d } = await import('./drawingSet');
  const doc = buildDrawingSet(design, settings, estimate, snapshot3d());
  doc.save(`${design.name || 'house'} - drawing set.pdf`);
};
