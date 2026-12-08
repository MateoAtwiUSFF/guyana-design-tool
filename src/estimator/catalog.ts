// The price database: every material the takeoff can put on a surface.
// Admin-editable. Prices in USD; clients see GYD.
//
// A catalog item is measured in `measure` units (sq ft, linear ft or each)
// and bought in `unit`s that each cover `coverage` measure units. So:
//   buy qty   = ceil(measured × (1 + waste) ÷ coverage)
//   material  = buy qty × materialUsd
//   labour    = measured × laborUsd

export type CatalogCategory =
  | 'flooring'
  | 'wall-finish'
  | 'ceiling'
  | 'siding'
  | 'roofing'
  | 'insulation'
  | 'interior-door'
  | 'kitchen'
  | 'bathroom'
  | 'other';

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  flooring: 'Flooring',
  'wall-finish': 'Inside wall finish',
  ceiling: 'Ceiling',
  siding: 'Outside walls',
  roofing: 'Roofing',
  insulation: 'Insulation',
  'interior-door': 'Inside doors',
  kitchen: 'Kitchen package',
  bathroom: 'Bathroom package',
  other: 'Other',
};

export type Measure = 'sqft' | 'lft' | 'each';

export interface CatalogItem {
  id: string;
  name: string;
  category: CatalogCategory;
  measure: Measure;
  /** What you buy, e.g. "sq ft", "sheet", "box", "each". */
  unit: string;
  /** Measure units one purchase unit covers (1 when priced per sq ft / each). */
  coverage: number;
  /** Material price per purchase unit, USD. */
  materialUsd: number;
  /** Labour per measure unit, USD. */
  laborUsd: number;
  /** Cutting and breakage allowance (0..1). */
  wastePct: number;
  /** Shown to clients to explain the option. */
  note: string;
  /** Default colour for outside finishes. */
  color?: string;
}

export type TrimTier = 'pleasant' | 'comfortable' | 'extensive';
export const TRIM_TIERS: TrimTier[] = ['pleasant', 'comfortable', 'extensive'];

/** The surfaces a trim level fills, and what each defaults to. */
export interface TrimPackage {
  label: string;
  description: string;
  flooring: string;
  wetFlooring: string;
  wallFinish: string;
  wetWallFinish: string;
  ceiling: string;
  interiorDoor: string;
  kitchen: string;
  bathroom: string;
  insulation: string;
  /** Multiplies the electrical and plumbing allowances (more outlets, fixtures). */
  servicesFactor: number;
  /** Multiplies the water tank/pump and septic allowances. */
  utilitiesFactor: number;
  /**
   * Multiplies labour on the foundation, finishes and services (not the steel
   * framing, which keeps its own labour rule): local crews vs. a full contractor.
   */
  laborFactor: number;
  /** Builder overhead and profit, added on top of everything else (0..1). */
  overheadPct: number;
}

/** Tier fields that are numbers, not catalog choices. */
export type TierNumber = 'servicesFactor' | 'utilitiesFactor' | 'laborFactor' | 'overheadPct';

export type SpecSlot = Exclude<keyof TrimPackage, 'label' | 'description' | TierNumber>;

export const SLOT_LABELS: Record<SpecSlot, string> = {
  flooring: 'Floors (dry rooms)',
  wetFlooring: 'Floors (kitchen, bath, laundry)',
  wallFinish: 'Inside walls (dry rooms)',
  wetWallFinish: 'Inside walls (kitchen, bath, laundry)',
  ceiling: 'Ceilings',
  interiorDoor: 'Inside doors',
  kitchen: 'Kitchen',
  bathroom: 'Each bathroom',
  insulation: 'Insulation',
};

export const SLOT_CATEGORY: Record<SpecSlot, CatalogCategory> = {
  flooring: 'flooring',
  wetFlooring: 'flooring',
  wallFinish: 'wall-finish',
  wetWallFinish: 'wall-finish',
  ceiling: 'ceiling',
  interiorDoor: 'interior-door',
  kitchen: 'kitchen',
  bathroom: 'bathroom',
  insulation: 'insulation',
};

const sq = (id: string, name: string, category: CatalogCategory, materialUsd: number, laborUsd: number, note: string, extra: Partial<CatalogItem> = {}): CatalogItem => ({
  id, name, category, measure: 'sqft', unit: 'sq ft', coverage: 1, materialUsd, laborUsd, wastePct: 0.08, note, ...extra,
});
const each = (id: string, name: string, category: CatalogCategory, materialUsd: number, laborUsd: number, note: string): CatalogItem => ({
  id, name, category, measure: 'each', unit: 'each', coverage: 1, materialUsd, laborUsd, wastePct: 0, note,
});

/**
 * Starting prices. Siding, roofing and the "comfortable" interior match the
 * earlier Guyana research (docs/cost-research.md); the other tiers are
 * placeholders scaled from them. Set real supplier prices on the admin page.
 */
export const DEFAULT_CATALOG: CatalogItem[] = [
  // Outside walls
  sq('cement-board', 'Fibre cement board', 'siding', 1.5, 1.5, 'Cement sheets screwed to the studs. Does not rot, burn or feed termites.', { color: '#e8e2d4', wastePct: 0.1 }),
  sq('hardie-plank', 'Hardie plank (lap siding)', 'siding', 2.5, 2.5, 'Fibre cement boards that overlap like timber siding.', { color: '#f2efe6', wastePct: 0.1 }),
  sq('plywood', 'Plywood', 'siding', 1.3, 1, 'Low cost, but needs paint and upkeep in the tropics.', { color: '#c9a37a', wastePct: 0.1 }),
  sq('stucco', 'Plaster over cement board', 'siding', 2.2, 2.5, 'Looks like a concrete house; cement board with a plaster finish.', { color: '#efe9dc', wastePct: 0.1 }),
  sq('vinyl', 'Vinyl siding', 'siding', 2.8, 2, 'Colour goes all the way through, so it never needs painting.', { color: '#dfe6ea', wastePct: 0.1 }),
  // Roofing
  sq('zinc', 'Corrugated zinc / galvalume', 'roofing', 2.2, 1.5, 'The common Guyana roof. Light, fast, and sheds heavy rain.', { color: '#9aa3a8', wastePct: 0.1 }),
  sq('metal-panel', 'Painted metal panels', 'roofing', 3, 1.5, 'Coloured, ribbed steel panels; longer life than plain zinc.', { color: '#8b2e2a', wastePct: 0.1 }),
  sq('tile-look', 'Stone-coated tile-look steel', 'roofing', 4.5, 2, 'Steel sheets pressed and stone-coated to look like clay tile. Popular on new Guyanese homes.', { color: '#7a3b2c', wastePct: 0.1 }),
  sq('shingle', 'Asphalt shingles', 'roofing', 3.5, 2.5, 'Needs plywood decking under it.', { color: '#4a4a4a', wastePct: 0.1 }),
  sq('membrane', 'Flat roof membrane', 'roofing', 3.5, 2, 'Waterproof sheet for flat roofs.', { color: '#bfbfbf', wastePct: 0.1 }),
  // Flooring
  sq('ceramic-16', 'Ceramic tile 16 × 16 in', 'flooring', 1.8, 3.5, 'Hard-wearing, easy to clean, cool underfoot.', { wastePct: 0.1 }),
  sq('porcelain-24', 'Porcelain tile 24 × 24 in', 'flooring', 2.5, 4, 'Large, dense tiles with fewer grout lines.', { wastePct: 0.1 }),
  sq('wood-look-porcelain', 'Wood-look porcelain plank', 'flooring', 3.8, 4.2, 'The look of greenheart floors without the termites.', { wastePct: 0.12 }),
  sq('marble-look-porcelain', 'Marble-look porcelain 32 × 32 in', 'flooring', 5, 4.5, 'Polished, high-end finish for showpiece rooms and bathrooms.', { wastePct: 0.12 }),
  sq('vinyl-plank', 'Luxury vinyl plank', 'flooring', 2.6, 1.5, 'Waterproof, warm and quiet; fast to install.', { wastePct: 0.08 }),
  // Inside walls (board + finish, per sq ft of wall face)
  sq('gypsum-paint', 'Gypsum board + emulsion paint', 'wall-finish', 1.05, 2.5, 'Smooth painted walls.'),
  sq('gypsum-premium-paint', 'Gypsum board, level-5 finish + premium paint', 'wall-finish', 1.4, 3, 'Extra-smooth walls with washable premium paint.'),
  sq('mr-board-paint', 'Moisture-resistant board + paint', 'wall-finish', 1.3, 2.6, 'Damp-resistant board for kitchens and laundry.'),
  sq('mr-board-tile', 'Moisture-resistant board + wall tile to 4 ft', 'wall-finish', 2.4, 3.6, 'Tile where water splashes, paint above.'),
  sq('porcelain-wall', 'Cement board + porcelain wall tile, full height', 'wall-finish', 4.5, 5.5, 'Tiled floor to ceiling: the premium bathroom look.', { wastePct: 0.12 }),
  sq('feature-panel', 'Wood-look feature panelling', 'wall-finish', 4, 3, 'Slatted or panelled feature wall.'),
  // Ceilings
  sq('pvc-ceiling', 'PVC tongue-and-groove ceiling', 'ceiling', 1.2, 1, 'Moisture-proof and termite-proof; the common Guyanese ceiling.'),
  sq('gypsum-ceiling', 'Gypsum ceiling, painted', 'ceiling', 1, 1.8, 'Smooth, seamless painted ceiling.'),
  sq('gypsum-coved', 'Gypsum ceiling with cove cornice', 'ceiling', 1.4, 2.4, 'Painted ceiling with a decorative curved edge.'),
  // Insulation
  sq('mineral-wool', 'Mineral wool batts', 'insulation', 1, 0.6, 'Keeps heat out and quiets rain on the roof.', { wastePct: 0.05 }),
  // Inside doors
  each('door-hollow', 'Hollow-core door', 'interior-door', 140, 90, 'Light, low-cost inside door.'),
  each('door-solid', 'Solid-core door', 'interior-door', 260, 100, 'Heavier, quieter, feels solid.'),
  each('door-premium', 'Solid hardwood-look door, premium hardware', 'interior-door', 420, 120, 'Statement doors with lever handles.'),
  // Kitchens (one per kitchen)
  each('kitchen-basic', 'PVC cupboards, laminate top', 'kitchen', 1600, 400, 'Termite-proof cupboards with a laminate countertop and single sink.'),
  each('kitchen-standard', 'Plywood cupboards, granite top', 'kitchen', 3500, 800, 'Granite countertop, double sink, more storage.'),
  each('kitchen-premium', 'Quartz top, island, soft-close', 'kitchen', 11000, 2500, 'Quartz countertops, an island and soft-close drawers.'),
  // Bathrooms (one per bathroom)
  each('bath-basic', 'Basic fixtures', 'bathroom', 650, 300, 'Toilet, basin and shower.'),
  each('bath-standard', 'Standard fixtures + vanity', 'bathroom', 1200, 500, 'Vanity cabinet, mixer taps and a glass shower screen.'),
  each('bath-premium', 'Premium fixtures', 'bathroom', 3000, 1400, 'Wall-hung toilet, double vanity, rain shower.'),
];

export const DEFAULT_TRIM_TIERS: Record<TrimTier, TrimPackage> = {
  pleasant: {
    label: 'Good',
    description: 'Neat and practical: ceramic tile, PVC ceilings, painted walls, termite-proof cupboards.',
    flooring: 'ceramic-16', wetFlooring: 'ceramic-16', wallFinish: 'gypsum-paint', wetWallFinish: 'mr-board-paint',
    ceiling: 'pvc-ceiling', interiorDoor: 'door-hollow', kitchen: 'kitchen-basic', bathroom: 'bath-basic',
    insulation: 'mineral-wool', servicesFactor: 1, utilitiesFactor: 1, laborFactor: 0.4, overheadPct: 0,
  },
  comfortable: {
    label: 'Better',
    description: 'A step up: porcelain floors, gypsum ceilings, tiled wet areas, granite kitchen.',
    flooring: 'porcelain-24', wetFlooring: 'porcelain-24', wallFinish: 'gypsum-paint', wetWallFinish: 'mr-board-tile',
    ceiling: 'gypsum-ceiling', interiorDoor: 'door-solid', kitchen: 'kitchen-standard', bathroom: 'bath-standard',
    insulation: 'mineral-wool', servicesFactor: 1.4, utilitiesFactor: 1.5, laborFactor: 0.55, overheadPct: 0.04,
  },
  extensive: {
    label: 'Best',
    description: 'High end: wood-look and marble-look floors, full-height tile, coved ceilings, quartz kitchen.',
    flooring: 'wood-look-porcelain', wetFlooring: 'marble-look-porcelain', wallFinish: 'gypsum-premium-paint', wetWallFinish: 'porcelain-wall',
    ceiling: 'gypsum-coved', interiorDoor: 'door-premium', kitchen: 'kitchen-premium', bathroom: 'bath-premium',
    insulation: 'mineral-wool', servicesFactor: 2.2, utilitiesFactor: 2.5, laborFactor: 0.9, overheadPct: 0.08,
  },
};

/** Purchase quantity, material and labour for a measured amount of an item. */
export const buyFor = (item: CatalogItem, measured: number) => {
  const need = measured * (1 + item.wastePct);
  const qty = item.unit === 'sq ft' || item.unit === 'lft' ? Math.round(need * 10) / 10 : Math.ceil(need / (item.coverage || 1) - 1e-9);
  return { qty, material: qty * item.materialUsd, labor: measured * item.laborUsd };
};
