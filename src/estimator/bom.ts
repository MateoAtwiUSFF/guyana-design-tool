// The materials list (bill of materials): every line of the estimate as
// something to buy, with steel framing broken into its parts.
import type { Estimate } from './estimate';
import { type Money, ZERO, toGyd } from './money';

export interface BomRow {
  section: string;
  item: string;
  qty: number;
  unit: string;
  /** Material price per purchase unit; null when the line is an allowance. */
  unitPriceUsd: Money | null;
  materialUsd: Money;
  laborUsd: Money;
  note: string;
}

const STEEL_LINE = (id: string) => id.startsWith('walls-') || id === 'roof-walls';

export const buildBom = (e: Estimate): BomRow[] => {
  const rows: BomRow[] = [];
  for (const s of e.sections) {
    if (s.id === 'framing') {
      // Steel parts, then the labour to install them.
      for (const p of e.parts) {
        rows.push({
          section: s.title, item: `${p.code} ${p.description}`, qty: Math.round(p.lft), unit: 'lft',
          unitPriceUsd: p.pricePerLftUsd, materialUsd: p.totalUsd, laborUsd: ZERO,
          note: `${p.pieces} pieces, cut to length; includes waste`,
        });
      }
      const steel = s.lines.filter((l) => STEEL_LINE(l.id));
      if (steel.length) {
        rows.push({
          section: s.title, item: 'Steel framing labour', qty: 1, unit: 'job', unitPriceUsd: null,
          materialUsd: ZERO, laborUsd: steel.reduce((a, l) => a.plus(l.laborUsd), ZERO),
          note: steel.map((l) => l.label).join('; '),
        });
      }
    }
    for (const l of s.lines) {
      if (s.id === 'framing' && STEEL_LINE(l.id)) continue;
      const qty = l.buy?.qty ?? l.qty;
      rows.push({
        section: s.title,
        item: l.buy ? `${l.buy.item}` : l.label,
        qty,
        unit: l.buy?.unit ?? l.unit,
        unitPriceUsd: l.buy ? l.buy.unitPriceUsd : qty > 0 && l.materialUsd.gt(0) ? l.materialUsd.div(qty) : null,
        materialUsd: l.materialUsd,
        laborUsd: l.laborUsd,
        note: l.buy ? `${l.label.split(':')[0]}: ${l.explain}` : l.explain,
      });
    }
  }
  return rows;
};

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV in Guyana dollars, ready for a spreadsheet. */
export const bomCsv = (rows: BomRow[], gydPerUsd: number, title: string): string => {
  const g = (m: Money) => Math.round(toGyd(m, gydPerUsd).toNumber());
  const lines = [
    [`${title}: materials list (estimate, subject to contractor). Prices in GYD.`],
    ['Section', 'Item', 'Quantity', 'Unit', 'Unit price (GYD)', 'Material (GYD)', 'Labour (GYD)', 'Total (GYD)', 'Notes'],
    ...rows.map((r) => [
      r.section, r.item, r.qty, r.unit, r.unitPriceUsd ? g(r.unitPriceUsd) : '', g(r.materialUsd), g(r.laborUsd), g(r.materialUsd.plus(r.laborUsd)), r.note,
    ]),
  ];
  const total = rows.reduce((a, r) => a.plus(r.materialUsd).plus(r.laborUsd), ZERO);
  lines.push(['', 'TOTAL', '', '', '', '', '', g(total), '']);
  return lines.map((l) => l.map(csvCell).join(',')).join('\n');
};
