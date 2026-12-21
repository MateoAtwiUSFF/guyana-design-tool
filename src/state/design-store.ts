// The design being edited, with undo/redo. Autosaved to this browser so work
// is never lost without an account; saving to the cloud asks for login.
import { create } from 'zustand';
import { applySimpleRules, roomsFromWalls } from '../model/faces';
import { emptyStory, newDesign } from '../model/factory';
import type { TrimTier } from '../estimator/catalog';
import type { ConcreteKind } from '../model/concrete-edit';
import type { Design, FurnitureKind, OpeningKind, RoomType } from '../model/types';

const KEY = 'gdt.design.v1';

export type Tool =
  | { kind: 'select' }
  | { kind: 'rect' }
  | { kind: 'wall'; exterior: boolean; knee?: boolean }
  | { kind: 'opening'; opening: OpeningKind }
  | { kind: 'room'; room: RoomType }
  | { kind: 'furniture'; furniture: FurnitureKind }
  | { kind: 'porch' }
  | { kind: 'stair' }
  | { kind: 'carport' }
  /** Advanced: draw or adjust the land boundary. */
  | { kind: 'site' }
  /** Advanced: concrete columns, beams, outside slabs, footings and turndowns. */
  | { kind: 'concrete'; item: ConcreteKind };

export type Selection =
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'room'; id: string }
  | { kind: 'furniture'; id: string }
  | { kind: 'porch'; id: string }
  | { kind: 'stair'; id: string }
  | { kind: 'carport'; id: string }
  | { kind: 'concrete'; item: ConcreteKind; id: string }
  | null;

export type ViewMode = '2d' | '3d';
export type EditMode = 'simple' | 'advanced';

interface DesignState {
  design: Design;
  storyIndex: number;
  tool: Tool;
  selection: Selection;
  view: ViewMode;
  /** 3D: show the steel frame instead of the finished house. */
  framing: boolean;
  setFraming: (on: boolean) => void;
  /** The start screen with the ready-made designs. */
  picker: boolean;
  /** The user's chosen mode (desktop). Phones always use simple mode. */
  mode: EditMode;
  forcedSimple: boolean;
  setMode: (m: EditMode) => void;
  setForcedSimple: (v: boolean) => void;
  setPicker: (open: boolean) => void;
  past: Design[];
  future: Design[];
  /** Apply a change as one undo step. */
  change: (fn: (d: Design) => void) => void;
  /** Replace without an undo step (e.g. while dragging). */
  replace: (fn: (d: Design) => void) => void;
  /** Mark the start of a drag so the whole drag is one undo step. */
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  load: (d: Design) => void;
  /** Link the design to its saved copy in the account (no undo step, no "changed" mark). */
  setCloudId: (id: string | undefined) => void;
  setTool: (t: Tool) => void;
  select: (s: Selection) => void;
  setView: (v: ViewMode) => void;
  setStory: (i: number) => void;
  addStory: (copyBelow: boolean) => void;
  removeStory: (i: number) => void;
}

const loadSaved = (): Design | null => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizeRooms(JSON.parse(raw) as Design);
  } catch {
    /* ignore */
  }
  return null;
};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let pending: Design | null = null;
const writeNow = () => {
  clearTimeout(saveTimer);
  if (!pending) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    /* ignore */
  }
  pending = null;
};
const autosave = (d: Design) => {
  pending = d;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 300);
};
// A refresh or closed tab right after an edit still keeps that edit.
if (typeof window !== 'undefined') window.addEventListener('pagehide', writeNow);

const MAX_HISTORY = 100;

/** The price tier the visitor chose on the start screen (good / better / best). */
const TIER_KEY = 'gdt.tier';
export const preferredTier = (): TrimTier | null => {
  try {
    const t = localStorage.getItem(TIER_KEY);
    return t === 'pleasant' || t === 'comfortable' || t === 'extensive' ? t : null;
  } catch {
    return null;
  }
};
export const setPreferredTier = (t: TrimTier) => {
  try { localStorage.setItem(TIER_KEY, t); } catch { /* ignore */ }
};
const MODE_KEY = 'gdt.mode';
const loadMode = (): EditMode => {
  try {
    return localStorage.getItem(MODE_KEY) === 'advanced' ? 'advanced' : 'simple';
  } catch {
    return 'simple';
  }
};

/**
 * Rooms always follow the walls. In simple mode the walls also decide
 * inside/outside by themselves.
 */
const withWallRules = (prev: Design, next: Design, simple: boolean): Design => {
  next.stories = next.stories.map((st, i) =>
    JSON.stringify(st.walls) === JSON.stringify(prev.stories[i]?.walls) ? st : simple ? applySimpleRules(st) : roomsFromWalls(st),
  );
  return next;
};

/** Older designs (and drawn room boxes) become rooms generated from the walls. */
export const normalizeRooms = (d: Design): Design => ({ ...d, stories: d.stories.map(roomsFromWalls) });

// Read the autosaved design only now: loadSaved needs normalizeRooms, which
// is defined just above (reading it earlier failed, so every refresh started
// over on the template picker).
const saved = loadSaved();

export const useDesign = create<DesignState>((set, get) => ({
  design: saved ?? newDesign(),
  storyIndex: 0,
  // New visitors start on the picker.
  picker: !saved,
  setPicker: (picker) => set({ picker }),
  mode: loadMode(),
  forcedSimple: false,
  setMode: (mode) => {
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* ignore */ }
    set({ mode, tool: { kind: 'select' }, selection: null });
  },
  setForcedSimple: (forcedSimple) => set({ forcedSimple }),
  tool: { kind: 'select' },
  selection: null,
  view: '2d',
  framing: false,
  setFraming: (framing) => set({ framing }),
  past: [],
  future: [],
  change: (fn) => {
    const prev = get().design;
    let next = structuredClone(prev);
    fn(next);
    next = withWallRules(prev, next, effectiveMode(get()) === 'simple');
    next.updatedAt = new Date().toISOString();
    autosave(next);
    set({ design: next, past: [...get().past, prev].slice(-MAX_HISTORY), future: [] });
  },
  replace: (fn) => {
    const prev = get().design;
    let next = structuredClone(prev);
    fn(next);
    next = withWallRules(prev, next, effectiveMode(get()) === 'simple');
    next.updatedAt = new Date().toISOString();
    autosave(next);
    set({ design: next });
  },
  checkpoint: () => set({ past: [...get().past, get().design].slice(-MAX_HISTORY), future: [] }),
  undo: () => {
    const { past, design, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    autosave(prev);
    set({ design: prev, past: past.slice(0, -1), future: [design, ...future], selection: null, storyIndex: Math.min(get().storyIndex, prev.stories.length - 1) });
  },
  redo: () => {
    const { past, design, future } = get();
    const next = future[0];
    if (!next) return;
    autosave(next);
    set({ design: next, past: [...past, design], future: future.slice(1), selection: null });
  },
  load: (d) => {
    autosave(d);
    set({ design: normalizeRooms(structuredClone(d)), past: [], future: [], selection: null, storyIndex: 0 });
  },
  setCloudId: (id) => {
    const design = { ...get().design };
    if (id) design.cloudId = id;
    else delete design.cloudId;
    autosave(design);
    set({ design });
  },
  setTool: (tool) => set({ tool, selection: null }),
  select: (selection) => set({ selection }),
  setView: (view) => set({ view }),
  setStory: (storyIndex) => set({ storyIndex, selection: null }),
  addStory: (copyBelow) => {
    get().change((d) => {
      const below = d.stories[d.stories.length - 1];
      const s = emptyStory();
      if (copyBelow && below) {
        // Copy the exterior walls so the new floor sits on the one below.
        s.walls = below.walls
          .filter((w) => w.exterior)
          .map((w) => ({ ...w, id: `${w.id}_${s.id}` }));
      }
      d.stories.push(s);
    });
    set({ storyIndex: get().design.stories.length - 1, selection: null });
  },
  removeStory: (i) => {
    if (get().design.stories.length <= 1) return;
    get().change((d) => {
      d.stories.splice(i, 1);
    });
    set({ storyIndex: Math.max(0, Math.min(get().storyIndex, get().design.stories.length - 1)), selection: null });
  },
}));

export const currentStory = (s: Pick<DesignState, 'design' | 'storyIndex'>) =>
  s.design.stories[s.storyIndex] ?? s.design.stories[0]!;

export const effectiveMode = (s: Pick<DesignState, 'mode' | 'forcedSimple'>): EditMode => (s.forcedSimple ? 'simple' : s.mode);
export const useEditMode = (): EditMode => useDesign((s) => effectiveMode(s));
