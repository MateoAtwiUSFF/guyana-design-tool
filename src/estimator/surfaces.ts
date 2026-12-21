// Surface takeoff: measures every floor, wall face and ceiling, room by
// room, and every outside wall, then prices each surface with the material
// chosen for it (room choice → house choice → trim level default).
import { footprintArea, openingsOnWall, pointAlong, pointInPolygon, roomArea, roomPerimeter, roomPolygon, wallHeightOf, wallLength } from '../model/geometry';
import type { Design, Pt, Room, Story } from '../model/types';
import { type CatalogItem, buyFor } from './catalog';
import { type Money, usd } from './money';
import type { Settings } from './settings';
import { roomItem, sidingItem, slotItem } from './specs';
import { doorStyle } from '../model/door-styles';

export interface BuyInfo {
  item: string;
  qty: number;
  unit: string;
  unitPriceUsd: Money;
}

export interface SurfaceLine {
  id: string;
  label: string;
  qty: number;
  unit: string;
  materialUsd: Money;
  laborUsd: Money;
  explain: string;
  buy: BuyInfo;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Accumulates measured amounts per catalog item, remembering where they came from. */
class Tally {
  private map = new Map<string, { item: CatalogItem; measured: number; where: string[] }>();
  add(item: CatalogItem | undefined, measured: number, where: string) {
    if (!item || measured <= 0.01) return;
    const t = this.map.get(item.id) ?? { item, measured: 0, where: [] };
    t.measured += measured;
    if (!t.where.includes(where)) t.where.push(where);
    this.map.set(item.id, t);
  }
  lines(prefix: string, idPrefix: string, explain: (where: string[]) => string): SurfaceLine[] {
    return [...this.map.values()].map(({ item, measured, where }) => {
      const b = buyFor(item, measured);
      const unit = item.measure === 'each' ? 'each' : item.measure === 'lft' ? 'lft' : 'sq ft';
      return {
        id: `${idPrefix}-${item.id}`,
        label: `${prefix}: ${item.name}`,
        qty: r1(measured),
        unit,
        materialUsd: usd(b.material),
        laborUsd: usd(b.labor),
        explain: explain(where),
        buy: { item: item.name, qty: b.qty, unit: item.unit, unitPriceUsd: usd(item.materialUsd) },
      };
    });
  }
}

const roomAt = (rooms: Room[], p: Pt) => rooms.find((r) => pointInPolygon(p, roomPolygon(r)));

const list = (where: string[]) => (where.length > 4 ? `${where.slice(0, 4).join(', ')} and ${where.length - 4} more` : where.join(', '));

export interface SurfaceExtras {
  /** Gable triangles or parapets added to the outside-wall area (default siding). */
  extraSidingSqft: number;
  /** Top-floor ceiling area for insulation. */
  topCeilingSqft: number;
}

export const surfaceLines = (settings: Settings, design: Design, stories: Story[], extras: SurfaceExtras) => {
  const H = design.wallHeightFt;
  const floors = new Tally(), walls = new Tally(), ceilings = new Tally(), siding = new Tally();
  let extNet = 0, intDoors = 0, kitchens = 0, bathrooms = 0;

  stories.forEach((st, si) => {
    const floorName = stories.length > 1 ? ` (floor ${si + 1})` : '';
    const rooms = st.rooms;
    // Openings come off the wall faces of the rooms on each side.
    const openingArea = new Map<string, number>();
    let totalFaces = 0;
    for (const w of st.walls) {
      const L = wallLength(w);
      const ops = openingsOnWall(st, w.id);
      const open = ops.reduce((s, o) => s + o.widthFt * o.heightFt, 0);
      const Hw = wallHeightOf(w, H);
      totalFaces += w.exterior ? L * H - open : 2 * (L * Hw - open);
      if (w.exterior) {
        const net = Math.max(0, L * H - open);
        extNet += net;
        siding.add(sidingItem(settings, design, w), net, w.siding ? 'chosen walls' : 'outside walls');
      }
      const ux = (w.b.x - w.a.x) / (L || 1), uy = (w.b.y - w.a.y) / (L || 1);
      if (Hw < H) {
        // A knee wall's missing upper part comes off the rooms on each side, like an opening.
        const c = pointAlong(w, L / 2);
        for (const sgn of [1, -1]) {
          const r = roomAt(rooms, { x: c.x - uy * 0.6 * sgn, y: c.y + ux * 0.6 * sgn });
          if (r) openingArea.set(r.id, (openingArea.get(r.id) ?? 0) + L * (H - Hw));
        }
      }
      for (const o of ops) {
        if (o.kind === 'door' && !w.exterior) intDoors += doorStyle(o.style).slabs;
        const c = pointAlong(w, o.offsetFt);
        for (const sgn of [1, -1]) {
          const r = roomAt(rooms, { x: c.x - uy * 0.6 * sgn, y: c.y + ux * 0.6 * sgn });
          if (r) openingArea.set(r.id, (openingArea.get(r.id) ?? 0) + o.widthFt * o.heightFt);
        }
      }
    }
    let roomFloor = 0, roomFaces = 0;
    for (const r of rooms) {
      const A = roomArea(r);
      const faces = Math.max(0, roomPerimeter(r) * H - (openingArea.get(r.id) ?? 0));
      roomFloor += A;
      roomFaces += faces;
      const where = r.name + floorName;
      floors.add(roomItem(settings, design, r, 'flooring'), A, where);
      walls.add(roomItem(settings, design, r, 'wallFinish'), faces, where);
      ceilings.add(roomItem(settings, design, r, 'ceiling'), A, where);
      if (r.type === 'kitchen') kitchens++;
      if (r.type === 'bathroom') bathrooms++;
    }
    // Halls, passages and anything not inside a marked room.
    const restFloor = Math.max(0, footprintArea(st) - roomFloor);
    const restFaces = Math.max(0, totalFaces - roomFaces);
    floors.add(slotItem(settings, design, 'flooring'), restFloor, `halls and other areas${floorName}`);
    walls.add(slotItem(settings, design, 'wallFinish'), restFaces, `halls and other areas${floorName}`);
    ceilings.add(slotItem(settings, design, 'ceiling'), restFloor, `halls and other areas${floorName}`);
  });

  siding.add(sidingItem(settings, design), extras.extraSidingSqft, 'gable ends / parapets');
  const insulation = new Tally();
  insulation.add(slotItem(settings, design, 'insulation'), extNet + extras.topCeilingSqft, 'outside walls and top ceiling');
  const doors = new Tally();
  doors.add(slotItem(settings, design, 'interiorDoor'), intDoors, 'inside doors');
  const kit = new Tally();
  kit.add(slotItem(settings, design, 'kitchen'), kitchens, 'kitchens');
  const bath = new Tally();
  bath.add(slotItem(settings, design, 'bathroom'), bathrooms, 'bathrooms');

  return [
    ...siding.lines('Outside walls', 'siding', (w) => `Outside face of the walls, less windows and doors: ${list(w)}.`),
    ...floors.lines('Floors', 'floor', (w) => `${list(w)}.`),
    ...walls.lines('Inside walls', 'walls', (w) => `Wall faces, less doors and windows: ${list(w)}.`),
    ...ceilings.lines('Ceilings', 'ceiling', (w) => `${list(w)}.`),
    ...insulation.lines('Insulation', 'insulation', () => 'Outside walls and the top ceiling. Keeps heat out and quiets rain on the roof.'),
    ...doors.lines('Inside doors', 'int-doors', () => 'Doors in inside walls, with hardware.'),
    ...kit.lines('Kitchen', 'kitchen', () => 'Cupboards, countertop and sink for each kitchen.'),
    ...bath.lines('Bathroom', 'bath', () => 'Fixtures for each bathroom.'),
  ];
};
