// Live takeoff & pricing, by model layer: the estimate's own lines (quantities measured from the drawing: SF of
// floors / walls / roof, LF of trim and roof edges, counts of doors, windows and products; and with "framing,
// foundation & MEP" on, Studio's structure lines) × unit prices.
//
// Where a price comes from (never made up):
//   • typed for this plan in the pricing panel (project.unitPrices, or a Studio rate: settings.sysRates),
//   • the CRM: a catalog product linked to the CRM's Rate Book / Products / Labor Rates (crmui.js),
//   • the catalog: a price a person typed in 📦 Catalog,
//   • an imported price list (Xactimate / supplier).
// A starting placeholder price is not a price: the line shows "— no price", adds $0 and is counted as missing.
import { LAYERS } from './layers.js';
import { systemOfLine, isFixture } from './systems.js';
import { findProduct } from './catalog.js';
import { planPrice } from './takeoff.js';

export const PRICE_GROUPS = [...LAYERS.filter(l => l.id !== 'notes').map(l => ({ id: l.id, name: l.name, color: l.color })), { id: 'other', name: 'Demolition & other', color: '#9aa4b1' }];

const SYS_LAYER = { site: 'found', found: 'found', rebar: 'found', slab: 'found', ugp: 'mep', frame: 'frame', intfr: 'frame', extfr: 'frame', deck: 'frame', roof: 'roof', env: 'walls', win: 'walls', dry: 'walls', hvac: 'mep', plumb: 'mep', elec: 'mep', fire: 'mep', ceil: 'finish', fin: 'finish', land: 'site' };

// The layer an estimate line belongs to.
export function lineLayer(l, catalog) {
  if (l.category === 'structure') return SYS_LAYER[l.sys] || 'frame';
  const p = l.productId ? findProduct(catalog, l.productId) : null;
  if (/demo|tear.?off|haul|dump/i.test((l.productId || '') + ' ' + (l.name || '')) && l.category !== 'roofing') return 'other';
  if (['cabinet', 'countertop', 'appliance', 'furniture'].includes(l.category) && !/hvac|furnace|condens|air hand/i.test((l.productId || '') + ' ' + (l.name || ''))) return 'furn';
  if (p && isFixture(p) && p.category !== 'plumbing') return 'furn';
  if (l.category === 'door' || l.category === 'window' || l.category === 'commercial') return 'walls';
  if (l.category === 'paint' && /ceil/i.test(l.name || '')) return 'finish';
  if (l.category === 'paint') return 'walls';
  const sys = systemOfLine(l, catalog);
  if (sys === 'plumb') return p && p.category === 'plumbing' && isFixture(p) ? 'furn' : 'mep';
  return SYS_LAYER[sys] || 'other';
}

// Where a line's price came from, in words, or '' when it has none.
export function priceSource(l, P, catalog) {
  if (l.needPrice) return '';
  if (l.priced === 'plan') return 'typed for this plan';
  if (l.priced === 'list') return 'price list';
  if (l.extraId) return 'typed on the line';
  if (l.category === 'structure') { const typed = P.settings && P.settings.sysRates && P.settings.sysRates[l.rateKey]; return typed != null && typed !== '' ? 'Studio rate typed for this plan' : 'CRM rate'; }
  const p = l.productId ? findProduct(catalog, l.productId) : null;
  if (p && p.crm && (p.crm.mat || p.crm.lab)) return 'CRM price';
  return 'catalog price';
}

// { groups: [{ id, name, color, lines, subtotal, missing }], direct, missing, priced, totals, lines }
export function pricingByLayer(P, catalog, takeoff) {
  const T = takeoff, groups = PRICE_GROUPS.map(g => ({ ...g, lines: [], subtotal: 0, missing: 0 }));
  const byId = Object.fromEntries(groups.map(g => [g.id, g]));
  (T.lines || []).forEach(l => {
    const g = byId[lineLayer(l, catalog)] || byId.other;
    const missing = !!l.needPrice || !(l.total > 0);
    g.lines.push({ ...l, missing, unitPrice: l.qty ? (missing ? null : l.total / l.qty) : null, from: priceSource(l, P, catalog), planUnit: l.productId ? planPrice(P, l.productId) : null });
    if (missing) g.missing++; else g.subtotal += l.total;
  });
  const used = groups.filter(g => g.lines.length);
  const missing = used.reduce((a, g) => a + g.missing, 0), lines = used.reduce((a, g) => a + g.lines.length, 0);
  const direct = used.reduce((a, g) => a + g.subtotal, 0);
  return { groups: used, direct, missing, priced: lines - missing, lines, totals: T.totals };
}
