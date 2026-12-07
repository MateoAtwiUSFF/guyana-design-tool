// A small picture of the ground-floor plan, stored with saved and gallery
// designs so lists load fast without rendering 3D.
import { roomPolygon } from '../model/geometry';
import type { Design } from '../model/types';

const FILL: Record<string, string> = {
  bedroom: '#dbe7f3', bathroom: '#d6efea', kitchen: '#f6e7cf', living: '#f6e7cf', dining: '#f6e7cf',
  laundry: '#e6def0', garage: '#e5e5e5', other: '#eeeeee',
};

export const planThumbnail = (d: Design): string => {
  const st = d.stories[0];
  if (!st || !st.walls.length) return '';
  const pts = [
    ...st.walls.flatMap((w) => [w.a, w.b]),
    ...(st.porches ?? []).flatMap((p) => [{ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h }]),
  ];
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const pad = 3;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
  const r = (n: number) => Math.round(n * 10) / 10;
  const poly = (ps: { x: number; y: number }[]) => ps.map((p) => `${r(p.x)},${r(p.y)}`).join(' ');
  const parts = [
    `<rect x="${r(x0)}" y="${r(y0)}" width="${r(w)}" height="${r(h)}" fill="#fbf8f1"/>`,
    ...(st.porches ?? []).map((p) => `<rect x="${r(p.x)}" y="${r(p.y)}" width="${r(p.w)}" height="${r(p.h)}" fill="#e6dccb"/>`),
    ...st.rooms.map((rm) => `<polygon points="${poly(roomPolygon(rm))}" fill="${FILL[rm.type] ?? '#eee'}"/>`),
    ...st.walls.map((wl) => `<line x1="${r(wl.a.x)}" y1="${r(wl.a.y)}" x2="${r(wl.b.x)}" y2="${r(wl.b.y)}" stroke="#2c3440" stroke-width="${wl.exterior ? 0.7 : 0.4}" stroke-linecap="square"/>`),
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(x0)} ${r(y0)} ${r(w)} ${r(h)}">${parts.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
