// Finish level (Good / Better / Best) and what it includes.
// Simple mode: pick a level and see the specs. Advanced mode: change any
// material, add your own, and open the full materials list.
import { Fragment, useMemo, useState } from 'react';
import { buildBom, bomCsv } from '../estimator/bom';
import { CATEGORY_LABELS, type CatalogCategory, type CatalogItem, SLOT_CATEGORY, SLOT_LABELS, type SpecSlot, TRIM_TIERS, type TrimTier } from '../estimator/catalog';
import { type Estimate, estimate } from '../estimator/estimate';
import { formatGyd, usd } from '../estimator/money';
import type { Settings } from '../estimator/settings';
import { itemsOf, slotItem, trimOf } from '../estimator/specs';
import { uid } from '../model/factory';
import { setPreferredTier, useDesign, useEditMode } from '../state/design-store';

const SLOTS = Object.keys(SLOT_LABELS) as SpecSlot[];

export function SpecsPanel({ settings, onOpenBom }: { settings: Settings; onOpenBom: () => void }) {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const mode = useEditMode();
  const trim = trimOf(design);
  const fmt = (v: Estimate['totalUsd']) => formatGyd(v, settings.currency.gydPerUsd);

  // Price this house at each level so the choice is concrete.
  const prices = useMemo(() => {
    const out = {} as Record<TrimTier, string>;
    for (const t of TRIM_TIERS) {
      const e = estimate(settings, { ...design, specs: { trim: t } });
      out[t] = e.status === 'ok' ? fmt(e.totalUsd) : '—';
    }
    return out;
  }, [settings, design]); // eslint-disable-line react-hooks/exhaustive-deps

  const setTrim = (t: TrimTier) => { setPreferredTier(t); change((d) => { d.specs = { ...(d.specs ?? { trim: t }), trim: t }; }); };
  const setSlot = (slot: SpecSlot, id: string | undefined) =>
    change((d) => {
      d.specs = { ...(d.specs ?? { trim }) };
      if (id) d.specs[slot] = id;
      else delete d.specs[slot];
    });

  return (
    <div className="panel">
      <h2>Finish level</h2>
      <div className="tiers">
        {TRIM_TIERS.map((t) => (
          <button key={t} className={`tier ${trim === t ? 'on' : ''}`} onClick={() => setTrim(t)}>
            <b>{settings.trimTiers[t].label}</b>
            <span className="muted small">{settings.trimTiers[t].description}</span>
            <span className="tier-price">Estimate {prices[t]}</span>
          </button>
        ))}
      </div>

      <h3>What's included</h3>
      {mode === 'simple' ? (
        <ul className="spec-list">
          {SLOTS.map((slot) => {
            const item = slotItem(settings, design, slot);
            return (
              <li key={slot}>
                <span className="muted small">{SLOT_LABELS[slot]}</span>
                <b>{item?.name ?? '—'}</b>
              </li>
            );
          })}
          <li><span className="muted small">Outside walls</span><b>{itemsOf(settings, design, 'siding').find((i) => i.id === design.finishes.siding)?.name ?? '—'}</b></li>
          <li><span className="muted small">Roof</span><b>{itemsOf(settings, design, 'roofing').find((i) => i.id === design.finishes.roofing)?.name ?? '—'}</b></li>
        </ul>
      ) : (
        <div className="spec-edit">
          {SLOTS.map((slot) => {
            const def = settings.trimTiers[trim][slot];
            const defItem = itemsOf(settings, design, SLOT_CATEGORY[slot]).find((i) => i.id === def);
            return (
              <label key={slot} className="field">
                <span>{SLOT_LABELS[slot]}</span>
                <select value={design.specs?.[slot] ?? ''} onChange={(e) => setSlot(slot, e.target.value || undefined)}>
                  <option value="">{settings.trimTiers[trim].label} default: {defItem?.name ?? def}</option>
                  {itemsOf(settings, design, SLOT_CATEGORY[slot]).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </label>
            );
          })}
          <p className="muted small">Choose materials for one room or one outside wall by selecting it on the plan.</p>
          <CustomMaterials settings={settings} />
          <button className="btn primary" onClick={onOpenBom}>Open the materials list</button>
        </div>
      )}
      {mode === 'simple' && (
        <p className="notice small">
          Want to choose every material, add your own, and download the full materials list with prices? Open the designer on a
          computer and switch to <b>Advanced</b>.
        </p>
      )}
    </div>
  );
}

function CustomMaterials({ settings }: { settings: Settings }) {
  const design = useDesign((s) => s.design);
  const change = useDesign((s) => s.change);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'flooring' as CatalogCategory, perEach: false, priceGyd: '', labourGyd: '' });
  const rate = settings.currency.gydPerUsd;
  const add = () => {
    const price = Number(form.priceGyd), labour = Number(form.labourGyd || 0);
    if (!form.name.trim() || !(price >= 0)) return;
    const item: CatalogItem = {
      id: uid('custom'),
      name: form.name.trim(),
      category: form.category,
      measure: form.perEach ? 'each' : 'sqft',
      unit: form.perEach ? 'each' : 'sq ft',
      coverage: 1,
      materialUsd: price / rate,
      laborUsd: labour / rate,
      wastePct: form.perEach ? 0 : 0.1,
      note: 'Added by you',
    };
    change((d) => { d.customMaterials = [...(d.customMaterials ?? []), item]; });
    setForm({ ...form, name: '', priceGyd: '', labourGyd: '' });
    setOpen(false);
  };
  const mine = design.customMaterials ?? [];
  return (
    <div className="custom-materials">
      <h3>Your own materials</h3>
      {mine.length === 0 && <p className="muted small">Add a material you found (a tile, a door, a kitchen quote) with its price, then pick it for any surface.</p>}
      {mine.map((m) => (
        <div key={m.id} className="custom-row">
          <span><b>{m.name}</b> <span className="muted small">· {CATEGORY_LABELS[m.category]} · {formatGyd(usd(m.materialUsd), rate)} per {m.unit}</span></span>
          <button className="x" aria-label={`Remove ${m.name}`} onClick={() => change((d) => { d.customMaterials = (d.customMaterials ?? []).filter((x) => x.id !== m.id); })}>×</button>
        </div>
      ))}
      {open ? (
        <div className="fields">
          <label className="field"><span>Name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Teak-look tile" /></label>
          <label className="field">
            <span>Used for</span>
            <select value={form.category} onChange={(e) => { const c = e.target.value as CatalogCategory; setForm({ ...form, category: c, perEach: ['interior-door', 'kitchen', 'bathroom'].includes(c) }); }}>
              {(Object.keys(CATEGORY_LABELS) as CatalogCategory[]).filter((c) => c !== 'other').map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </select>
          </label>
          <label className="field"><span>Price, G$ per {form.perEach ? 'each' : 'sq ft'}</span><input type="number" inputMode="decimal" value={form.priceGyd} onChange={(e) => setForm({ ...form, priceGyd: e.target.value })} /></label>
          <label className="field"><span>Labour, G$ per {form.perEach ? 'each' : 'sq ft'}</span><input type="number" inputMode="decimal" value={form.labourGyd} onChange={(e) => setForm({ ...form, labourGyd: e.target.value })} /></label>
          <div className="row"><button className="btn primary small" onClick={add}>Add material</button><button className="btn ghost small" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      ) : (
        <button className="btn ghost small" onClick={() => setOpen(true)}>+ Add a material</button>
      )}
    </div>
  );
}

/** The full materials list, with a spreadsheet download. */
export function BomModal({ estimate: e, settings, name, onClose }: { estimate: Estimate; settings: Settings; name: string; onClose: () => void }) {
  const rows = useMemo(() => buildBom(e), [e]);
  const rate = settings.currency.gydPerUsd;
  const fmt = (v: Estimate['totalUsd']) => formatGyd(v, rate);
  const sections = [...new Set(rows.map((r) => r.section))];
  const download = () => {
    const blob = new Blob([bomCsv(rows, rate, name)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name || 'house'} - materials list.csv`;
    a.click();
  };
  return (
    <div className="bom-overlay" role="dialog" aria-modal="true" aria-label="Materials list">
      <div className="bom">
        <header className="bom-head">
          <div>
            <h2>Materials list</h2>
            <p className="muted small">{name} · every item priced from our price database · <b>estimate, subject to contractor</b></p>
          </div>
          <div className="row">
            <button className="btn primary" onClick={download}>Download spreadsheet (CSV)</button>
            <button className="btn" onClick={() => window.print()}>Print</button>
            <button className="btn ghost" onClick={onClose}>Close</button>
          </div>
        </header>
        <div className="bom-scroll">
          <table className="bom-table">
            <thead>
              <tr><th>Item</th><th className="num">Qty</th><th>Unit</th><th className="num">Unit price</th><th className="num">Material</th><th className="num">Labour</th><th className="num">Total</th></tr>
            </thead>
            <tbody>
              {sections.map((sec) => (
                <Fragment key={sec}>
                  <tr className="bom-sec"><td colSpan={7}>{sec}</td></tr>
                  {rows.filter((r) => r.section === sec).map((r, i) => (
                    <tr key={i}>
                      <td>{r.item}<div className="muted small">{r.note}</div></td>
                      <td className="num">{r.qty.toLocaleString()}</td>
                      <td>{r.unit}</td>
                      <td className="num">{r.unitPriceUsd ? fmt(r.unitPriceUsd) : ''}</td>
                      <td className="num">{fmt(r.materialUsd)}</td>
                      <td className="num">{fmt(r.laborUsd)}</td>
                      <td className="num"><b>{fmt(r.materialUsd.plus(r.laborUsd))}</b></td>
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="bom-total"><td colSpan={4}>Total (estimate)</td><td className="num">{fmt(e.materialUsd)}</td><td className="num">{fmt(e.laborUsd)}</td><td className="num">{fmt(e.totalUsd)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
