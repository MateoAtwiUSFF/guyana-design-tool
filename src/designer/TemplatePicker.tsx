// The start screen: pick one of the ready-made houses, or start from scratch.
import { useMemo, useState } from 'react';
import { estimate } from '../estimator/estimate';
import { formatGyd } from '../estimator/money';
import { newDesign } from '../model/factory';
import { Link } from 'react-router-dom';
import { useAuth } from '../cloud/auth-store';
import { cloudEnabled } from '../cloud/client';
import { useDesign } from '../state/design-store';
import { useSettings } from '../state/settings-store';
import { CATEGORIES, TEMPLATES, type TemplateInfo } from '../templates/catalog';

type Filter = 'All' | 'Modern' | 'Classic';

export function TemplatePicker({ firstVisit }: { firstVisit: boolean }) {
  const settings = useSettings((s) => s.settings);
  const { load, setPicker, setTool, setView } = useDesign.getState();
  const hasWork = useDesign((s) => s.design.stories.some((st) => st.walls.length > 0));
  const [filter, setFilter] = useState<Filter>('All');
  const user = useAuth((s) => s.user);

  // Price every design once with the current settings.
  const prices = useMemo(() => {
    const out: Record<string, string> = {};
    for (const t of TEMPLATES) {
      const e = estimate(settings, t.build());
      out[t.id] = e.status === 'ok' ? formatGyd(e.totalUsd, settings.currency.gydPerUsd) : '—';
    }
    return out;
  }, [settings]);

  const confirmReplace = () => firstVisit || !hasWork || confirm('Replace your current design? (Share or download it first if you want to keep it.)');

  const pick = (t: TemplateInfo) => {
    if (!confirmReplace()) return;
    load(t.build());
    setTool({ kind: 'select' });
    setView('2d');
    setPicker(false);
  };
  const scratch = () => {
    if (!confirmReplace()) return;
    load(newDesign(settings));
    setView('2d');
    setTool({ kind: 'rect' });
    setPicker(false);
  };

  return (
    <div className="picker" role="dialog" aria-modal="true" aria-label="Choose a starting design">
      <div className="picker-inner">
        <header className="picker-head">
          <div>
            <h1>Design your house</h1>
            <p className="muted">Start from one of our houses and make it yours, or draw your own from scratch. Every price is a steel-frame estimate in Guyana dollars, subject to contractor.</p>
          </div>
          {!firstVisit && <button className="picker-close" onClick={() => setPicker(false)} aria-label="Close">×</button>}
        </header>

        <div className="picker-bar">
          <button className="scratch" onClick={scratch}>
            <span className="plus">+</span>
            <span><b>Start from scratch</b><br /><span className="muted small">Draw your own walls</span></span>
          </button>
          {cloudEnabled && (
            <div className="picker-links">
              <button className="chip" onClick={() => (user ? useAuth.getState().setMyDesigns(true) : useAuth.getState().openSignIn('to open your saved designs'))}>My saved designs</button>
              <Link className="chip" to="/gallery">Community gallery</Link>
            </div>
          )}
          <div className="seg">
            {(['All', 'Modern', 'Classic'] as Filter[]).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'Classic' ? 'Classic Guyanese' : f}</button>
            ))}
          </div>
        </div>

        {CATEGORIES.map((cat) => {
          const list = TEMPLATES.filter((t) => t.category === cat && (filter === 'All' || t.style === filter));
          if (!list.length) return null;
          return (
            <section key={cat} className="picker-cat">
              <h2>{cat} <span className="muted small">· from {list[0]!.areaSqft.toLocaleString()} sq ft</span></h2>
              <div className="picker-grid">
                {list.map((t) => (
                  <button key={t.id} className="tcard" onClick={() => pick(t)}>
                    <span className="timg" style={{ backgroundImage: `url(/templates/${t.id}.jpg)` }}>
                      <span className={`badge ${t.style === 'Classic' ? 'classic' : ''}`}>{t.style === 'Classic' ? 'Classic Guyanese' : 'Modern'}</span>
                    </span>
                    <span className="tbody">
                      <b>{t.name}</b>
                      <span className="small">{t.areaSqft.toLocaleString()} sq ft · {t.beds} bed · {t.baths} bath · {t.storiesLabel}</span>
                      <span className="muted small">{t.blurb}</span>
                      <span className="tprice">Estimate {prices[t.id]} <span className="muted small">· subject to contractor</span></span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        <p className="muted small picker-foot">Designs follow the Ministry of Housing and Water / CH&PA house sizes. Estimates are a starting point, not a quote.</p>
      </div>
    </div>
  );
}
