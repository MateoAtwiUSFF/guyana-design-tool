// Top-bar controls: Save (to the account) and the account menu.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDesign } from '../state/design-store';
import { saveMyDesign } from './api';
import { displayName, useAuth } from './auth-store';
import { cloudEnabled } from './client';
import { MyDesigns } from './MyDesigns';

export function SaveButton() {
  const user = useAuth((s) => s.user);
  const updatedAt = useDesign((s) => s.design.updatedAt);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!cloudEnabled) return null;
  const saved = savedAt === updatedAt;
  const save = async () => {
    if (!user) return useAuth.getState().openSignIn('to save this design to your account');
    setBusy(true);
    try {
      const d = useDesign.getState().design;
      const id = await saveMyDesign(d);
      useDesign.getState().setCloudId(id);
      setSavedAt(d.updatedAt);
    } catch (e) {
      alert(`Could not save: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button className={`save-btn ${saved ? 'saved' : ''}`} onClick={save} disabled={busy} title="Save this design to your account">
      {busy ? 'Saving…' : saved ? 'Saved ✓' : 'Save'}
    </button>
  );
}

/** Account entries for a menu: used in the account dropdown, and in the ☰ menu on phones. */
export function AccountMenuItems() {
  const user = useAuth((s) => s.user);
  const isAdmin = useAuth((s) => s.isAdmin);
  if (!cloudEnabled) return null;
  if (!user) {
    return (
      <>
        <button onClick={() => useAuth.getState().openSignIn()}>Sign in</button>
        <Link to="/gallery">Community gallery</Link>
      </>
    );
  }
  return (
    <>
      <span className="menu-note">Signed in as <b>{user.email}</b></span>
      <button onClick={() => useAuth.getState().setMyDesigns(true)}>My designs…</button>
      <Link to="/gallery">Community gallery</Link>
      {isAdmin && <Link to="/admin">Admin</Link>}
      <button onClick={() => useAuth.getState().signOut()}>Sign out</button>
    </>
  );
}

/** The "My designs" window, wherever it was opened from. */
export function MyDesignsHost() {
  const open = useAuth((s) => s.myDesigns);
  return open ? <MyDesigns onClose={() => useAuth.getState().setMyDesigns(false)} /> : null;
}

export function AccountMenu() {
  const user = useAuth((s) => s.user);
  const [open, setOpen] = useState(false);
  if (!cloudEnabled) return null;
  if (!user) {
    return <button className="account-btn" onClick={() => useAuth.getState().openSignIn()}>Sign in</button>;
  }
  return (
    <>
      <button className="account-btn avatar" onClick={() => setOpen(!open)} aria-label="Account" aria-expanded={open} title={user.email}>
        {displayName(user).slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="menu card" onClick={() => setOpen(false)}>
          <AccountMenuItems />
        </div>
      )}
    </>
  );
}
