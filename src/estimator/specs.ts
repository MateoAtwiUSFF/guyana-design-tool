// Which material goes on which surface: a room's own choice (advanced), else
// the house-wide choice (advanced), else the trim level's default.
import type { Design, Room, Wall } from '../model/types';
import { type CatalogCategory, type CatalogItem, SLOT_CATEGORY, type SpecSlot, type TrimTier } from './catalog';
import type { Settings } from './settings';

export const DEFAULT_TRIM: TrimTier = 'comfortable';

export const allItems = (settings: Settings, design?: Design): CatalogItem[] => [
  ...settings.catalog,
  ...(design?.customMaterials ?? []),
];

export const itemsOf = (settings: Settings, design: Design | undefined, category: CatalogCategory): CatalogItem[] =>
  allItems(settings, design).filter((i) => i.category === category);

export const findItem = (settings: Settings, design: Design | undefined, id: string | undefined): CatalogItem | undefined =>
  id ? allItems(settings, design).find((i) => i.id === id) : undefined;

export const trimOf = (design: Design): TrimTier => design.specs?.trim ?? DEFAULT_TRIM;

/** The material for a house-wide surface slot. */
export const slotItem = (settings: Settings, design: Design, slot: SpecSlot): CatalogItem | undefined =>
  findItem(settings, design, design.specs?.[slot]) ??
  findItem(settings, design, settings.trimTiers[trimOf(design)]?.[slot]) ??
  itemsOf(settings, design, SLOT_CATEGORY[slot])[0];

export const isWetRoom = (r: Pick<Room, 'type'>) => r.type === 'bathroom' || r.type === 'kitchen' || r.type === 'laundry';

export const roomItem = (settings: Settings, design: Design, room: Room, surface: 'flooring' | 'wallFinish' | 'ceiling') => {
  const own = findItem(settings, design, room.finishes?.[surface]);
  if (own) return own;
  if (surface === 'ceiling') return slotItem(settings, design, 'ceiling');
  const wet = isWetRoom(room);
  return slotItem(settings, design, surface === 'flooring' ? (wet ? 'wetFlooring' : 'flooring') : wet ? 'wetWallFinish' : 'wallFinish');
};

export const sidingItem = (settings: Settings, design: Design, wall?: Wall) =>
  findItem(settings, design, wall?.siding) ?? findItem(settings, design, design.finishes.siding) ?? itemsOf(settings, design, 'siding')[0];

export const roofingItem = (settings: Settings, design: Design) =>
  findItem(settings, design, design.finishes.roofing) ?? itemsOf(settings, design, 'roofing')[0];
