// The Supabase connection. Accounts, saved designs and the gallery switch on
// when the two VITE_SUPABASE_* values are set (Vercel env vars or .env.local);
// without them the app works as before, saving only in this browser.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null;

export const cloudEnabled = supabase !== null;

/**
 * Whether Google sign-in is switched on in the Supabase project (Auth
 * settings are public). Asked once; the Google button stays hidden until
 * the answer is yes, so it never shows when the provider is off.
 */
let googleOn: Promise<boolean> | null = null;
export const googleEnabled = (): Promise<boolean> => {
  if (!url || !key) return Promise.resolve(false);
  googleOn ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { external?: Record<string, boolean> } | null) => d?.external?.google === true)
    .catch(() => false);
  return googleOn;
};
