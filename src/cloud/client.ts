// The Supabase connection. Accounts, saved designs and the gallery switch on
// when the two VITE_SUPABASE_* values are set (Vercel env vars or .env.local);
// without them the app works as before, saving only in this browser.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null;

export const cloudEnabled = supabase !== null;
