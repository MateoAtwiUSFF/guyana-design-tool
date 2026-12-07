// Admin: approve or reject designs sent to the community gallery.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { type GalleryItem, listPending, reviewSubmission } from './api';
import { useAuth } from './auth-store';
import { cloudEnabled } from './client';

export function GalleryReview() {
  const user = useAuth((s) => s.user);
  const isAdmin = useAuth((s) => s.isAdmin);
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [error, setError] = useState('');
  const refresh = () => listPending().then(setItems).catch((e: Error) => setError(e.message));
  useEffect(() => { if (isAdmin) void refresh(); }, [isAdmin]);

  if (!cloudEnabled) return <p className="muted small">Accounts are not switched on yet (see docs/supabase-setup.md).</p>;
  if (!user) return (
    <p className="small">
      <button className="btn small" onClick={() => useAuth.getState().openSignIn('to review the gallery')}>Sign in</button> to review gallery submissions.
    </p>
  );
  if (!isAdmin) return <p className="muted small">Signed in as {user.email}, which is not an admin. An existing admin adds you in Supabase (see docs/supabase-setup.md).</p>;

  const review = async (it: GalleryItem, status: 'approved' | 'rejected') => {
    let note = '';
    if (status === 'rejected') {
      const n = prompt('Reason (shown to the person who sent it):', '');
      if (n === null) return;
      note = n.slice(0, 300);
    }
    try {
      await reviewSubmission(it.id, status, note);
      void refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="review">
      {error && <p className="auth-error small">{error}</p>}
      {!items && !error && <p className="muted small">Loading…</p>}
      {items && !items.length && <p className="muted small">Nothing waiting for review.</p>}
      {items?.map((it) => (
        <div key={it.id} className="review-row">
          <Link to={`/gallery/${it.id}`} className="review-thumb" title="Open in 3D">{it.thumbnail ? <img src={it.thumbnail} alt="" /> : null}</Link>
          <div className="review-body">
            <b>{it.title}</b>
            <span className="muted small">
              {it.area_sqft?.toLocaleString()} sq ft · {it.stories} {it.stories === 1 ? 'storey' : 'storeys'}
              {it.author_name ? ` · by ${it.author_name}` : ''} · sent {new Date(it.created_at).toLocaleDateString()}
            </span>
            {it.description && <span className="small">{it.description}</span>}
            <div className="row">
              <Link className="btn small" to={`/gallery/${it.id}`}>Open in 3D</Link>
              <button className="btn small primary" onClick={() => review(it, 'approved')}>Approve</button>
              <button className="btn small danger" onClick={() => review(it, 'rejected')}>Reject</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
