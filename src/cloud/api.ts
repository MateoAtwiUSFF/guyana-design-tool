// Saved designs and the community gallery, stored in Supabase. Row level
// security decides who sees what (see supabase/setup.sql); these calls just
// ask for rows.
import { estimate } from '../estimator/estimate';
import type { Settings } from '../estimator/settings';
import type { Design } from '../model/types';
import { supabase } from './client';
import { planThumbnail } from './thumbnail';

const db = () => {
  if (!supabase) throw new Error('Accounts are not switched on yet.');
  return supabase;
};
const check = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (r.error) throw new Error(r.error.message);
  if (r.data === null || r.data === undefined) throw new Error('Not found.');
  return r.data;
};

/** The design without its cloud link, as stored. */
const payload = (d: Design): Design => {
  const { cloudId: _drop, ...rest } = d;
  return rest as Design;
};

export interface SavedDesign {
  id: string;
  name: string;
  thumbnail: string | null;
  updated_at: string;
}

export const listMyDesigns = async (): Promise<SavedDesign[]> =>
  check(await db().from('designs').select('id, name, thumbnail, updated_at').order('updated_at', { ascending: false }));

export const loadMyDesign = async (id: string): Promise<Design> => {
  const row = check(await db().from('designs').select('id, data').eq('id', id).single());
  return { ...(row.data as Design), cloudId: row.id as string };
};

/** Save the design to the account: updates its saved copy, or makes a new one. Returns the saved id. */
export const saveMyDesign = async (d: Design): Promise<string> => {
  const row = { name: d.name.trim() || 'My house', data: payload(d), thumbnail: planThumbnail(d) || null, updated_at: new Date().toISOString() };
  if (d.cloudId) {
    const updated = check(await db().from('designs').update(row).eq('id', d.cloudId).select('id'));
    if (updated.length) return d.cloudId;
    // The saved copy was deleted (or belongs to someone else): save a new one.
  }
  return check(await db().from('designs').insert(row).select('id').single()).id as string;
};

export const deleteMyDesign = async (id: string) => {
  check(await db().from('designs').delete().eq('id', id));
};

export type GalleryStatus = 'pending' | 'approved' | 'rejected';

export interface GalleryItem {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  author_name: string;
  thumbnail: string | null;
  area_sqft: number | null;
  stories: number | null;
  status: GalleryStatus;
  review_note: string;
  created_at: string;
}

const GALLERY_COLS = 'id, owner_id, title, description, author_name, thumbnail, area_sqft, stories, status, review_note, created_at';

/** Approved designs, newest first (anyone, signed in or not). */
export const listGallery = async (): Promise<GalleryItem[]> =>
  check(await db().from('gallery_items').select(GALLERY_COLS).eq('status', 'approved').order('created_at', { ascending: false }).limit(200));

/** The signed-in user's own submissions, any status. */
export const listMySubmissions = async (userId: string): Promise<GalleryItem[]> =>
  check(await db().from('gallery_items').select(GALLERY_COLS).eq('owner_id', userId).order('created_at', { ascending: false }));

/** Admins: submissions waiting for review. */
export const listPending = async (): Promise<GalleryItem[]> =>
  check(await db().from('gallery_items').select(GALLERY_COLS).eq('status', 'pending').order('created_at', { ascending: true }));

export const loadGalleryDesign = async (id: string): Promise<{ item: GalleryItem; design: Design }> => {
  const row = check(await db().from('gallery_items').select(`${GALLERY_COLS}, data`).eq('id', id).single());
  const { data, ...item } = row as unknown as GalleryItem & { data: Design };
  return { item, design: data };
};

export const submitToGallery = async (d: Design, settings: Settings, info: { title: string; description: string; authorName: string }) => {
  const est = estimate(settings, d);
  check(
    await db().from('gallery_items').insert({
      title: info.title.trim(),
      description: info.description.trim(),
      author_name: info.authorName.trim(),
      data: { ...payload(d), id: `gallery_${Date.now()}` },
      thumbnail: planThumbnail(d) || null,
      area_sqft: Math.round(est.stats.floorAreaSqft),
      stories: d.stories.length,
    }),
  );
};

export const reviewSubmission = async (id: string, status: 'approved' | 'rejected', note = '') => {
  const updated = check(
    await db().from('gallery_items').update({ status, review_note: note, reviewed_at: new Date().toISOString() }).eq('id', id).select('id'),
  );
  if (!updated.length) throw new Error('Not allowed: only admins can review the gallery.');
};

export const deleteSubmission = async (id: string) => {
  check(await db().from('gallery_items').delete().eq('id', id));
};
