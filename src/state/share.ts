// Share a design as a link, with no account. With Supabase on, the
// compressed design is stored in share_links and the link is short
// (/s/<id>); otherwise, or if storing fails, the whole design goes in the
// link itself (/view#d=...).
import { supabase } from '../cloud/client';
import type { Design } from '../model/types';

const toB64Url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64Url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

const pipe = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());

/** Round plan numbers so links stay short. */
const compact = (d: Design): Design =>
  JSON.parse(JSON.stringify(d, (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));

export const encodeDesign = async (d: Design): Promise<string> => {
  const json = new TextEncoder().encode(JSON.stringify(compact(d)));
  return toB64Url(await pipe(json, new CompressionStream('deflate-raw')));
};

export const decodeDesign = async (s: string): Promise<Design> => {
  const bytes = await pipe(fromB64Url(s), new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(bytes)) as Design;
};

/** The link id: the first 10 hex digits of the SHA-256 of the stored data (the database checks this). */
export const fingerprint = async (data: string): Promise<string> => {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)));
  return Array.from(hash.slice(0, 5), (b) => b.toString(16).padStart(2, '0')).join('');
};

const stored = new Map<string, string>();

export const shareUrl = async (d: Design): Promise<string> => {
  const data = await encodeDesign(d);
  if (supabase) {
    try {
      const id = await fingerprint(data);
      if (!stored.has(id)) {
        const { error } = await supabase.from('share_links').insert({ id, data });
        // 23505: already stored (the same design was shared before).
        if (error && error.code !== '23505') throw error;
        stored.set(id, data);
      }
      return `${location.origin}/s/${id}`;
    } catch {
      /* fall back to the long link */
    }
  }
  return `${location.origin}/view#d=${data}`;
};

/** The design behind a short link. */
export const loadShortLink = async (id: string): Promise<Design> => {
  if (!supabase || !/^[0-9a-f]{10}$/.test(id)) throw new Error('bad link');
  const { data, error } = await supabase.from('share_links').select('data').eq('id', id).maybeSingle();
  if (error || !data) throw error ?? new Error('not found');
  return decodeDesign((data as { data: string }).data);
};

export const facebookShareUrl = (url: string) =>
  `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;

export const whatsappShareUrl = (url: string, text: string) =>
  `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
