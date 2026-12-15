// Site prices and settings. One published copy lives in Supabase
// (site_settings) and every visitor's estimate uses it. Admins edit a draft,
// kept in their browser until they press Publish on the admin page.
//
// Start-up: the last published copy this browser saw (so prices show at
// once), else the defaults built into the app; then the published copy is
// fetched. Without Supabase the app just uses the defaults.
import { create } from 'zustand';
import { supabase } from '../cloud/client';
import { DEFAULT_SETTINGS, type Settings } from '../estimator/settings';

/** The published copy, cached in this browser. */
const SITE_KEY = 'gdt.settings.site';
/** An admin's unpublished edits. */
const DRAFT_KEY = 'gdt.settings.draft';
/** Before Supabase, edits were kept here; they become the admin's draft. */
const OLD_KEY = 'gdt.settings.v1';

/** Fill keys added in newer versions from the defaults (deep merge, arrays replaced). */
const mergeDefaults = (base: unknown, saved: unknown): unknown => {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
  if (base && typeof base === 'object') {
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
        out[k] = k in out ? mergeDefaults(out[k], v) : v;
      }
    }
    return out;
  }
  return saved === undefined || saved === null || typeof saved !== typeof base ? base : saved;
};

/**
 * Version 3 recalibrated prices into three tiers (Dec 2026). Settings saved
 * before that keep their other edits, but take the new price database, tier
 * factors, allowances and foundation prices.
 */
const migrate = (saved: unknown): unknown => {
  if (!saved || typeof saved !== 'object') return saved;
  const s = { ...(saved as Record<string, unknown>) };
  if (typeof s.version !== 'number' || s.version < 3) {
    for (const k of ['catalog', 'trimTiers', 'allowances', 'foundation']) delete s[k];
    s.version = DEFAULT_SETTINGS.version;
  }
  return s;
};

export const fromData = (data: unknown): Settings => mergeDefaults(DEFAULT_SETTINGS, migrate(data)) as Settings;
export const parseSettings = (json: string): Settings => fromData(JSON.parse(json));

const read = (key: string): Settings | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? parseSettings(raw) : null;
  } catch {
    return null;
  }
};
const write = (key: string, s: Settings | null) => {
  try {
    if (s) localStorage.setItem(key, JSON.stringify(s));
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked */
  }
};

// Move pre-Supabase edits into the draft, once.
try {
  const old = localStorage.getItem(OLD_KEY);
  if (old && !localStorage.getItem(DRAFT_KEY)) localStorage.setItem(DRAFT_KEY, old);
  localStorage.removeItem(OLD_KEY);
} catch {
  /* ignore */
}

export type SiteStatus = 'loading' | 'published' | 'defaults' | 'offline';

interface SettingsState {
  /** What estimates use: the published copy, or (in an admin's browser) their draft. */
  settings: Settings;
  /** The copy everyone sees. */
  published: Settings;
  /** True while the admin has edits that aren't published. */
  draft: boolean;
  /** Where `published` came from. */
  status: SiteStatus;
  publishedAt: string | null;
  setSettings: (s: Settings) => void;
  update: (fn: (draft: Settings) => void) => void;
  /** Draft back to the built-in defaults (publish to apply). */
  reset: () => void;
  /** Throw the draft away and use the published copy again. */
  discard: () => void;
  /** Make the draft the copy everyone sees. Returns an error message, or null. */
  publish: () => Promise<string | null>;
  /** Fetch the published copy. */
  refresh: () => Promise<void>;
}

const cachedSite = read(SITE_KEY);
const startDraft = read(DRAFT_KEY);
const startPublished = cachedSite ?? structuredClone(DEFAULT_SETTINGS);

export const useSettings = create<SettingsState>((set, get) => {
  const edit = (next: Settings) => {
    write(DRAFT_KEY, next);
    set({ settings: next, draft: true });
  };
  return {
    settings: startDraft ?? startPublished,
    published: startPublished,
    draft: !!startDraft,
    status: supabase ? 'loading' : 'defaults',
    publishedAt: null,
    setSettings: (s) => edit(s),
    update: (fn) => {
      const next = structuredClone(get().settings);
      fn(next);
      edit(next);
    },
    reset: () => edit(structuredClone(DEFAULT_SETTINGS)),
    discard: () => {
      write(DRAFT_KEY, null);
      set({ settings: get().published, draft: false });
    },
    publish: async () => {
      if (!supabase) return 'The database is not connected.';
      const { data: auth } = await supabase.auth.getUser();
      const data = get().settings;
      const { data: row, error } = await supabase
        .from('site_settings')
        .upsert({ id: 1, data, updated_at: new Date().toISOString(), updated_by: auth.user?.id ?? null })
        .select('updated_at')
        .maybeSingle();
      if (error) return error.message;
      if (!row) return 'Only admins can publish settings.';
      write(SITE_KEY, data);
      write(DRAFT_KEY, null);
      set({ published: data, draft: false, status: 'published', publishedAt: (row as { updated_at: string }).updated_at });
      return null;
    },
    refresh: async () => {
      if (!supabase) return;
      const { data: row, error } = await supabase.from('site_settings').select('data, updated_at').eq('id', 1).maybeSingle();
      if (error) {
        set({ status: 'offline' });
        return;
      }
      if (!row) {
        // Nothing published yet: everyone uses the built-in defaults.
        const d = structuredClone(DEFAULT_SETTINGS);
        write(SITE_KEY, null);
        set((st) => ({ published: d, settings: st.draft ? st.settings : d, status: 'defaults', publishedAt: null }));
        return;
      }
      const r = row as { data: unknown; updated_at: string };
      const pub = fromData(r.data);
      write(SITE_KEY, pub);
      set((st) => ({ published: pub, settings: st.draft ? st.settings : pub, status: 'published', publishedAt: r.updated_at }));
    },
  };
});

void useSettings.getState().refresh();
