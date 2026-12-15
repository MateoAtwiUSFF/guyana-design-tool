// The community gallery: designs people shared, approved by an admin.
// /gallery lists them; /gallery/:id shows one in 3D with its estimate.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { estimate } from '../estimator/estimate';
import { formatGyd } from '../estimator/money';
import type { Design } from '../model/types';
import { useDesign } from '../state/design-store';
import { useSettings } from '../state/settings-store';
import { deleteSubmission, type GalleryItem, listGallery, listMySubmissions, loadGalleryDesign } from './api';
import { useAuth } from './auth-store';
import { cloudEnabled } from './client';
import { AccountMenu } from './AccountControls';

const View3D = lazy(() => import('../three/View3D').then((m) => ({ default: m.View3D })));

const STATUS_LABEL = { pending: 'Waiting for review', approved: 'In the gallery', rejected: 'Not accepted' } as const;

function Head({ title }: { title?: string }) {
  return (
    <header className="topbar">
      <Link className="brand" to="/"><span className="logo">GF</span><span className="brand-text">House Designer</span></Link>
      {title && <div className="shared-title">{title}</div>}
      <div className="top-actions"><AccountMenu /></div>
    </header>
  );
}

function Card({ item, mine }: { item: GalleryItem; mine?: boolean }) {
  return (
    <Link className="tcard gcard" to={`/gallery/${item.id}`}>
      <span className="timg gthumb">
        {item.thumbnail ? <img src={item.thumbnail} alt="" /> : null}
        {mine && <span className={`badge status-${item.status}`}>{STATUS_LABEL[item.status]}</span>}
      </span>
      <span className="tbody">
        <b>{item.title}</b>
        <span className="small">
          {item.area_sqft ? `${item.area_sqft.toLocaleString()} sq ft` : ''}
          {item.stories ? ` · ${item.stories} ${item.stories === 1 ? 'storey' : 'storeys'}` : ''}
          {item.author_name ? ` · by ${item.author_name}` : ''}
        </span>
        {item.description && <span className="muted small gdesc">{item.description}</span>}
        {mine && item.status === 'rejected' && item.review_note && <span className="small auth-error">{item.review_note}</span>}
      </span>
    </Link>
  );
}

export function GalleryPage() {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [mine, setMine] = useState<GalleryItem[]>([]);
  const [error, setError] = useState('');
  const user = useAuth((s) => s.user);

  useEffect(() => {
    if (!cloudEnabled) return;
    listGallery().then(setItems).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!user) return setMine([]);
    listMySubmissions(user.id).then(setMine).catch(() => setMine([]));
  }, [user]);

  return (
    <div className="gallery-page">
      <Head />
      <main className="gallery-main">
        <div className="gallery-intro">
          <h1>Community gallery</h1>
          <p className="muted">Houses designed by people across Guyana. Open one to see it in 3D, then make a copy and change it to suit you. To add yours, open it in the designer and choose <b>Share → Add to the gallery</b>.</p>
          <Link className="btn primary" to="/">Design your own</Link>
        </div>
        {!cloudEnabled && <p className="notice">The gallery opens once accounts are switched on.</p>}
        {error && <p className="auth-error">{error}</p>}
        {mine.length > 0 && (
          <section className="picker-cat">
            <h2>Your submissions</h2>
            <div className="picker-grid">{mine.map((it) => <Card key={it.id} item={it} mine />)}</div>
          </section>
        )}
        {cloudEnabled && (
          <section className="picker-cat">
            <h2>Latest designs</h2>
            {!items && !error && <p className="muted">Loading…</p>}
            {items && !items.length && <p className="muted">No designs yet. Be the first to share yours.</p>}
            <div className="picker-grid">{items?.map((it) => <Card key={it.id} item={it} />)}</div>
          </section>
        )}
        <p className="legal-links small"><Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link></p>
      </main>
    </div>
  );
}

export function GalleryDesignPage() {
  const { id = '' } = useParams();
  const [data, setData] = useState<{ item: GalleryItem; design: Design } | null>(null);
  const [error, setError] = useState('');
  const settings = useSettings((s) => s.settings);
  const user = useAuth((s) => s.user);
  const isAdmin = useAuth((s) => s.isAdmin);
  const nav = useNavigate();
  useEffect(() => {
    if (!cloudEnabled) return setError('The gallery opens once accounts are switched on.');
    loadGalleryDesign(id).then(setData).catch(() => setError('This design is not in the gallery (it may be waiting for review, or was removed).'));
  }, [id, user]);
  const est = useMemo(() => (data ? estimate(settings, data.design) : null), [data, settings]);

  if (error) return <div className="gallery-page"><Head /><p className="shared-msg">{error} <Link to="/gallery">Back to the gallery</Link></p></div>;
  if (!data || !est) return <div className="gallery-page"><Head /><p className="shared-msg">Loading…</p></div>;
  const { item, design } = data;
  const copy = () => {
    const hasWork = useDesign.getState().design.stories.some((s) => s.walls.length > 0);
    if (hasWork && !confirm('Replace the design you are working on with a copy of this one?')) return;
    const st = useDesign.getState();
    st.load({ ...design, id: `copy_${Date.now()}`, name: `${item.title} (my copy)` });
    st.setPicker(false);
    st.setView('2d');
    nav('/');
  };
  const remove = async () => {
    if (!confirm('Remove this design from the gallery?')) return;
    await deleteSubmission(item.id).catch((e: Error) => alert(e.message));
    nav('/gallery');
  };
  return (
    <div className="shared">
      <Head title={item.title} />
      <main className="stage">
        <Suspense fallback={<div className="loading">Loading 3D…</div>}>
          <View3D design={design} />
        </Suspense>
      </main>
      <div className="shared-foot gallery-foot">
        <div>
          {item.status !== 'approved' && <span className={`badge status-${item.status}`}>{STATUS_LABEL[item.status]}</span>}
          <span className="muted small">Estimate · subject to contractor </span>
          <b>{est.status === 'ok' ? formatGyd(est.totalUsd, settings.currency.gydPerUsd) : 'Needs engineering'}</b>
          <span className="muted small"> · {Math.round(est.stats.floorAreaSqft)} sq ft{item.author_name ? ` · by ${item.author_name}` : ''}</span>
          {item.description && <p className="small gdesc-full">{item.description}</p>}
        </div>
        <div className="row">
          {(user?.id === item.owner_id || isAdmin) && <button className="btn small danger" onClick={remove}>Remove</button>}
          <Link className="btn small" to="/gallery">All designs</Link>
          <button className="btn primary small" onClick={copy}>Edit a copy</button>
        </div>
      </div>
    </div>
  );
}
