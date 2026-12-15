// Who is signed in, and whether they are an admin (can approve the gallery).
import type { User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from './client';

interface AuthState {
  /** false until the saved session has been checked. */
  ready: boolean;
  user: User | null;
  isAdmin: boolean;
  /** false while admin rights are being looked up for the signed-in user. */
  adminChecked: boolean;
  /** The sign-in dialog. */
  dialog: boolean;
  /** What the user was trying to do when asked to sign in. */
  reason: string;
  /** The "My designs" window. */
  myDesigns: boolean;
  setMyDesigns: (open: boolean) => void;
  openSignIn: (reason?: string) => void;
  closeSignIn: () => void;
  signInWithEmail: (email: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

/** Back to the page the user started from, without the auth code in the URL. */
const returnUrl = () => `${location.origin}${location.pathname}`;

export const useAuth = create<AuthState>((set) => ({
  ready: !supabase,
  user: null,
  isAdmin: false,
  adminChecked: !supabase,
  dialog: false,
  reason: '',
  myDesigns: false,
  setMyDesigns: (myDesigns) => set({ myDesigns }),
  openSignIn: (reason = '') => set({ dialog: true, reason }),
  closeSignIn: () => set({ dialog: false, reason: '' }),
  signInWithEmail: async (email) => {
    if (!supabase) return 'Accounts are not switched on yet.';
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: returnUrl() } });
    return error ? error.message : null;
  },
  signInWithGoogle: async () => {
    if (!supabase) return 'Accounts are not switched on yet.';
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl() } });
    return error ? error.message : null;
  },
  signOut: async () => {
    await supabase?.auth.signOut();
    set({ user: null, isAdmin: false, adminChecked: true });
  },
}));

const checkAdmin = async (user: User | null) => {
  if (!supabase || !user) return false;
  const { data } = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  return !!data;
};

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    const prev = useAuth.getState().user;
    const changed = (user?.id ?? null) !== (prev?.id ?? null);
    useAuth.setState({ user, ready: true, ...(user ? (changed ? { adminChecked: false } : {}) : { isAdmin: false, adminChecked: true }) });
    if (event === 'SIGNED_IN') useAuth.setState({ dialog: false });
    // Look up admin rights outside the auth callback (Supabase advises against awaiting in it).
    if (user && changed) setTimeout(() => void checkAdmin(user).then((isAdmin) => useAuth.setState({ isAdmin, adminChecked: true })), 0);
  });
}

/** A short name to show for the signed-in user. */
export const displayName = (u: User | null): string =>
  (u?.user_metadata?.full_name as string | undefined) ?? (u?.user_metadata?.name as string | undefined) ?? u?.email?.split('@')[0] ?? '';
