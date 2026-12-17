// Admin: every estimator input, editable. Money is entered in USD and shown
// in both USD and GYD.
import { Fragment, useMemo, useRef, useState } from 'react';
import { CATEGORY_LABELS, type CatalogCategory, type CatalogItem, SLOT_CATEGORY, SLOT_LABELS, type SpecSlot, TRIM_TIERS } from '../estimator/catalog';
import { estimate, perSqft } from '../estimator/estimate';
import { formatGyd, formatUsd, usd } from '../estimator/money';
import { steelPricePerLft } from '../estimator/steel';
import { sampleDesign } from '../model/factory';
import { GalleryReview } from '../cloud/GalleryReview';
import { useAuth } from '../cloud/auth-store';
import { cloudEnabled } from '../cloud/client';
import { tierSpread } from '../templates/tier-pricing';
import { parseSettings, useSettings } from '../state/settings-store';

type Kind = 'usd' | 'pct' | 'ft' | 'in' | 'num' | 'lb';

function Num({ label, value, onChange, kind = 'num', help, rate, step }: { label: string; value: number; onChange: (v: number) => void; kind?: Kind; help?: string; rate: number; step?: number }) {
  const shown = kind === 'pct' ? +(value * 100).toFixed(4) : value;
  const unit = { usd: 'US$', pct: '%', ft: 'ft', in: 'in', num: '', lb: 'lb' }[kind];
  return (
    <label className="afield">
      <span className="alabel">{label}{help && <small>{help}</small>}</span>
      <span className="ainput">
        {kind === 'usd' && <i>{unit}</i>}
        <input
          type="number"
          step={step ?? (kind === 'usd' ? 0.01 : kind === 'pct' ? 0.5 : 0.1)}
          value={Number.isFinite(shown) ? shown : ''}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (!Number.isFinite(v)) return;
            onChange(kind === 'pct' ? v / 100 : v);
          }}
        />
        {kind !== 'usd' && unit && <i>{unit}</i>}
      </span>
      {kind === 'usd' && <span className="gyd">{formatGyd(usd(value || 0), rate)}</span>}
    </label>
  );
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="afield">
      <span className="alabel">{label}</span>
      <span className="ainput wide"><input value={value} onChange={(e) => onChange(e.target.value)} /></span>
    </label>
  );
}

function Check({ label, value, onChange, help }: { label: string; value: boolean; onChange: (v: boolean) => void; help?: string }) {
  return (
    <label className="afield check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="alabel">{label}{help && <small>{help}</small>}</span>
    </label>
  );
}

/** Only admins get the admin page; everyone else is asked to sign in or sent back. */
export function AdminPage() {
  const ready = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const isAdmin = useAuth((s) => s.isAdmin);
  const adminChecked = useAuth((s) => s.adminChecked);
  if (!cloudEnabled) return <AdminGate title="Admin is not available" text="The database is not connected, so there is no way to check who is an admin." />;
  if (!ready || (user && !adminChecked)) return <AdminGate title="Checking your access…" />;
  if (!user) {
    return (
      <AdminGate title="Admins only" text="Sign in with an admin account to change prices and review the gallery.">
        <button className="btn primary" onClick={() => useAuth.getState().openSignIn('to open the admin page')}>Sign in</button>
      </AdminGate>
    );
  }
  if (!isAdmin) return <AdminGate title="Admins only" text={`${user.email} is not an admin account.`} />;
  return <AdminEditor />;
}

function AdminGate({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="shared-msg admin-gate">
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      <div className="row">{children}<a className="btn" href="/">Back to the designer</a></div>
    </div>
  );
}

function PublishBar() {
  const draft = useSettings((s) => s.draft);
  const status = useSettings((s) => s.status);
  const publishedAt = useSettings((s) => s.publishedAt);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const publish = async () => {
    setBusy(true); setMsg('');
    const err = await useSettings.getState().publish();
    setBusy(false);
    setMsg(err ? `Could not publish: ${err}` : 'Published. Every visitor now gets these prices.');
  };
  const when = publishedAt ? new Date(publishedAt).toLocaleString() : null;
  return (
    <div className={`publish-bar ${draft ? 'is-draft' : ''}`}>
      <div>
        {draft ? (
          <b>Unpublished changes.</b>
        ) : (
          <b>{status === 'published' ? 'Live prices.' : status === 'loading' ? 'Loading the live prices…' : status === 'offline' ? 'Could not reach the database.' : 'Using the built-in prices.'}</b>
        )}{' '}
        <span className="small">
          {draft
            ? 'Only you see them (in this browser) until you publish.'
            : status === 'published' && when
              ? `Last published ${when}. Visitors see exactly these.`
              : status === 'defaults'
                ? 'Nothing has been published yet; visitors get the prices built into the app. Publish to make them editable for everyone.'
                : ''}
        </span>
        {msg && <div className="small">{msg}</div>}
      </div>
      <div className="row">
        {draft && <button className="btn" onClick={() => confirm('Throw away your unpublished changes?') && useSettings.getState().discard()}>Discard changes</button>}
        <button className="btn primary" disabled={busy || (!draft && status === 'published')} onClick={publish}>{busy ? 'Publishing…' : 'Publish to the site'}</button>
      </div>
    </div>
  );
}

function AdminEditor() {
  const settings = useSettings((s) => s.settings);
  const { update, reset, setSettings } = useSettings.getState();
  const rate = settings.currency.gydPerUsd;
  const fileRef = useRef<HTMLInputElement>(null);
  const u = update;
  const n = (props: Omit<Parameters<typeof Num>[0], 'rate'>) => <Num rate={rate} {...props} />;

  const preview = useMemo(() => estimate(settings, sampleDesign(settings)), [settings]);
  const codes = settings.steel.profiles.map((p) => p.code);
  const studCodes = codes.filter((c) => /S/.test(c.replace(/-.*/, '')));
  const trackCodes = codes.filter((c) => /T/.test(c.replace(/-.*/, '')));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `designer-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const importJson = async (f: File) => {
    try {
      setSettings(parseSettings(await f.text()));
    } catch {
      alert('That file is not a valid settings file.');
    }
  };

  return (
    <div className="admin">
      <header className="admin-head">
        <a href="/" className="brand"><span className="logo">GF</span><span className="brand-text">House Designer · Admin</span></a>
        <div className="row">
          <button className="btn" onClick={exportJson}>Export JSON</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import JSON</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          <button className="btn danger" onClick={() => confirm('Put every setting back to the built-in defaults? (Nothing changes for visitors until you publish.)') && reset()}>Reset to defaults</button>
        </div>
      </header>
      <PublishBar />

      <div className="admin-grid">
        <div className="admin-main">
          <Card title="Gallery review" note="Designs people sent to the community gallery. Nothing is public until approved.">
            <GalleryReview />
          </Card>

          <Card title="Currency">
            {n({ label: 'Guyana dollars per US dollar', value: rate, step: 0.5, onChange: (v) => u((s) => { s.currency.gydPerUsd = v; }), help: 'The app shows clients GYD only.' })}
          </Card>

          <Card title="Steel prices (ERP method)" note="Price per lft = (lb/ft × $/lb ÷ yield + lb/ft × overhead + roll-forming labour) ÷ (1 − margin). Same method as the USFF ERP's in-house roll-formed parts.">
            <table className="atable">
              <thead><tr><th>Mil</th><th>Label</th><th>Coil $/lb</th><th>GYD/lb</th><th>Yield %</th></tr></thead>
              <tbody>
                {Object.entries(settings.steel.gauges).map(([mil, g]) => (
                  <tr key={mil}>
                    <td>{mil}</td>
                    <td><input value={g.label} onChange={(e) => u((s) => { s.steel.gauges[mil]!.label = e.target.value; })} /></td>
                    <td><input type="number" step={0.01} value={g.pricePerLbUsd} onChange={(e) => u((s) => { s.steel.gauges[mil]!.pricePerLbUsd = Number(e.target.value); })} /></td>
                    <td className="gyd">{formatGyd(usd(g.pricePerLbUsd || 0), rate)}</td>
                    <td><input type="number" step={0.5} value={+(g.yield * 100).toFixed(3)} onChange={(e) => u((s) => { s.steel.gauges[mil]!.yield = Number(e.target.value) / 100; })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <AddGauge onAdd={(mil) => u((s) => { s.steel.gauges[mil] = { label: `${mil} mil`, pricePerLbUsd: 0.53, yield: 0.88 }; })} />
            {n({ label: 'Operational overhead', kind: 'usd', value: settings.steel.overheadPerLbUsd, onChange: (v) => u((s) => { s.steel.overheadPerLbUsd = v; }), help: 'per lb of steel' })}
            {n({ label: 'Roll-forming labour', kind: 'usd', step: 0.001, value: settings.steel.rollFormLaborPerLftUsd, onChange: (v) => u((s) => { s.steel.rollFormLaborPerLftUsd = v; }), help: 'per linear foot' })}
            {n({ label: 'Margin on steel parts', kind: 'pct', value: settings.steel.marginPct, onChange: (v) => u((s) => { s.steel.marginPct = v; }) })}

            <h4>Profiles</h4>
            <table className="atable">
              <thead><tr><th>Code</th><th>Description</th><th>Mil</th><th>lb/ft</th><th>Web in</th><th>Price/lft</th><th /></tr></thead>
              <tbody>
                {settings.steel.profiles.map((p, i) => {
                  let price = '—';
                  try {
                    const sp = steelPricePerLft(settings, p.code).pricePerLft;
                    price = `${formatUsd(sp)} / ${formatGyd(sp, rate)}`;
                  } catch { /* missing gauge */ }
                  const set = (fn: (x: typeof p) => void) => u((s) => fn(s.steel.profiles[i]!));
                  return (
                    <tr key={i}>
                      <td><input value={p.code} onChange={(e) => set((x) => { x.code = e.target.value.toUpperCase(); })} /></td>
                      <td><input value={p.description} onChange={(e) => set((x) => { x.description = e.target.value; })} /></td>
                      <td><input type="number" value={p.mil} onChange={(e) => set((x) => { x.mil = Number(e.target.value); })} /></td>
                      <td><input type="number" step={0.0001} value={p.weightPerFtLb} onChange={(e) => set((x) => { x.weightPerFtLb = Number(e.target.value); })} /></td>
                      <td><input type="number" step={0.125} value={p.webIn} onChange={(e) => set((x) => { x.webIn = Number(e.target.value); })} /></td>
                      <td className="gyd">{price}</td>
                      <td><button className="x" onClick={() => u((s) => { s.steel.profiles.splice(i, 1); })} aria-label="Remove">×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button className="btn ghost small" onClick={() => u((s) => { s.steel.profiles.push({ code: 'NEW', description: '', mil: 43, weightPerFtLb: 1, webIn: 3.625 }); })}>+ Add profile</button>
          </Card>

          <Card title="Wall framing">
            {n({ label: 'Stud spacing', kind: 'in', value: settings.framing.studSpacingIn, onChange: (v) => u((s) => { s.framing.studSpacingIn = v; }), help: 'on centre' })}
            {n({ label: 'Default wall height', kind: 'ft', value: settings.framing.defaultWallHeightFt, onChange: (v) => u((s) => { s.framing.defaultWallHeightFt = v; }) })}
            {n({ label: 'Tallest wall priced', kind: 'ft', value: settings.framing.maxWallHeightFt, onChange: (v) => u((s) => { s.framing.maxWallHeightFt = v; }), help: 'taller walls show "needs engineering"' })}
            {n({ label: 'Most stories priced', value: settings.framing.maxStoriesPriced, step: 1, onChange: (v) => u((s) => { s.framing.maxStoriesPriced = Math.round(v); }), help: 'more stories show "needs engineering"' })}
            <div className="afield">
              <span className="alabel">Studs each side of an opening<small>by number of stories</small></span>
              <span className="ainput">
                {settings.framing.openingStudsPerSideByStories.map((v, i) => (
                  <label key={i} className="mini">{i + 1} st.<input type="number" value={v} onChange={(e) => u((s) => { s.framing.openingStudsPerSideByStories[i] = Number(e.target.value); })} /></label>
                ))}
                <button className="btn ghost small" onClick={() => u((s) => { s.framing.openingStudsPerSideByStories.push(s.framing.openingStudsPerSideByStories.at(-1) ?? 2); })}>+</button>
              </span>
            </div>
            <Check label="Doors use the same opening rule as windows" value={settings.framing.openingRulesApplyToDoors} onChange={(v) => u((s) => { s.framing.openingRulesApplyToDoors = v; })} help="Off: doors get 1 stud each side, no header or cripples" />
            {n({ label: 'Box header studs', value: settings.framing.headerStuds, step: 1, onChange: (v) => u((s) => { s.framing.headerStuds = v; }) })}
            {n({ label: 'Box header tracks', value: settings.framing.headerTracks, step: 1, onChange: (v) => u((s) => { s.framing.headerTracks = v; }) })}
            {n({ label: 'Header bearing, each side', kind: 'in', value: settings.framing.headerBearingIn, onChange: (v) => u((s) => { s.framing.headerBearingIn = v; }) })}
            {n({ label: 'Sill tracks per window', value: settings.framing.sillTracks, step: 1, onChange: (v) => u((s) => { s.framing.sillTracks = v; }) })}
            {n({ label: 'Extra studs per corner', value: settings.framing.cornerExtraStuds, step: 1, onChange: (v) => u((s) => { s.framing.cornerExtraStuds = v; }) })}
            {n({ label: 'Extra studs per tee', value: settings.framing.teeExtraStuds, step: 1, onChange: (v) => u((s) => { s.framing.teeExtraStuds = v; }) })}
            <Check label="Back-to-back also doubles opening and corner studs" value={settings.framing.backToBackIncludesOpeningStuds} onChange={(v) => u((s) => { s.framing.backToBackIncludesOpeningStuds = v; })} />
            {n({ label: 'Waste', kind: 'pct', value: settings.framing.wastePct, onChange: (v) => u((s) => { s.framing.wastePct = v; }) })}
            {n({ label: 'Framing labour', kind: 'pct', value: settings.framing.laborPctOfMaterial, onChange: (v) => u((s) => { s.framing.laborPctOfMaterial = v; }), help: 'of framing material price' })}
          </Card>

          <Card title="Stud rules" note="The first rule matching the number of stories and the building width wins. Floor 1 is the ground floor; the last floor listed repeats for floors above it.">
            {settings.framing.studRules.map((r, i) => (
              <div key={i} className="rule">
                <div className="rule-head">
                  <input className="rule-name" value={r.name} onChange={(e) => u((s) => { s.framing.studRules[i]!.name = e.target.value; })} />
                  <button className="x" onClick={() => u((s) => { s.framing.studRules.splice(i, 1); })} aria-label="Remove rule">×</button>
                </div>
                <div className="row">
                  <label className="mini">Stories<input type="number" value={r.stories} onChange={(e) => u((s) => { s.framing.studRules[i]!.stories = Number(e.target.value); })} /></label>
                  <label className="mini">Max width ft<input type="number" placeholder="any" value={r.maxWidthFt ?? ''} onChange={(e) => u((s) => { s.framing.studRules[i]!.maxWidthFt = e.target.value === '' ? null : Number(e.target.value); })} /></label>
                  <button className="btn ghost small" disabled={i === 0} onClick={() => u((s) => { const [x] = s.framing.studRules.splice(i, 1); s.framing.studRules.splice(i - 1, 0, x!); })}>Move up</button>
                </div>
                {r.floors.map((f, j) => (
                  <div key={j} className="row floor-row">
                    <span>Floor {j + 1}</span>
                    <select value={f.stud} onChange={(e) => u((s) => { s.framing.studRules[i]!.floors[j]!.stud = e.target.value; })}>
                      {studCodes.map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <select value={f.track} onChange={(e) => u((s) => { s.framing.studRules[i]!.floors[j]!.track = e.target.value; })}>
                      {trackCodes.map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <label className="mini"><input type="checkbox" checked={f.backToBack} onChange={(e) => u((s) => { s.framing.studRules[i]!.floors[j]!.backToBack = e.target.checked; })} /> back-to-back</label>
                    {r.floors.length > 1 && <button className="x" onClick={() => u((s) => { s.framing.studRules[i]!.floors.splice(j, 1); })}>×</button>}
                  </div>
                ))}
                <button className="btn ghost small" onClick={() => u((s) => { const fl = s.framing.studRules[i]!.floors; fl.push({ ...fl[fl.length - 1]! }); })}>+ Floor</button>
              </div>
            ))}
            <button className="btn ghost small" onClick={() => u((s) => { s.framing.studRules.push({ name: 'New rule', stories: 1, maxWidthFt: null, floors: [{ stud: studCodes[0] ?? '', track: trackCodes[0] ?? '', backToBack: false }] }); })}>+ Add rule</button>
          </Card>

          <Card title="Floors and roofs">
            {n({ label: 'Joists up to span', kind: 'ft', value: settings.floorsAndRoofs.joistMaxSpanFt, onChange: (v) => u((s) => { s.floorsAndRoofs.joistMaxSpanFt = v; }), help: 'floors and flat roofs only; pitched roofs always use trusses' })}
            {n({ label: 'Joists, material only', kind: 'usd', value: settings.floorsAndRoofs.joistRateUsdPerSqft, onChange: (v) => u((s) => { s.floorsAndRoofs.joistRateUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Joist labour', kind: 'pct', value: settings.floorsAndRoofs.joistLaborPct, onChange: (v) => u((s) => { s.floorsAndRoofs.joistLaborPct = v; }), help: 'of joist price' })}
            <h4>Truss tiers <small className="muted">(material + assembly labour, per sq ft; a span exactly on a limit takes the lower rate)</small></h4>
            <table className="atable">
              <thead><tr><th>Span up to (ft)</th><th>US$/sq ft</th><th>GYD/sq ft</th><th /></tr></thead>
              <tbody>
                {settings.floorsAndRoofs.trussTiers.map((t, i) => (
                  <tr key={i}>
                    <td><input type="number" placeholder="no limit" value={t.maxSpanFt ?? ''} onChange={(e) => u((s) => { s.floorsAndRoofs.trussTiers[i]!.maxSpanFt = e.target.value === '' ? null : Number(e.target.value); })} /></td>
                    <td><input type="number" step={0.25} value={t.rateUsdPerSqft} onChange={(e) => u((s) => { s.floorsAndRoofs.trussTiers[i]!.rateUsdPerSqft = Number(e.target.value); })} /></td>
                    <td className="gyd">{formatGyd(usd(t.rateUsdPerSqft || 0), rate)}</td>
                    <td><button className="x" onClick={() => u((s) => { s.floorsAndRoofs.trussTiers.splice(i, 1); })}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn ghost small" onClick={() => u((s) => { s.floorsAndRoofs.trussTiers.push({ maxSpanFt: null, rateUsdPerSqft: 12 }); s.floorsAndRoofs.trussTiers.sort((a, b) => (a.maxSpanFt ?? Infinity) - (b.maxSpanFt ?? Infinity)); })}>+ Add tier</button>
            {n({ label: 'Truss install labour', kind: 'pct', value: settings.floorsAndRoofs.trussInstallLaborPct, onChange: (v) => u((s) => { s.floorsAndRoofs.trussInstallLaborPct = v; }), help: 'added on top of the truss price' })}
            <Check label="Price roof trusses on plan area including overhang" value={settings.floorsAndRoofs.roofAreaIncludesOverhang} onChange={(v) => u((s) => { s.floorsAndRoofs.roofAreaIncludesOverhang = v; })} />
          </Card>

          <Card title="Galleries, porches and columns" note="Galleries, porches and balconies are not counted as floor area. Raised ones are framed like a floor and get the deck surface and railing prices below.">
            {n({ label: 'Ground porch slab material', kind: 'usd', value: settings.porches.groundSlabMaterialUsdPerSqft, onChange: (v) => u((s) => { s.porches.groundSlabMaterialUsdPerSqft = v; }), help: 'per sq ft, porch beside a slab house' })}
            {n({ label: 'Ground porch slab labour', kind: 'usd', value: settings.porches.groundSlabLaborUsdPerSqft, onChange: (v) => u((s) => { s.porches.groundSlabLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Column material', kind: 'usd', value: settings.porches.columnMaterialUsdEach, onChange: (v) => u((s) => { s.porches.columnMaterialUsdEach = v; }), help: 'each, with footing: raised galleries, balconies, overhanging floors' })}
            {n({ label: 'Column labour', kind: 'usd', value: settings.porches.columnLaborUsdEach, onChange: (v) => u((s) => { s.porches.columnLaborUsdEach = v; }), help: 'each' })}
            {n({ label: 'Column spacing', kind: 'ft', value: settings.porches.columnSpacingFt, onChange: (v) => u((s) => { s.porches.columnSpacingFt = v; }) })}
            {n({ label: 'Fretwork material', kind: 'usd', value: settings.porches.fretworkMaterialUsdPerLft, onChange: (v) => u((s) => { s.porches.fretworkMaterialUsdPerLft = v; }), help: 'per linear foot' })}
            {n({ label: 'Fretwork labour', kind: 'usd', value: settings.porches.fretworkLaborUsdPerLft, onChange: (v) => u((s) => { s.porches.fretworkLaborUsdPerLft = v; }), help: 'per linear foot' })}
            {n({ label: 'Fretwork over each exterior door', kind: 'ft', value: settings.porches.fretworkPerDoorFt, onChange: (v) => u((s) => { s.porches.fretworkPerDoorFt = v; }) })}
          </Card>

          <Card title="Stairs">
            {n({ label: 'Riser height', kind: 'in', value: settings.stairs.riserIn, onChange: (v) => u((s) => { s.stairs.riserIn = v; }), help: 'used to count steps' })}
            {n({ label: 'Outside stair material', kind: 'usd', value: settings.stairs.exteriorMaterialUsdPerRiser, onChange: (v) => u((s) => { s.stairs.exteriorMaterialUsdPerRiser = v; }), help: 'per step' })}
            {n({ label: 'Outside stair labour', kind: 'usd', value: settings.stairs.exteriorLaborUsdPerRiser, onChange: (v) => u((s) => { s.stairs.exteriorLaborUsdPerRiser = v; }), help: 'per step' })}
            {n({ label: 'Inside stair material', kind: 'usd', value: settings.stairs.interiorMaterialUsdPerRiser, onChange: (v) => u((s) => { s.stairs.interiorMaterialUsdPerRiser = v; }), help: 'per step' })}
            {n({ label: 'Inside stair labour', kind: 'usd', value: settings.stairs.interiorLaborUsdPerRiser, onChange: (v) => u((s) => { s.stairs.interiorLaborUsdPerRiser = v; }), help: 'per step' })}
          </Card>

          <Card title="Carports">
            {n({ label: 'Structure material', kind: 'usd', value: settings.carports.structureMaterialUsdPerSqft, onChange: (v) => u((s) => { s.carports.structureMaterialUsdPerSqft = v; }), help: 'posts, beams and roof frame, per sq ft' })}
            {n({ label: 'Structure labour', kind: 'usd', value: settings.carports.structureLaborUsdPerSqft, onChange: (v) => u((s) => { s.carports.structureLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Slab material', kind: 'usd', value: settings.carports.slabMaterialUsdPerSqft, onChange: (v) => u((s) => { s.carports.slabMaterialUsdPerSqft = v; }), help: 'per sq ft; 0 leaves it out' })}
            {n({ label: 'Slab labour', kind: 'usd', value: settings.carports.slabLaborUsdPerSqft, onChange: (v) => u((s) => { s.carports.slabLaborUsdPerSqft = v; }), help: 'per sq ft' })}
          </Card>

          <Card title="Decks" note="Where an upper floor is smaller and the client picks a deck instead of a lower roof. Deck framing is priced like a floor.">
            {n({ label: 'Deck surface material', kind: 'usd', value: settings.decks.surfaceMaterialUsdPerSqft, onChange: (v) => u((s) => { s.decks.surfaceMaterialUsdPerSqft = v; }), help: 'waterproofing + walking surface, per sq ft' })}
            {n({ label: 'Deck surface labour', kind: 'usd', value: settings.decks.surfaceLaborUsdPerSqft, onChange: (v) => u((s) => { s.decks.surfaceLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Railing material', kind: 'usd', value: settings.decks.railingMaterialUsdPerLft, onChange: (v) => u((s) => { s.decks.railingMaterialUsdPerLft = v; }), help: 'per linear foot' })}
            {n({ label: 'Railing labour', kind: 'usd', value: settings.decks.railingLaborUsdPerLft, onChange: (v) => u((s) => { s.decks.railingLaborUsdPerLft = v; }), help: 'per linear foot' })}
          </Card>

          <Card title="Foundation">
            {n({ label: 'Slab material', kind: 'usd', value: settings.foundation.slabMaterialUsdPerSqft, onChange: (v) => u((s) => { s.foundation.slabMaterialUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Slab labour', kind: 'usd', value: settings.foundation.slabLaborUsdPerSqft, onChange: (v) => u((s) => { s.foundation.slabLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Footing material', kind: 'usd', value: settings.foundation.footingMaterialUsdPerLft, onChange: (v) => u((s) => { s.foundation.footingMaterialUsdPerLft = v; }), help: 'per lft of exterior wall' })}
            {n({ label: 'Footing labour', kind: 'usd', value: settings.foundation.footingLaborUsdPerLft, onChange: (v) => u((s) => { s.foundation.footingLaborUsdPerLft = v; }), help: 'per lft' })}
            {n({ label: 'Raised piers material', kind: 'usd', value: settings.foundation.raisedPiersMaterialUsdPerSqft, onChange: (v) => u((s) => { s.foundation.raisedPiersMaterialUsdPerSqft = v; }), help: 'per sq ft of footprint' })}
            {n({ label: 'Raised piers labour', kind: 'usd', value: settings.foundation.raisedPiersLaborUsdPerSqft, onChange: (v) => u((s) => { s.foundation.raisedPiersLaborUsdPerSqft = v; }), help: 'per sq ft' })}
          </Card>

          <Card title="Concrete and rebar" note="Used by the Concrete panel, sheet S-101 and the price of drawn columns, beams, slabs, footings and turndowns.">
            {n({ label: 'Concrete', kind: 'usd', value: settings.concrete.concreteUsdPerYd3, onChange: (v) => u((s) => { s.concrete.concreteUsdPerYd3 = v; }), help: 'per cubic yard' })}
            {n({ label: 'Placing labour', kind: 'usd', value: settings.concrete.placingLaborUsdPerYd3, onChange: (v) => u((s) => { s.concrete.placingLaborUsdPerYd3 = v; }), help: 'per cubic yard' })}
            {n({ label: 'Rebar', kind: 'usd', value: settings.concrete.rebarUsdPerLb, onChange: (v) => u((s) => { s.concrete.rebarUsdPerLb = v; }), help: 'per lb' })}
            {n({ label: 'Rebar labour', kind: 'usd', value: settings.concrete.rebarLaborUsdPerLb, onChange: (v) => u((s) => { s.concrete.rebarLaborUsdPerLb = v; }), help: 'per lb' })}
            {n({ label: 'Rebar stock length', kind: 'ft', value: settings.concrete.rebarStockFt, onChange: (v) => u((s) => { s.concrete.rebarStockFt = v; }) })}
            {n({ label: 'Rebar waste and laps', kind: 'pct', value: settings.concrete.rebarWaste, onChange: (v) => u((s) => { s.concrete.rebarWaste = v; }) })}
            {n({ label: 'Concrete waste', kind: 'pct', value: settings.concrete.concreteWaste, onChange: (v) => u((s) => { s.concrete.concreteWaste = v; }) })}
            {n({ label: 'House slab thickness', kind: 'in', value: settings.concrete.houseSlabIn, onChange: (v) => u((s) => { s.concrete.houseSlabIn = v; }) })}
            {n({ label: 'Perimeter footing width', kind: 'in', value: settings.concrete.perimeterFootingWidthIn, onChange: (v) => u((s) => { s.concrete.perimeterFootingWidthIn = v; }) })}
            {n({ label: 'Perimeter footing depth', kind: 'in', value: settings.concrete.perimeterFootingDepthIn, onChange: (v) => u((s) => { s.concrete.perimeterFootingDepthIn = v; }) })}
            {n({ label: 'Block length', kind: 'in', value: settings.concrete.blockLengthIn, onChange: (v) => u((s) => { s.concrete.blockLengthIn = v; }), help: 'for the block comparison' })}
            {n({ label: 'Block height', kind: 'in', value: settings.concrete.blockHeightIn, onChange: (v) => u((s) => { s.concrete.blockHeightIn = v; }) })}
            {n({ label: 'Block thickness', kind: 'in', value: settings.concrete.blockThicknessIn, onChange: (v) => u((s) => { s.concrete.blockThicknessIn = v; }) })}
            {n({ label: 'Block waste', kind: 'pct', value: settings.concrete.blockWaste, onChange: (v) => u((s) => { s.concrete.blockWaste = v; }) })}
          </Card>

          <Card title="Price database" note="Every material the takeoff can put on a surface. Material price is per purchase unit; labour is per sq ft (or each). 'Covers' is how many sq ft one purchase unit covers (1 when priced per sq ft). Siding and roofing options here are what clients choose from.">
            <PriceDatabase rate={rate} />
            <Text label="Trim colours (comma separated)" value={settings.finishes.trimColors.join(', ')} onChange={(v) => u((s) => { s.finishes.trimColors = v.split(',').map((x) => x.trim()).filter(Boolean); })} />
          </Card>

          <Card title="Finish levels" note="What each level (Good / Better / Best) puts on each surface. Clients in simple mode only choose the level; advanced users can override any surface.">
            <TrimLevels />
          </Card>

          <Card title="Concrete block comparison" note="Clients see what the same house would cost in concrete block with concrete floors. It swaps steel walls, framed floors and outside cladding for block walls, plaster and concrete slabs, on heavier foundations.">
            {n({ label: 'Block wall material', kind: 'usd', value: settings.concreteBlock.blockWallMaterialUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.blockWallMaterialUsdPerSqft = v; }), help: 'per sq ft of wall, incl. columns, beams, steel' })}
            {n({ label: 'Block wall labour', kind: 'usd', value: settings.concreteBlock.blockWallLaborUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.blockWallLaborUsdPerSqft = v; }), help: 'per sq ft of wall' })}
            {n({ label: 'Outside plaster material', kind: 'usd', value: settings.concreteBlock.plasterMaterialUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.plasterMaterialUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Outside plaster labour', kind: 'usd', value: settings.concreteBlock.plasterLaborUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.plasterLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Concrete floor slab material', kind: 'usd', value: settings.concreteBlock.concreteFloorMaterialUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.concreteFloorMaterialUsdPerSqft = v; }), help: 'per sq ft, upper and raised floors' })}
            {n({ label: 'Concrete floor slab labour', kind: 'usd', value: settings.concreteBlock.concreteFloorLaborUsdPerSqft, onChange: (v) => u((s) => { s.concreteBlock.concreteFloorLaborUsdPerSqft = v; }), help: 'per sq ft' })}
            {n({ label: 'Foundation factor', value: settings.concreteBlock.foundationFactor, step: 0.1, onChange: (v) => u((s) => { s.concreteBlock.foundationFactor = v; }), help: 'block houses need heavier foundations: × the steel-house foundation cost' })}
          </Card>

          <Card title="Windows and doors">
            <div className="afield">
              <span className="alabel">Window price by style<small>multiplies the window material price</small></span>
              <span className="ainput">
                {(['sliding', 'casement', 'jalousie', 'demerara', 'fixed'] as const).map((k) => (
                  <label key={k} className="mini">{k}<input type="number" step={0.05} value={settings.openings.windowStyleFactor[k]} onChange={(e) => u((s) => { s.openings.windowStyleFactor[k] = Number(e.target.value); })} /></label>
                ))}
              </span>
            </div>
            {n({ label: 'Double door factor', value: settings.openings.doubleDoorFactor, step: 0.1, onChange: (v) => u((s) => { s.openings.doubleDoorFactor = v; }), help: 'times a single exterior door' })}
            {n({ label: 'Glass sliding door', kind: 'usd', value: settings.openings.slidingDoorMaterialUsdEach, onChange: (v) => u((s) => { s.openings.slidingDoorMaterialUsdEach = v; }), help: 'material, each' })}
            {n({ label: 'Window material', kind: 'usd', value: settings.openings.windowMaterialUsdPerSqft, onChange: (v) => u((s) => { s.openings.windowMaterialUsdPerSqft = v; }), help: 'per sq ft of window' })}
            {n({ label: 'Window install', kind: 'usd', value: settings.openings.windowInstallUsdEach, onChange: (v) => u((s) => { s.openings.windowInstallUsdEach = v; }), help: 'each' })}
            {n({ label: 'Exterior door', kind: 'usd', value: settings.openings.exteriorDoorMaterialUsdEach, onChange: (v) => u((s) => { s.openings.exteriorDoorMaterialUsdEach = v; }), help: 'material, each' })}
            {n({ label: 'Door install', kind: 'usd', value: settings.openings.doorInstallUsdEach, onChange: (v) => u((s) => { s.openings.doorInstallUsdEach = v; }), help: 'each' })}
            {(['pocket', 'barn', 'bifold'] as const).map((k) => (
              <Fragment key={k}>
                {n({ label: `${k[0]!.toUpperCase()}${k.slice(1)} door extra, material`, kind: 'usd', value: settings.openings.doorHardware[k].materialUsd, onChange: (v) => u((s) => { s.openings.doorHardware[k].materialUsd = v; }), help: k === 'pocket' ? 'pocket frame kit, each' : k === 'barn' ? 'track and hardware, each' : 'hardware, each' })}
                {n({ label: `${k[0]!.toUpperCase()}${k.slice(1)} door extra, labour`, kind: 'usd', value: settings.openings.doorHardware[k].laborUsd, onChange: (v) => u((s) => { s.openings.doorHardware[k].laborUsd = v; }), help: 'each' })}
              </Fragment>
            ))}
            {n({ label: 'Cased opening, material', kind: 'usd', value: settings.openings.casedOpeningMaterialUsdEach, onChange: (v) => u((s) => { s.openings.casedOpeningMaterialUsdEach = v; }), help: 'trim, each' })}
            {n({ label: 'Cased opening, labour', kind: 'usd', value: settings.openings.casedOpeningLaborUsdEach, onChange: (v) => u((s) => { s.openings.casedOpeningLaborUsdEach = v; }), help: 'each' })}
            {n({ label: 'Arched opening factor', value: settings.openings.archedOpeningFactor, step: 0.1, onChange: (v) => u((s) => { s.openings.archedOpeningFactor = v; }), help: 'times a cased opening' })}
          </Card>

          <Card title="Allowances">
            {([
              ['electricalMaterialUsdPerSqft', 'Electrical material', 'per sq ft of floor'], ['electricalLaborUsdPerSqft', 'Electrical labour', 'per sq ft of floor'],
              ['plumbingMaterialUsdPerSqft', 'Plumbing material', 'per sq ft of floor'], ['plumbingLaborUsdPerSqft', 'Plumbing labour', 'per sq ft of floor'],
              ['waterStorageUsd', 'Water tank and pump', 'per house; 0 leaves it out'], ['septicUsd', 'Septic and soakaway', 'per house; 0 leaves it out'],
            ] as const).map(([k, label, help]) => n({ label, help, kind: 'usd', value: settings.allowances[k], onChange: (v) => u((s) => { s.allowances[k] = v; }) }))}
          </Card>

          <Card title="Learning links">
            <Text label="Website" value={settings.education.websiteUrl} onChange={(v) => u((s) => { s.education.websiteUrl = v; })} />
            <Text label="YouTube channel" value={settings.education.youtubeChannelUrl} onChange={(v) => u((s) => { s.education.youtubeChannelUrl = v; })} />
            <table className="atable">
              <thead><tr><th>YouTube ID</th><th>Title</th><th /></tr></thead>
              <tbody>
                {settings.education.videos.map((v, i) => (
                  <tr key={i}>
                    <td><input value={v.youtubeId} onChange={(e) => u((s) => { s.education.videos[i]!.youtubeId = e.target.value; })} /></td>
                    <td><input value={v.title} onChange={(e) => u((s) => { s.education.videos[i]!.title = e.target.value; })} /></td>
                    <td><button className="x" onClick={() => u((s) => { s.education.videos.splice(i, 1); })}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn ghost small" onClick={() => u((s) => { s.education.videos.push({ youtubeId: '', title: '', topic: 'general' }); })}>+ Add video</button>
          </Card>
        </div>

        <aside className="admin-preview">
          <Card title="Preview: sample 24 × 32 house">
            {preview.status === 'ok' ? (
              <>
                <div className="big">{formatGyd(preview.totalUsd, rate)}</div>
                <div className="muted">{formatUsd(preview.totalUsd)} · {formatGyd(perSqft(preview), rate)} ({formatUsd(perSqft(preview))}) per sq ft</div>
                {preview.concreteBlock && <div className="small">Concrete block version: {formatGyd(preview.concreteBlock.totalUsd, rate)} ({formatUsd(preview.concreteBlock.totalUsd)})</div>}
                <table className="atable compact">
                  <thead><tr><th /><th>USD</th><th>GYD</th></tr></thead>
                  <tbody>
                    {preview.sections.map((s) => (
                      <Fragment key={s.id}>
                        <tr className="sec"><td>{s.title}</td><td>{formatUsd(s.totalUsd)}</td><td>{formatGyd(s.totalUsd, rate)}</td></tr>
                        <tr><td className="indent">Material</td><td>{formatUsd(s.materialUsd)}</td><td>{formatGyd(s.materialUsd, rate)}</td></tr>
                        <tr><td className="indent">Labour</td><td>{formatUsd(s.laborUsd)}</td><td>{formatGyd(s.laborUsd, rate)}</td></tr>
                      </Fragment>
                    ))}
                  </tbody>
                </table>
                <h4>Steel parts</h4>
                <table className="atable compact">
                  <tbody>
                    {preview.parts.map((p) => (
                      <tr key={p.code}><td><code>{p.code}</code></td><td>{Math.round(p.lft)} lft</td><td>{formatUsd(p.totalUsd)}</td><td>{formatGyd(p.totalUsd, rate)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <p>{preview.messages.join(' ')}</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="acard">
      <h3>{title}</h3>
      {note && <p className="muted small">{note}</p>}
      {children}
    </section>
  );
}

function AddGauge({ onAdd }: { onAdd: (mil: string) => void }) {
  return (
    <button className="btn ghost small" onClick={() => { const m = prompt('Thickness in mils (e.g. 68):'); if (m && /^\d+$/.test(m)) onAdd(m); }}>
      + Add gauge
    </button>
  );
}

const CATS = Object.keys(CATEGORY_LABELS) as CatalogCategory[];

function PriceDatabase({ rate }: { rate: number }) {
  const settings = useSettings((s) => s.settings);
  const { update } = useSettings.getState();
  const [cat, setCat] = useState<CatalogCategory | 'all'>('all');
  const [q, setQ] = useState('');
  const rows = settings.catalog
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (cat === 'all' || item.category === cat) && item.name.toLowerCase().includes(q.toLowerCase()));
  const set = (index: number, fn: (i: CatalogItem) => void) => update((s) => fn(s.catalog[index]!));
  const used = new Set(TRIM_TIERS.flatMap((t) => Object.values(settings.trimTiers[t]).filter((v): v is string => typeof v === 'string')));
  return (
    <>
      <div className="row" style={{ marginBottom: 8 }}>
        <select value={cat} onChange={(e) => setCat(e.target.value as CatalogCategory | 'all')}>
          <option value="all">All categories ({settings.catalog.length})</option>
          {CATS.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]} ({settings.catalog.filter((i) => i.category === c).length})</option>)}
        </select>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <table className="atable">
        <thead>
          <tr><th>Name / note</th><th>Category</th><th>Measured per</th><th>Buy unit</th><th>Covers</th><th>Material US$ / unit</th><th>Labour US$ / measure</th><th>Waste %</th><th>GYD</th><th /></tr>
        </thead>
        <tbody>
          {rows.map(({ item, index }) => (
            <tr key={item.id}>
              <td>
                <input value={item.name} onChange={(e) => set(index, (i) => { i.name = e.target.value; })} />
                <input className="small" value={item.note} placeholder="Note shown to clients" onChange={(e) => set(index, (i) => { i.note = e.target.value; })} />
                <code className="small muted">{item.id}</code>
              </td>
              <td>
                <select value={item.category} onChange={(e) => set(index, (i) => { i.category = e.target.value as CatalogCategory; })}>
                  {CATS.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                </select>
                {(item.category === 'siding' || item.category === 'roofing') && <input type="color" value={item.color ?? '#dddddd'} onChange={(e) => set(index, (i) => { i.color = e.target.value; })} />}
              </td>
              <td>
                <select value={item.measure} onChange={(e) => set(index, (i) => { i.measure = e.target.value as CatalogItem['measure']; })}>
                  <option value="sqft">sq ft</option><option value="lft">lin ft</option><option value="each">each</option>
                </select>
              </td>
              <td><input value={item.unit} onChange={(e) => set(index, (i) => { i.unit = e.target.value; })} /></td>
              <td><input type="number" step={0.5} value={item.coverage} onChange={(e) => set(index, (i) => { i.coverage = Number(e.target.value) || 1; })} /></td>
              <td><input type="number" step={0.05} value={item.materialUsd} onChange={(e) => set(index, (i) => { i.materialUsd = Number(e.target.value); })} /></td>
              <td><input type="number" step={0.05} value={item.laborUsd} onChange={(e) => set(index, (i) => { i.laborUsd = Number(e.target.value); })} /></td>
              <td><input type="number" step={1} value={Math.round(item.wastePct * 100)} onChange={(e) => set(index, (i) => { i.wastePct = Number(e.target.value) / 100; })} /></td>
              <td className="gyd">{formatGyd(usd(item.materialUsd || 0), rate)}<br /><span className="muted">+{formatGyd(usd(item.laborUsd || 0), rate)} lab.</span></td>
              <td>
                <button className="x" disabled={used.has(item.id)} title={used.has(item.id) ? 'Used by a finish level: change the level first' : 'Remove'}
                  onClick={() => update((s) => { s.catalog.splice(index, 1); })}>×</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn ghost small" onClick={() => update((s) => {
        const category = cat === 'all' ? 'flooring' : cat;
        s.catalog.push({ id: `item-${Date.now().toString(36)}`, name: 'New material', category, measure: ['interior-door', 'kitchen', 'bathroom'].includes(category) ? 'each' : 'sqft', unit: 'sq ft', coverage: 1, materialUsd: 1, laborUsd: 1, wastePct: 0.08, note: '' });
      })}>+ Add material</button>
    </>
  );
}

function TrimLevels() {
  const settings = useSettings((s) => s.settings);
  const { update } = useSettings.getState();
  const slots = Object.keys(SLOT_LABELS) as SpecSlot[];
  return (
    <table className="atable">
      <thead>
        <tr><th>Surface</th>{TRIM_TIERS.map((t) => <th key={t}><input value={settings.trimTiers[t].label} onChange={(e) => update((s) => { s.trimTiers[t].label = e.target.value; })} /></th>)}</tr>
      </thead>
      <tbody>
        <tr>
          <td>Description</td>
          {TRIM_TIERS.map((t) => <td key={t}><input value={settings.trimTiers[t].description} onChange={(e) => update((s) => { s.trimTiers[t].description = e.target.value; })} /></td>)}
        </tr>
        {slots.map((slot) => (
          <tr key={slot}>
            <td>{SLOT_LABELS[slot]}</td>
            {TRIM_TIERS.map((t) => (
              <td key={t}>
                <select value={settings.trimTiers[t][slot]} onChange={(e) => update((s) => { s.trimTiers[t][slot] = e.target.value; })}>
                  {settings.catalog.filter((i) => i.category === SLOT_CATEGORY[slot]).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </td>
            ))}
          </tr>
        ))}
        {([
          ['servicesFactor', 'Electrical and plumbing ×', 1],
          ['utilitiesFactor', 'Water tank and septic ×', 1],
          ['laborFactor', 'Labour × (not framing)', 1],
          ['overheadPct', 'Builder overhead and profit %', 100],
        ] as const).map(([key, label, k]) => (
          <tr key={key}>
            <td>{label}</td>
            {TRIM_TIERS.map((t) => (
              <td key={t}>
                <input type="number" step={k === 100 ? 1 : 0.05} value={+(settings.trimTiers[t][key] * k).toFixed(3)} onChange={(e) => update((s) => { s.trimTiers[t][key] = Number(e.target.value) / k; })} />
              </td>
            ))}
          </tr>
        ))}
        <tr>
          <td>Typical price per sq ft</td>
          {TRIM_TIERS.map((t) => <td key={t} className="gyd">{tierSpread(settings, t)}</td>)}
        </tr>
      </tbody>
    </table>
  );
}
