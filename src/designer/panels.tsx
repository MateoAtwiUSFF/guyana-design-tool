// Side/bottom panels: roof, finishes, cost estimate, learning, sharing.
import { GallerySubmit } from '../cloud/GallerySubmit';
import { useEffect, useMemo, useState } from 'react';
import type { Estimate } from '../estimator/estimate';
import { perSqft, SCOPE_ITEMS, type ScopeId, scopeOf } from '../estimator/estimate';
import { formatGyd } from '../estimator/money';
import type { Settings } from '../estimator/settings';
import { itemsOf } from '../estimator/specs';
import { DEFAULT_COVER } from '../model/factory';
import { exposedRects } from '../model/geometry';
import { OPPOSITE, PLAN_SIDES, sideOverhangs } from '../model/roof';
import type { PlanSide, RoofType } from '../model/types';
import { useDesign, useEditMode } from '../state/design-store';
import { facebookShareUrl, shareUrl, whatsappShareUrl } from '../state/share';
import { exportDrawingSet } from '../export/exportPdf';

const g = (s: Settings) => (v: Estimate['totalUsd']) => formatGyd(v, s.currency.gydPerUsd);

const SIDE_LABEL: Record<PlanSide, string> = { front: 'Front', back: 'Back', left: 'Left', right: 'Right' };

/** Mono-slope: which side is high, and the overhang on each side. */
function MonoSlopeControls() {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const r = design.roof;
  const high = r.highSide ?? 'back';
  const o = sideOverhangs(r);
  const low = OPPOSITE[high];
  const hint = (side: PlanSide) => (side === high ? ' (high side)' : side === low ? ' (low side, gutter)' : '');
  return (
    <>
      <span className="small">High side</span>
      <div className="seg small">
        {PLAN_SIDES.map((side) => (
          <button key={side} className={high === side ? 'on' : ''} onClick={() => change((d) => { d.roof.highSide = side; })}>{SIDE_LABEL[side]}</button>
        ))}
      </div>
      <h3>Overhang on each side</h3>
      {PLAN_SIDES.map((side) => (
        <Range
          key={side}
          label={`${SIDE_LABEL[side]}${hint(side)}`}
          value={o[side]}
          min={0}
          max={6}
          step={0.25}
          unit=" ft"
          onChange={(v) => change((d) => { d.roof.overhangs = { ...sideOverhangs(d.roof), [side]: v }; })}
        />
      ))}
      <p className="muted small">A deeper overhang on the sunny or rainy side shades windows and keeps walls dry. Front is the side at the bottom of the plan.</p>
    </>
  );
}

export function RoofPanel() {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const r = design.roof;
  const set = (fn: (x: typeof r) => void) => change((d) => fn(d.roof));
  const types: { id: RoofType; label: string; note: string }[] = [
    { id: 'gable', label: 'Gable', note: 'Two slopes meeting at a ridge, with triangle walls at the ends. Simple and good for rain.' },
    { id: 'hip', label: 'Hip', note: 'Slopes on all four sides. Stands up better to strong wind.' },
    { id: 'shed', label: 'Mono-slope', note: 'One slope from a high wall down to a low wall. Clean modern look, simple to frame, and all the rain runs off one side.' },
    { id: 'flat', label: 'Flat', note: 'Nearly flat, with a parapet wall around the edge. Modern look; needs a waterproof membrane.' },
  ];
  return (
    <div className="panel">
      <h2>Roof</h2>
      <div className="seg">
        {types.map((t) => (
          <button key={t.id} className={r.type === t.id ? 'on' : ''} onClick={() => set((x) => {
            // Mono-slopes are usually low: start at 3/12 when coming from a steeper roof.
            if (t.id === 'shed' && x.type !== 'shed' && x.pitch > 4) x.pitch = 3;
            x.type = t.id;
          })}>{t.label}</button>
        ))}
      </div>
      <p className="muted small">{types.find((t) => t.id === r.type)?.note}</p>
      {r.type !== 'flat' ? (
        <>
          <Range label="Pitch" value={r.pitch} min={r.type === 'shed' ? 1 : 2} max={r.type === 'shed' ? 8 : 12} step={0.5} unit="/12" onChange={(v) => set((x) => { x.pitch = v; })} />
          {r.type === 'shed' ? (
            <MonoSlopeControls />
          ) : (
            <Range label="Overhang" value={r.overhangFt} min={0} max={4} step={0.25} unit=" ft" onChange={(v) => set((x) => { x.overhangFt = v; })} />
          )}
          {r.type === 'gable' && (
            <div className="seg small">
              {(['auto', 'x', 'y'] as const).map((a) => (
                <button key={a} className={r.ridgeAxis === a ? 'on' : ''} onClick={() => set((x) => { x.ridgeAxis = a; })}>
                  {a === 'auto' ? 'Ridge: long side' : a === 'x' ? 'Ridge ↔' : 'Ridge ↕'}
                </button>
              ))}
            </div>
          )}
          <p className="muted small">Pitch is how many inches the roof rises for every 12 inches across. The overhang shades the walls and keeps rain off them.</p>
        </>
      ) : (
        <Range label="Parapet" value={r.parapetFt} min={0} max={5} step={0.5} unit=" ft" onChange={(v) => set((x) => { x.parapetFt = v; })} />
      )}
      <LowerCovers />
      <h3>Foundation</h3>
      <div className="seg">
        <button className={design.foundation === 'slab' ? 'on' : ''} onClick={() => change((d) => { d.foundation = 'slab'; })}>Slab on ground</button>
        <button className={design.foundation === 'raised' ? 'on' : ''} onClick={() => change((d) => { d.foundation = 'raised'; })}>Raised on piers</button>
      </div>
      <p className="muted small">A raised house sits on concrete piers, like many Guyana homes: safer in floods and cooler underneath.</p>
    </div>
  );
}

/** Where an upper floor is smaller, the floor below needs its own roof or a deck. */
function LowerCovers() {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const stories = design.stories.filter((st) => st.walls.length);
  const exposed = stories
    .slice(0, -1)
    .map((st, i) => ({ st, i, area: exposedRects(st, stories[i + 1]).reduce((a, r) => a + r.w * r.h, 0) }))
    .filter((x) => x.area > 1);
  if (stories.length < 2) return null;
  const setCover = (id: string, fn: (c: NonNullable<(typeof stories)[number]['cover']>) => void) =>
    change((d) => {
      const st = d.stories.find((x) => x.id === id)!;
      st.cover = { ...(st.cover ?? DEFAULT_COVER) };
      fn(st.cover);
    });
  return (
    <>
      <h3>Lower roof or deck</h3>
      {exposed.length === 0 ? (
        <p className="muted small">
          Make an upper floor smaller than the one below (drag its wall corners on the plan) and the uncovered part can get its own roof or become a deck.
        </p>
      ) : (
        exposed.map(({ st, i, area }) => {
          const c = st.cover ?? DEFAULT_COVER;
          return (
            <div key={st.id} className="lower-cover">
              <div className="small">Floor {i + 1}: {Math.round(area)} sq ft not covered by floor {i + 2}</div>
              <div className="seg">
                <button className={c.kind === 'roof' ? 'on' : ''} onClick={() => setCover(st.id, (x) => { x.kind = 'roof'; })}>Roof</button>
                <button className={c.kind === 'deck' ? 'on' : ''} onClick={() => setCover(st.id, (x) => { x.kind = 'deck'; })}>Deck</button>
              </div>
              {c.kind === 'roof' && design.roof.type !== 'flat' && (
                <Range label="Lean-to pitch" value={c.pitch} min={1} max={8} step={0.5} unit="/12" onChange={(v) => setCover(st.id, (x) => { x.pitch = v; })} />
              )}
              <p className="muted small">
                {c.kind === 'deck'
                  ? 'A walkable deck with a railing, framed like a floor. Great for a gallery or balcony.'
                  : design.roof.type === 'flat'
                    ? 'A flat roof, to match the main roof.'
                    : 'A lean-to roof sloping away from the floor above.'}
              </p>
            </div>
          );
        })
      )}
    </>
  );
}

function Range({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="range">
      <span>{label} <b>{value}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function FinishesPanel({ settings }: { settings: Settings }) {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const f = design.finishes;
  const set = (fn: (x: typeof f) => void) => change((d) => fn(d.finishes));
  const palette = ['#f2efe6', '#e8e2d4', '#dfe6ea', '#c9d9c3', '#f3d9b1', '#e9b8a5', '#b8c7d9', '#8fa4b8', '#6b7f6a', '#9c6b4e', '#ffffff', '#2f3a45'];
  const roofPalette = ['#9aa3a8', '#8b2e2a', '#2f5d3a', '#1f3a5f', '#4a4a4a', '#b5651d', '#d9d9d9'];
  return (
    <div className="panel">
      <h2>Exterior finishes</h2>
      <h3>Walls</h3>
      <div className="options">
        {itemsOf(settings, design, 'siding').map((o) => (
          <button key={o.id} className={`option ${f.siding === o.id ? 'on' : ''}`} onClick={() => set((x) => { x.siding = o.id; if (o.color) x.sidingColor = o.color; })}>
            <b>{o.name}</b>
            <span className="muted small">{o.note}</span>
          </button>
        ))}
      </div>
      <Swatches colors={palette} value={f.sidingColor} onPick={(c) => set((x) => { x.sidingColor = c; })} />
      <h3>Roof</h3>
      <div className="options">
        {itemsOf(settings, design, 'roofing').map((o) => (
          <button key={o.id} className={`option ${f.roofing === o.id ? 'on' : ''}`} onClick={() => set((x) => { x.roofing = o.id; if (o.color) x.roofColor = o.color; })}>
            <b>{o.name}</b>
            <span className="muted small">{o.note}</span>
          </button>
        ))}
      </div>
      <Swatches colors={roofPalette} value={f.roofColor} onPick={(c) => set((x) => { x.roofColor = c; })} />
      <h3>Trim</h3>
      <Swatches colors={settings.finishes.trimColors} value={f.trimColor} onPick={(c) => set((x) => { x.trimColor = c; })} />
      <label className="field check" style={{ marginTop: 14 }}>
        <input type="checkbox" checked={!!design.fretwork} onChange={(e) => change((d) => { d.fretwork = e.target.checked; })} />
        <span><b>Fretwork</b>: classic Guyanese decorative trim on galleries and over doors</span>
      </label>
    </div>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c} className={`sw ${c.toLowerCase() === value.toLowerCase() ? 'on' : ''}`} style={{ background: c }} onClick={() => onPick(c)} aria-label={`Colour ${c}`} />
      ))}
      <label className="sw custom" title="Pick any colour">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  );
}

/**
 * What the price includes. Simple mode lists it; advanced mode lets the
 * client switch parts of the job off (e.g. they already have a septic tank).
 */
function IncludedList({ estimate: e, settings }: { estimate: Estimate; settings: Settings }) {
  const mode = useEditMode();
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const off = new Set(design.specs?.exclude ?? []);
  const present = SCOPE_ITEMS.filter((it) => off.has(it.id) || e.sections.some((sec) => sec.lines.some((l) => scopeOf(sec.id, l.id) === it.id)));
  const toggle = (id: ScopeId, on: boolean) =>
    change((d) => {
      const ex = new Set(d.specs?.exclude ?? []);
      if (on) ex.delete(id); else ex.add(id);
      d.specs = { ...(d.specs ?? { trim: 'pleasant' }), exclude: [...ex] };
    });
  const tier = settings.trimTiers[design.specs?.trim ?? 'comfortable']?.label ?? '';
  const core = ['Steel frame: walls, floors and roof trusses', 'Roof covering and outside wall cladding', 'Porches, galleries, stairs and carports as drawn'];
  if (mode === 'advanced') {
    return (
      <div className="included">
        <h3>What's in the price ({tier})</h3>
        <ul>
          {core.map((c) => <li key={c}><span className="tick">✓</span>{c}</li>)}
          {present.map((it) => (
            <li key={it.id}>
              <label><input type="checkbox" checked={!off.has(it.id)} onChange={(ev) => toggle(it.id, ev.target.checked)} />{it.label}</label>
            </li>
          ))}
        </ul>
        <p className="muted small">Untick anything you already have or will arrange yourself, and it comes out of the estimate.</p>
      </div>
    );
  }
  const included = present.filter((it) => !off.has(it.id));
  const left = present.filter((it) => off.has(it.id));
  return (
    <div className="included">
      <h3>All-in price includes ({tier})</h3>
      <ul>
        {core.map((c) => <li key={c}><span className="tick">✓</span>{c}</li>)}
        {included.map((it) => <li key={it.id}><span className="tick">✓</span>{it.included}</li>)}
      </ul>
      {left.length > 0 && (
        <div className="not-in small muted">Not included (turned off in advanced mode): {left.map((it) => it.label).join(', ')}</div>
      )}
    </div>
  );
}

export function EstimatePanel({ estimate: e, settings }: { estimate: Estimate; settings: Settings }) {
  const fmt = g(settings);
  const [open, setOpen] = useState<string | null>('framing');
  const [showParts, setShowParts] = useState(false);
  if (e.status === 'empty') return <div className="panel"><h2>Cost estimate</h2><p className="muted">{e.messages[0]}</p></div>;
  if (e.status === 'engineering-required') {
    return (
      <div className="panel">
        <h2>Cost estimate</h2>
        <div className="notice">{e.messages.map((m) => <p key={m}>{m}</p>)}</div>
        <a className="btn primary" href={`${settings.education.websiteUrl}/contact/`} target="_blank" rel="noreferrer">Contact us</a>
      </div>
    );
  }
  return (
    <div className="panel">
      <h2>Estimated price</h2>
      <div className="total-card">
        <div className="est-label">Estimate · steel frame</div>
        <div className="big">{fmt(e.totalUsd)}</div>
        <div className="muted small">
          {Math.round(e.stats.floorAreaSqft).toLocaleString()} sq ft · {fmt(perSqft(e))} per sq ft · {e.stats.stories} {e.stats.stories === 1 ? 'story' : 'stories'}
        </div>
        <div className="split">
          <span>Material <b>{fmt(e.materialUsd)}</b></span>
          <span>Labour <b>{fmt(e.laborUsd)}</b></span>
        </div>
        <div className="subject">Subject to contractor: this is an estimate, not a quote.</div>
      </div>
      <IncludedList estimate={e} settings={settings} />
      {e.concreteBlock && (
        <div className="compare-card">
          <div className="small muted">The same house in concrete block with concrete floors</div>
          <div className="compare-row">
            <b>About {fmt(e.concreteBlock.totalUsd)}</b>
            {e.concreteBlock.totalUsd.gt(e.totalUsd) && (
              <span className="save">Steel saves about {fmt(e.concreteBlock.totalUsd.minus(e.totalUsd))}</span>
            )}
          </div>
          <details>
            <summary className="small">How this is worked out</summary>
            <ul className="small muted">{e.concreteBlock.explain.map((x) => <li key={x}>{x}</li>)}</ul>
          </details>
        </div>
      )}
      {e.sections.map((s) => (
        <section key={s.id} className="est-section">
          <button className="est-head" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
            <span>{s.title}</span>
            <b>{fmt(s.totalUsd)}</b>
          </button>
          {open === s.id && (
            <>
              <div className="est-sub muted small">Material {fmt(s.materialUsd)} · Labour {fmt(s.laborUsd)}</div>
              <table className="est-table">
                <tbody>
                  {s.lines.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <div>{l.label}</div>
                        <div className="muted small">{l.qty.toLocaleString()} {l.unit} · {l.explain}</div>
                      </td>
                      <td className="num">
                        {fmt(l.materialUsd.plus(l.laborUsd))}
                        <div className="muted small">M {fmt(l.materialUsd)}<br />L {fmt(l.laborUsd)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {s.id === 'framing' && (
                <div className="framing-extra">
                  <p className="small">Framing rule: <b>{e.stats.studRule}</b> · about {Math.round(e.stats.steelWeightLb).toLocaleString()} lb of steel</p>
                  <button className="btn ghost small" onClick={() => setShowParts(!showParts)}>{showParts ? 'Hide' : 'Show'} steel parts list</button>
                  {showParts && (
                    <table className="parts">
                      <thead><tr><th>Part</th><th>Pieces</th><th>Lin. ft</th><th>Price</th></tr></thead>
                      <tbody>
                        {e.parts.map((p) => (
                          <tr key={p.code}>
                            <td><code>{p.code}</code><div className="muted small">{p.description}</div></td>
                            <td className="num">{p.pieces}</td>
                            <td className="num">{Math.round(p.lft).toLocaleString()}</td>
                            <td className="num">{fmt(p.totalUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      ))}
      <p className="muted small"><b>All prices are estimates, subject to contractor.</b> Prices change; land, permits, site work and VAT are not included. Talk to Frames and Supplies (Guyana) or your contractor for a firm price.</p>
    </div>
  );
}

export function LearnPanel({ settings }: { settings: Settings }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <div className="panel">
      <h2>Learn steel framing</h2>
      <div className="tips">
        <div className="tip"><b>16" on centre</b><p>Studs stand every 16 inches, measured centre to centre. Sheets of board are 48" wide, so every edge lands on a stud.</p></div>
        <div className="tip"><b>Reading a part code</b><p><code>362S162-33</code>: 3.62" deep web, <b>S</b>tud, 1.62" flange, 33 mil (20 gauge) steel. <b>T</b> means track, the channel that holds studs at top and bottom.</p></div>
        <div className="tip"><b>Gauge</b><p>A lower gauge number is thicker steel. 20 ga (33 mil) suits one story; 18 ga (43 mil) carries two stories; three stories use 6" studs, doubled on the ground floor.</p></div>
        <div className="tip"><b>Openings</b><p>Every window and door is framed with extra studs each side, a box header (2 studs + 2 tracks) to carry the load across, and short cripple studs above and below.</p></div>
        <div className="tip"><b>Joists or trusses?</b><p>Short spans (15 ft or less) can use joists. Longer spans need trusses: triangles of steel that carry the load to the outside walls.</p></div>
        <div className="tip"><b>Why steel in Guyana?</b><p>Steel does not rot, feed termites or burn, stays straight in humidity, and goes up fast.</p></div>
      </div>
      <h3>Videos</h3>
      <div className="videos">
        {settings.education.videos.map((v) => (
          <div key={v.youtubeId} className="video">
            {playing === v.youtubeId ? (
              <iframe src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1`} title={v.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            ) : (
              <button className="thumb" onClick={() => setPlaying(v.youtubeId)} style={{ backgroundImage: `url(https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg)` }} aria-label={`Play ${v.title}`}>
                <span>▶</span>
              </button>
            )}
            <div className="small">{v.title}</div>
          </div>
        ))}
      </div>
      <p>
        <a href={settings.education.websiteUrl} target="_blank" rel="noreferrer">guyanaframe.com</a> ·{' '}
        <a href={settings.education.youtubeChannelUrl} target="_blank" rel="noreferrer">US Frame Factory on YouTube</a>
      </p>
    </div>
  );
}

export function SharePanel({ estimate, settings }: { estimate: Estimate; settings: Settings }) {
  const design = useDesign((s) => s.design);
  const [url, setUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    shareUrl(design).then((u) => alive && setUrl(u)).catch(() => {});
    return () => { alive = false; };
  }, [design]);
  const text = useMemo(
    () => `I designed my house: ${Math.round(estimate.stats.floorAreaSqft)} sq ft${estimate.status === 'ok' ? `, estimated at ${formatGyd(estimate.totalUsd, settings.currency.gydPerUsd)} (subject to contractor)` : ''}.`,
    [estimate, settings],
  );
  return (
    <div className="panel">
      <h2>Share</h2>
      <p className="muted small">Anyone with the link can see your house in 3D and copy it. No account needed.</p>
      <div className="share-btns">
        <a className="btn fb" href={url ? facebookShareUrl(url) : undefined} target="_blank" rel="noreferrer">Share on Facebook</a>
        <a className="btn wa" href={url ? whatsappShareUrl(url, text) : undefined} target="_blank" rel="noreferrer">Send on WhatsApp</a>
        <button className="btn" disabled={!url} onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </div>
      <p className="muted small">For TikTok or Reels, open the 3D view and tap <b>Fly-around video</b>.</p>
      <h3>Drawings</h3>
      <button className="btn" disabled={estimate.status !== 'ok'} onClick={() => exportDrawingSet(design, settings, estimate)}>Download drawing set (PDF)</button>
      <p className="muted small">Cover sheet, floor plans, four elevations, roof plan and door, window and room schedules, ready to print on 11 × 17 paper. Open the 3D view first to put a 3D picture on the cover.</p>
      <GallerySubmit settings={settings} />
    </div>
  );
}
