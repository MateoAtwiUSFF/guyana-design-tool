// The signed-in user's saved designs: open or delete.
import { useEffect, useState } from 'react';
import { useDesign } from '../state/design-store';
import { deleteMyDesign, listMyDesigns, loadMyDesign, type SavedDesign } from './api';

export function MyDesigns({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<SavedDesign[] | null>(null);
  const [error, setError] = useState('');
  const currentCloudId = useDesign((s) => s.design.cloudId);

  const refresh = () => listMyDesigns().then(setRows).catch((e: Error) => setError(e.message));
  useEffect(() => { void refresh(); }, []);

  const open = async (r: SavedDesign) => {
    const hasWork = useDesign.getState().design.stories.some((s) => s.walls.length > 0);
    if (r.id !== currentCloudId && hasWork && !confirm(`Open "${r.name}"? Changes to your current design that you haven't saved will be lost.`)) return;
    try {
      const d = await loadMyDesign(r.id);
      const st = useDesign.getState();
      st.load(d);
      st.setPicker(false);
      st.setView('2d');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const remove = async (r: SavedDesign) => {
    if (!confirm(`Delete "${r.name}" from your account? This can't be undone.`)) return;
    try {
      await deleteMyDesign(r.id);
      if (r.id === useDesign.getState().design.cloudId) useDesign.getState().setCloudId(undefined);
      void refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="bom-overlay" role="dialog" aria-modal="true" aria-label="My designs" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bom my-designs">
        <header className="bom-head">
          <div>
            <h2>My designs</h2>
            <p className="muted small">Saved to your account. Open them on any phone or computer.</p>
          </div>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </header>
        <div className="bom-scroll">
          {error && <p className="auth-error small pad">{error}</p>}
          {!rows && !error && <p className="muted pad">Loading…</p>}
          {rows && !rows.length && <p className="muted pad">Nothing saved yet. Use <b>Save</b> at the top to keep a design in your account.</p>}
          <div className="dgrid">
            {rows?.map((r) => (
              <div key={r.id} className={`dcard ${r.id === currentCloudId ? 'current' : ''}`}>
                <button className="dthumb" onClick={() => open(r)} aria-label={`Open ${r.name}`}>
                  {r.thumbnail ? <img src={r.thumbnail} alt="" /> : <span className="muted small">No walls yet</span>}
                </button>
                <div className="dbody">
                  <b>{r.name}</b>
                  <span className="muted small">{r.id === currentCloudId ? 'Open now · ' : ''}Saved {new Date(r.updated_at).toLocaleString()}</span>
                  <div className="row">
                    <button className="btn small primary" onClick={() => open(r)}>Open</button>
                    <button className="btn small danger" onClick={() => remove(r)}>Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
