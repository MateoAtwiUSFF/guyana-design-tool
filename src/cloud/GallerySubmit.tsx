// Share → Add to the gallery. Submissions wait for an admin to approve them.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Settings } from '../estimator/settings';
import { useDesign } from '../state/design-store';
import { submitToGallery } from './api';
import { displayName, useAuth } from './auth-store';
import { cloudEnabled } from './client';

export function GallerySubmit({ settings }: { settings: Settings }) {
  const user = useAuth((s) => s.user);
  const design = useDesign((s) => s.design);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  if (!cloudEnabled) return null;
  const hasWalls = design.stories.some((s) => s.walls.length > 0);

  const start = () => {
    if (!user) return useAuth.getState().openSignIn('to add your design to the gallery');
    setTitle(design.name);
    setAuthor(displayName(user));
    setDone(false); setError(''); setOpen(true);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await submitToGallery(design, settings, { title, description, authorName: author });
      setDone(true); setOpen(false);
    } catch (err) {
      const msg = (err as Error).message;
      setError(/waiting for review/i.test(msg) ? 'You already have 5 designs waiting for review. Please wait until they are reviewed.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h3>Community gallery</h3>
      {done ? (
        <p className="small ok-note">Thanks! Your design was sent for review. It will appear in the <Link to="/gallery">gallery</Link> once approved.</p>
      ) : !open ? (
        <>
          <p className="muted small">Show your house to others. A copy goes to our team to approve before it appears in the <Link to="/gallery">gallery</Link>.</p>
          <button className="btn" disabled={!hasWalls} onClick={start}>Add to the gallery…</button>
        </>
      ) : (
        <form className="gsubmit" onSubmit={submit}>
          <label className="small">Title<input required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="small">Description <span className="muted">(optional)</span>
            <textarea maxLength={600} rows={3} value={description} placeholder="What makes this house special? Who is it for?" onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="small">Your name, as shown <span className="muted">(optional)</span><input maxLength={60} value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
          <p className="muted small">The gallery shows the plan, the 3D house and the estimate. Your email is never shown. By sending it you agree to the gallery section of our <Link to="/terms" target="_blank">terms</Link>.</p>
          <div className="row">
            <button className="btn primary" disabled={busy || !title.trim()}>{busy ? 'Sending…' : 'Send for review'}</button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p className="auth-error small">{error}</p>}
    </>
  );
}
