import { type CatalogItem, DEFAULT_CATALOG, DEFAULT_TRIM_TIERS, type TrimPackage, type TrimTier } from './catalog';

// Every number the estimator uses lives here, and every one of them is
// editable on the admin page. Prices are entered in USD; the client app shows
// GYD at `currency.gydPerUsd`. Nothing in the estimator hard-codes a value.

export interface GaugeSetting {
  /** Display label, e.g. "20 ga". */
  label: string;
  /** Coil steel cost, USD per lb. */
  pricePerLbUsd: number;
  /** Coil yield after scrap (0..1). Material cost is divided by this. */
  yield: number;
}

export interface ProfileSetting {
  /** Product code in USFF nomenclature, e.g. "362S162-33". */
  code: string;
  description: string;
  /** Steel thickness in mils; picks the gauge price. */
  mil: number;
  /** Measured weight, lb per linear foot (USFF profile table). */
  weightPerFtLb: number;
  /** Web depth in inches (used for box-header depth). */
  webIn: number;
}

/** One floor's framing members within a stud rule. */
export interface FloorFraming {
  stud: string;
  track: string;
  /** Back-to-back: every full-height stud is doubled. */
  backToBack: boolean;
}

/**
 * Picks the wall framing for a building. The first rule whose `stories`
 * matches and whose `maxWidthFt` (if set) is not exceeded wins.
 * `floors[0]` is the ground floor; if there are fewer entries than stories
 * the last entry repeats.
 */
export interface StudRule {
  name: string;
  stories: number;
  /** Max building width (the shorter plan side), feet. null = any width. */
  maxWidthFt: number | null;
  floors: FloorFraming[];
}

export interface TrussTier {
  /** Applies to spans up to and including this, feet. null = no upper limit. */
  maxSpanFt: number | null;
  rateUsdPerSqft: number;
}


export interface Settings {
  version: number;
  currency: {
    /** Guyana dollars per US dollar. */
    gydPerUsd: number;
  };

  /** Steel part pricing, same method as the USFF ERP pricing engine. */
  steel: {
    gauges: Record<string, GaugeSetting>;
    profiles: ProfileSetting[];
    /** Operational overhead, USD per lb of finished steel. */
    overheadPerLbUsd: number;
    /** Roll-forming labor, USD per linear foot. */
    rollFormLaborPerLftUsd: number;
    /** Margin on steel parts (0..1). Price = cost / (1 - margin). */
    marginPct: number;
  };

  framing: {
    studSpacingIn: number;
    /** Default wall height for new designs, feet. */
    defaultWallHeightFt: number;
    /** Tallest wall height priced without engineering, feet. */
    maxWallHeightFt: number;
    /** Buildings with more stories than this need engineering: no price. */
    maxStoriesPriced: number;
    studRules: StudRule[];
    /** Studs on EACH side of an opening, by story count: index 0 = 1 story. */
    openingStudsPerSideByStories: number[];
    /** Apply the opening stud rule to doors as well as windows. */
    openingRulesApplyToDoors: boolean;
    /** Box header: studs and tracks of the same gauge and size as the wall. */
    headerStuds: number;
    headerTracks: number;
    /** Header length beyond the rough opening, each side, inches. */
    headerBearingIn: number;
    /** Track pieces under each window (sill). */
    sillTracks: number;
    /** Extra full-height studs at each wall corner. */
    cornerExtraStuds: number;
    /** Extra full-height studs where a wall tees into another. */
    teeExtraStuds: number;
    /** Back-to-back doubling also doubles king/jack and corner studs. */
    backToBackIncludesOpeningStuds: boolean;
    /** Added to steel linear feet for cutting loss, percent (0..1). */
    wastePct: number;
    /** Framing labor as a fraction of the framing material price. */
    laborPctOfMaterial: number;
  };

  floorsAndRoofs: {
    /** Spans up to this use joists (floors and flat roofs only). */
    joistMaxSpanFt: number;
    /** Joists, material only, USD per sqft. */
    joistRateUsdPerSqft: number;
    /** Labor added to joists as a fraction of the joist price. */
    joistLaborPct: number;
    /** Trusses include material and assembly labor. Ordered by span. */
    trussTiers: TrussTier[];
    /** Install labor added to trusses as a fraction of the truss price. */
    trussInstallLaborPct: number;
    /** Price roof trusses on the plan area including overhangs. */
    roofAreaIncludesOverhang: boolean;
  };

  /** Galleries, porches and balconies (not counted as floor area). */
  porches: {
    /** A porch on the ground beside a slab house: concrete slab, per sq ft. */
    groundSlabMaterialUsdPerSqft: number;
    groundSlabLaborUsdPerSqft: number;
    /** Columns holding up raised galleries, balconies and overhanging floors. */
    columnMaterialUsdEach: number;
    columnLaborUsdEach: number;
    columnSpacingFt: number;
    /** Decorative fretwork along gallery eaves and over exterior doors, per lft. */
    fretworkMaterialUsdPerLft: number;
    fretworkLaborUsdPerLft: number;
    /** Fretwork length counted over each exterior door (transom panel), ft. */
    fretworkPerDoorFt: number;
  };

  stairs: {
    /** Riser height used to count steps, inches. */
    riserIn: number;
    exteriorMaterialUsdPerRiser: number;
    exteriorLaborUsdPerRiser: number;
    interiorMaterialUsdPerRiser: number;
    interiorLaborUsdPerRiser: number;
  };

  carports: {
    /** Steel posts, beams and roof framing, per sq ft of carport. */
    structureMaterialUsdPerSqft: number;
    structureLaborUsdPerSqft: number;
    /** Concrete slab under the carport, per sq ft (0 to leave out). */
    slabMaterialUsdPerSqft: number;
    slabLaborUsdPerSqft: number;
  };

  /** Decks on a lower floor where the floor above is smaller. */
  decks: {
    /** Waterproofing and walking surface (e.g. membrane + tile), per sq ft. */
    surfaceMaterialUsdPerSqft: number;
    surfaceLaborUsdPerSqft: number;
    /** Railing along the open edges, per linear foot. */
    railingMaterialUsdPerLft: number;
    railingLaborUsdPerLft: number;
  };

  foundation: {
    slabMaterialUsdPerSqft: number;
    slabLaborUsdPerSqft: number;
    /** Thickened edge / strip footing under exterior walls. */
    footingMaterialUsdPerLft: number;
    footingLaborUsdPerLft: number;
    /** Raised house: piers/columns under a framed ground floor. */
    raisedPiersMaterialUsdPerSqft: number;
    raisedPiersLaborUsdPerSqft: number;
  };

  /** The price database: flooring, wall finishes, siding, roofing, packages... */
  catalog: CatalogItem[];
  /** What each trim level puts on each surface. */
  trimTiers: Record<TrimTier, TrimPackage>;

  finishes: {
    trimColors: string[];
  };

  /** Concrete you draw (columns, beams, outside slabs, footings, turndowns) and the concrete takeoff. */
  concrete: {
    /** Ready-mix or site-mixed concrete, per cubic yard. */
    concreteUsdPerYd3: number;
    /** Placing, forms and finishing, per cubic yard. */
    placingLaborUsdPerYd3: number;
    /** Reinforcing steel, per pound. */
    rebarUsdPerLb: number;
    /** Cutting, bending and tying, per pound. */
    rebarLaborUsdPerLb: number;
    /** Length rebar is sold in, feet. */
    rebarStockFt: number;
    /** Extra for laps and waste, fraction (0.1 = 10%). */
    rebarWaste: number;
    /** Extra concrete for spillage and uneven ground, fraction. */
    concreteWaste: number;
    /** House slab thickness (slab-on-grade), inches. */
    houseSlabIn: number;
    /** The perimeter footing under the outside walls: width and depth, inches. */
    perimeterFootingWidthIn: number;
    perimeterFootingDepthIn: number;
    /** Concrete block for the block-wall comparison: nominal face, inches (16 x 8). */
    blockLengthIn: number;
    blockHeightIn: number;
    /** Wall thickness of the block (6 or 8 in), inches. */
    blockThicknessIn: number;
    blockWaste: number;
  };

  /** For the "built with concrete block and concrete floors" comparison price. */
  concreteBlock: {
    /** Block wall with columns, belt beam and reinforcement, per sq ft of wall. */
    blockWallMaterialUsdPerSqft: number;
    blockWallLaborUsdPerSqft: number;
    /** Plaster render on the outside face, per sq ft. */
    plasterMaterialUsdPerSqft: number;
    plasterLaborUsdPerSqft: number;
    /** Suspended concrete floor slab (upper and raised floors), per sq ft. */
    concreteFloorMaterialUsdPerSqft: number;
    concreteFloorLaborUsdPerSqft: number;
    /** Foundations for a block house are heavier: multiplies the foundation cost. */
    foundationFactor: number;
  };

  openings: {
    /** Window material multiplier by style (1 = the base window price). */
    windowStyleFactor: Record<'sliding' | 'casement' | 'jalousie' | 'demerara' | 'fixed', number>;
    /** Double exterior doors cost this many times a single door. */
    doubleDoorFactor: number;
    /** Glass sliding door (patio), material each. */
    slidingDoorMaterialUsdEach: number;
    windowMaterialUsdPerSqft: number;
    windowInstallUsdEach: number;
    exteriorDoorMaterialUsdEach: number;
    doorInstallUsdEach: number;
    /** Extra for pocket, barn and bifold doors, on top of the door itself: frame kit, track, hardware. */
    doorHardware: Record<'pocket' | 'barn' | 'bifold', { materialUsd: number; laborUsd: number }>;
    /** Cased opening (doorway with trim, no door), each. */
    casedOpeningMaterialUsdEach: number;
    casedOpeningLaborUsdEach: number;
    /** An arched opening costs this many times a cased one. */
    archedOpeningFactor: number;
  };

  allowances: {
    electricalMaterialUsdPerSqft: number;
    electricalLaborUsdPerSqft: number;
    plumbingMaterialUsdPerSqft: number;
    plumbingLaborUsdPerSqft: number;
    /** Per house: water tank and pump. 0 to leave out. */
    waterStorageUsd: number;
    /** Per house: septic tank and soakaway. 0 to leave out. */
    septicUsd: number;
  };

  education: {
    websiteUrl: string;
    youtubeChannelUrl: string;
    /** Videos linked from the estimate. */
    videos: { youtubeId: string; title: string; topic: string }[];
  };
}

/** USFF profile table weights (lb/ft) for the parts this tool uses. */
const PROFILES: ProfileSetting[] = [
  { code: '362S162-33', description: '3-5/8" stud, 1-5/8" flange, 20 ga', mil: 33, weightPerFtLb: 0.87615, webIn: 3.625 },
  { code: '362T125-33', description: '3-5/8" track, 1-1/4" leg, 20 ga', mil: 33, weightPerFtLb: 0.712602, webIn: 3.625 },
  { code: '362S162-43', description: '3-5/8" stud, 1-5/8" flange, 18 ga', mil: 43, weightPerFtLb: 1.14165, webIn: 3.625 },
  { code: '362T125-43', description: '3-5/8" track, 1-1/4" leg, 18 ga', mil: 43, weightPerFtLb: 0.928542, webIn: 3.625 },
  { code: '600S162-43', description: '6" stud, 1-5/8" flange, 18 ga', mil: 43, weightPerFtLb: 1.506978, webIn: 6 },
  { code: '600T125-43', description: '6" track, 1-1/4" leg, 18 ga', mil: 43, weightPerFtLb: 1.286259, webIn: 6 },
  { code: '362S162-54', description: '3-5/8" stud, 1-5/8" flange, 16 ga', mil: 54, weightPerFtLb: 1.4337, webIn: 3.625 },
  { code: '362T125-54', description: '3-5/8" track, 1-1/4" leg, 16 ga', mil: 54, weightPerFtLb: 1.166076, webIn: 3.625 },
  { code: '600S162-54', description: '6" stud, 1-5/8" flange, 16 ga', mil: 54, weightPerFtLb: 1.892484, webIn: 6 },
  { code: '600T125-54', description: '6" track, 1-1/4" leg, 16 ga', mil: 54, weightPerFtLb: 1.615302, webIn: 6 },
];

export const DEFAULT_SETTINGS: Settings = {
  version: 3,
  currency: { gydPerUsd: 208.5 },

  steel: {
    // Starting values copied from the USFF ERP's company pricing seed
    // (0-30 day tier). Set the real Guyana coil prices on the admin page.
    gauges: {
      '33': { label: '20 ga (33 mil)', pricePerLbUsd: 0.53, yield: 0.88 },
      '43': { label: '18 ga (43 mil)', pricePerLbUsd: 0.53, yield: 0.88 },
      '54': { label: '16 ga (54 mil)', pricePerLbUsd: 0.53, yield: 0.88 },
    },
    profiles: PROFILES,
    overheadPerLbUsd: 0.1,
    rollFormLaborPerLftUsd: 70 / (20 * 60),
    marginPct: 0.375,
  },

  framing: {
    studSpacingIn: 16,
    defaultWallHeightFt: 9,
    maxWallHeightFt: 9,
    maxStoriesPriced: 3,
    studRules: [
      {
        name: 'Single story, 25 ft wide or less',
        stories: 1,
        maxWidthFt: 25,
        floors: [{ stud: '362S162-33', track: '362T125-33', backToBack: false }],
      },
      {
        name: 'Single story, wider than 25 ft',
        stories: 1,
        maxWidthFt: null,
        floors: [{ stud: '362S162-43', track: '362T125-43', backToBack: false }],
      },
      {
        name: 'Two story',
        stories: 2,
        maxWidthFt: null,
        floors: [{ stud: '362S162-43', track: '362T125-43', backToBack: false }],
      },
      {
        name: 'Three story',
        stories: 3,
        maxWidthFt: null,
        floors: [
          { stud: '600S162-43', track: '600T125-43', backToBack: true },
          { stud: '600S162-43', track: '600T125-43', backToBack: false },
          { stud: '600S162-43', track: '600T125-43', backToBack: false },
        ],
      },
    ],
    openingStudsPerSideByStories: [2, 3, 4],
    openingRulesApplyToDoors: true,
    headerStuds: 2,
    headerTracks: 2,
    headerBearingIn: 4,
    sillTracks: 1,
    cornerExtraStuds: 2,
    teeExtraStuds: 2,
    backToBackIncludesOpeningStuds: true,
    wastePct: 0.05,
    laborPctOfMaterial: 0.8,
  },

  floorsAndRoofs: {
    joistMaxSpanFt: 15,
    joistRateUsdPerSqft: 3,
    joistLaborPct: 0.8,
    trussTiers: [
      { maxSpanFt: 25, rateUsdPerSqft: 8 },
      { maxSpanFt: 32, rateUsdPerSqft: 10 },
      { maxSpanFt: null, rateUsdPerSqft: 12 },
    ],
    trussInstallLaborPct: 0,
    roofAreaIncludesOverhang: true,
  },

  // Placeholder starting values (no Guyana data yet): set on the admin page.
  porches: {
    groundSlabMaterialUsdPerSqft: 5,
    groundSlabLaborUsdPerSqft: 3,
    columnMaterialUsdEach: 260,
    columnLaborUsdEach: 140,
    columnSpacingFt: 10,
    fretworkMaterialUsdPerLft: 18,
    fretworkLaborUsdPerLft: 8,
    fretworkPerDoorFt: 4,
  },
  stairs: {
    riserIn: 7.5,
    exteriorMaterialUsdPerRiser: 70,
    exteriorLaborUsdPerRiser: 35,
    interiorMaterialUsdPerRiser: 90,
    interiorLaborUsdPerRiser: 45,
  },
  carports: {
    structureMaterialUsdPerSqft: 6,
    structureLaborUsdPerSqft: 3,
    slabMaterialUsdPerSqft: 4.5,
    slabLaborUsdPerSqft: 2.5,
  },

  decks: {
    surfaceMaterialUsdPerSqft: 4,
    surfaceLaborUsdPerSqft: 3,
    railingMaterialUsdPerLft: 30,
    railingLaborUsdPerLft: 12,
  },

  // Starting values from Guyana research (Nov 2026, see docs/cost-research.md).
  // Many are US prices adjusted for import: confirm with local quotes.
  foundation: {
    slabMaterialUsdPerSqft: 4,
    slabLaborUsdPerSqft: 2,
    footingMaterialUsdPerLft: 10,
    footingLaborUsdPerLft: 5,
    raisedPiersMaterialUsdPerSqft: 3,
    raisedPiersLaborUsdPerSqft: 2,
  },

  catalog: DEFAULT_CATALOG,
  trimTiers: DEFAULT_TRIM_TIERS,

  finishes: {
    trimColors: ['#ffffff', '#1f2a36', '#7a4b2a', '#2f5d3a', '#b33a2b'],
  },

  openings: {
    windowStyleFactor: { sliding: 1, casement: 1.15, jalousie: 0.9, demerara: 1.8, fixed: 0.8 },
    doubleDoorFactor: 1.8,
    slidingDoorMaterialUsdEach: 900,
    windowMaterialUsdPerSqft: 10,
    windowInstallUsdEach: 100,
    exteriorDoorMaterialUsdEach: 550,
    doorInstallUsdEach: 90,
    doorHardware: {
      pocket: { materialUsd: 160, laborUsd: 120 },
      barn: { materialUsd: 220, laborUsd: 60 },
      bifold: { materialUsd: 45, laborUsd: 40 },
    },
    casedOpeningMaterialUsdEach: 45,
    casedOpeningLaborUsdEach: 70,
    archedOpeningFactor: 2,
  },

  // Placeholder starting values: confirm with Guyanese contractors.
  concrete: {
    concreteUsdPerYd3: 210,
    placingLaborUsdPerYd3: 120,
    rebarUsdPerLb: 0.75,
    rebarLaborUsdPerLb: 0.35,
    rebarStockFt: 30,
    rebarWaste: 0.1,
    concreteWaste: 0.05,
    houseSlabIn: 4,
    perimeterFootingWidthIn: 12,
    perimeterFootingDepthIn: 18,
    blockLengthIn: 16,
    blockHeightIn: 8,
    blockThicknessIn: 6,
    blockWaste: 0.05,
  },

  concreteBlock: {
    blockWallMaterialUsdPerSqft: 6.5,
    blockWallLaborUsdPerSqft: 4.5,
    plasterMaterialUsdPerSqft: 0.8,
    plasterLaborUsdPerSqft: 1.6,
    concreteFloorMaterialUsdPerSqft: 9,
    concreteFloorLaborUsdPerSqft: 5,
    foundationFactor: 1.6,
  },

  allowances: {
    // The Good level; each price tier multiplies these (servicesFactor,
    // utilitiesFactor). Best lands near the BackHome builder figures.
    electricalMaterialUsdPerSqft: 2.5,
    electricalLaborUsdPerSqft: 1.6,
    plumbingMaterialUsdPerSqft: 1.8,
    plumbingLaborUsdPerSqft: 1.2,
    waterStorageUsd: 1500,
    septicUsd: 3000,
  },

  education: {
    websiteUrl: 'https://guyanaframe.com',
    youtubeChannelUrl: 'https://www.youtube.com/@usframefactory',
    videos: [
      { youtubeId: '0Yz_icZ0JJY', title: 'Framing doors, headers, and windows with cold-formed steel', topic: 'openings' },
      { youtubeId: 'XjD6-wjCucw', title: 'Metal stud framing for beginners', topic: 'walls' },
      { youtubeId: 'DuTj8hyr2L0', title: 'How to read metal stud product codes', topic: 'parts' },
      { youtubeId: '4WTXTN-6T0I', title: 'How the steel stud roll-forming process works', topic: 'parts' },
      { youtubeId: 'DrEA-SoVCco', title: 'How to optimize construction with light-gauge steel framing', topic: 'general' },
      { youtubeId: 'P43EvTzg_sA', title: 'Why build with cold-formed steel', topic: 'general' },
    ],
  },
};
