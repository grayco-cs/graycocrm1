// designbudget.js — patch DESIGNPRICE (owner 12/24): the design as one counted list for the CRM's budget price sheet: every cabinet by its width, every sink,
// light and door once, floors, tops and tile by their real size. No price is in here: the CRM page that holds PlanBuilder adds the list up
// (index.html patch DESIGNPRICE, window._gcDesignRough) and only for people who may see that sheet. The contract: docs/DESIGN-PRICING.md.
import { selections, roomOf } from './room-core.js';
import { findProduct } from './catalog.js';
import * as OD from './outdoor-core.js';
const arr = v => Array.isArray(v) ? v : [], r2 = v => Math.round(v * 100) / 100, gone = i => i.phase === 'existing' || i.phase === 'demo';
/** the whole drawing. RL = roomlist.js (patch ROOMLIST), the one list of a designed room: kitchens, baths and every room with cabinets or fixtures come
    from it; the other rooms and everything outdoors from here. Without RL (it is not in this version yet) all of it is counted here. */
export function budgetItems(P, catalog, RL) {
  if (!RL || typeof RL.roomLists !== 'function') return listItems(P, catalog); const lists = RL.roomLists(P, catalog), ids = new Set(lists.map(l => l.room.id).filter(Boolean)), loose = lists.some(l => !l.room.id), at = lists.some(l => l.room.space === 'attic'), rows = lists.flatMap(l => l.rows), ops = new Set(rows.filter(r => /^(Door|Window)$/.test(r.part)).map(r => r.id));
  const rest = { ...P, levels: arr(P.levels).map(L => ({ ...L, rooms: arr(L.rooms).filter(r => !ids.has(r.id)).map(r => at && r.attic ? { ...r, floorId: '', wallFinishId: '' } : r), runs: [], items: arr(L.items).filter(i => { if (i.od) return true; const r = roomOf(L, i); return r ? !ids.has(r.id) : !(loose && (i.run || i.look)); }), openings: arr(L.openings).filter(o => !ops.has(o.productId)) })) };
  /* "part" is the design tool's own word for the piece; the sheet has its own */
  return rows.map(({ part, ...r }) => ({ id: r.id, q: r.q, unit: r.unit, w: r.w, d: r.d, h: r.h, k: r.k, in: r.in, cab: r.cab, island: r.island || undefined, wet: r.wet })).concat(at ? atticShell(P) : [], listItems(rest, catalog));
}
/* the finished attic comes as one list (space 'attic'): its floors, slopes and built-ins. Insulation, drywall and paint are per square foot of attic room:
   every room once, a room that stands inside a bigger one not twice, the stair opening not at all */
function atticShell(P) {
  const box = r => { const x = r.points.map(p => p.x), y = r.points.map(p => p.y), a = Math.min(...x), b = Math.min(...y); return { x: a, y: b, w: Math.max(...x) - a, d: Math.max(...y) - b }; }, R = arr(P.levels).flatMap(L => arr(L.rooms)).filter(r => r.attic && !gone(r) && arr(r.points).length > 2).map(r => ({ k: r.attic.kind, ...box(r) })), hit = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y));
  const q = R.filter(r => r.k !== 'stair').reduce((s, r) => s + Math.max(0, r.w * r.d - R.filter(o => o !== r && o.w * o.d < r.w * r.d).reduce((t, o) => t + hit(r, o), 0)), 0); return q > 0 ? [{ id: 'a.room', lv: 'g', q: r2(q), unit: 'SF' }] : [];
}
/* [{ id, q, unit, w, d, h, k, in, cab, wet, whole, … }] for GCDesignCore.planLines */
function listItems(P, catalog) {
  const out = [], find = id => findProduct(catalog, id) || catalog.find(p => p.id === id);
  arr(P.levels).forEach(L => {
    arr(L.items).forEach(i => {
      if (gone(i)) return; const p = find(i.productId), K = i.look || {}; if (!p) return;
      if (i.od) return outdoor(P, L, i, catalog, out);
      if (i.run && (/^cab-/.test(p.id) || /^rd-(corner|oven-tower|pantry|filler|panel)/.test(p.id))) out.push({ id: p.id, q: 1, unit: 'EA', k: K.k || (/^rd-/.test(p.id) ? p.id.replace(/^rd-(corner-)?/, '').replace('base', 'corner').replace('wall', 'ucorner').replace('oven-tower', 'oven').replace('filler', 'fill') : 'doors'), in: K.in || '', w: i.w, d: i.d, h: i.h, cab: K.cab || p.id, island: /^isl/.test(i.run) || undefined });
      else if (p.rk === 'van') out.push({ id: p.id, q: 1, unit: 'EA', w: i.w, d: i.d, h: i.h, cab: K.cab || '' });
    });
    arr(L.rooms).filter(r => r.outdoor && !gone(r)).forEach(r => OD.areaQuantities(P, r, catalog).forEach(q => { const p = find(q.id); out.push(p && p.unit === 'CY' ? { id: q.id, q: r2(q.qty * 27 * 12 / (+p.depth || 3)), unit: 'SF' } : { id: q.id, q: q.qty, unit: p ? p.unit : 'EA' }); }));
    arr(L.openings).forEach(o => { const p = find(o.productId); if (p && !gone(o) && (/^(garage|entry|patio)$/.test(p.ok || '') || o.phase === 'new')) out.push({ id: p.id, q: 1, unit: 'EA', w: o.width, h: o.height }); });
  });
  /* the rest of the rooms: tops, tile, floors, paint, handles, fixtures, lights (the outdoor pieces are already in) */
  const od = new Set(); arr(P.levels).forEach(L => arr(L.items).forEach(i => { if (i.od) od.add(i.productId); }));
  selections(P, catalog).forEach(r => { const p = find(r.id); if (!p || od.has(p.id) || p.ok || p.rk === 'van' || /^(Base cabinets|Wall cabinets|Tall cabinet|Corner cabinet|Inside the cabinets|Shower floor)$/.test(r.part) || /^rd-(corner|oven-tower|pantry|filler|panel)/.test(p.id)) return; out.push({ id: p.id, q: r.qty, unit: p.unit, wet: /^(Tub walls|Shower walls|Vanity top|Sink)$/.test(r.part) || undefined }); });
  return out;
}
function outdoor(P, L, it, cat, out) {
  const o = it.od, list = OD.quantities(P, it, cat), unit = id => (cat.find(p => p.id === id) || {}).unit;
  if (o.k === 'cover') { out.push({ id: it.productId, q: 1, whole: 1, w: it.w, d: it.d }); list.filter(q => /^(oc-|os-(screen|glass)-panel|os-glass-door|os-window|ol-)/.test(q.id)).forEach(q => out.push({ id: q.id, q: q.qty, unit: unit(q.id) })); return; }
  if (o.k === 'kitchen') { const len = (list.find(q => q.id === 'ok-face') || {}).qty || it.w; out.push({ id: it.productId, q: 1, whole: 1, w: it.w, d: it.d, len, face: o.face }); list.filter(q => q.id !== it.productId && q.id !== o.face && !/^ok-(cab|face|bar)/.test(q.id)).forEach(q => out.push({ id: q.id, q: q.qty, unit: q.id === o.top ? 'SF' : 'EA' })); return; }
  if (o.k === 'fire') { out.push({ id: it.productId, q: 1, unit: 'EA' }); list.filter(q => /^of-(tv|screen)/.test(q.id)).forEach(q => out.push({ id: q.id, q: 1, unit: 'EA' })); return; }
  if (o.k === 'fur' || o.st === '1') return;   /* furniture and things put there to show the place */
  list.forEach(q => { if (q.id === it.productId || !/^(stn|brk|sid)-/.test(q.id)) out.push({ id: q.id, q: q.qty, unit: o.k === 'deck' && q.id === it.productId ? 'SF' : unit(q.id) }); });
}
export function installBudget(app) {
  const up = () => { const ok = w => { try { return w && w !== window && typeof w._gcDesignRough === 'function' && w._gcDesignRough.can() ? w : null; } catch (e) { return null; } }; return ok(window.parent) || ok(window.opener); }, tb = document.querySelector('.tb-actions'); if (!tb || document.getElementById('btn-dbudget')) return;
  const b = document.createElement('button'); b.id = 'btn-dbudget'; b.type = 'button'; b.className = 'btn price-only'; b.textContent = 'Rough budget'; b.title = 'About what this design costs, from the design price list. Not a quote.'; b.hidden = !up();
  const list = async () => budgetItems(app.project, app.catalog, await import('./roomlist.js').catch(() => null));
  b.onclick = async () => { const w = up(), P = app.project; if (!w || !P) return; const J = P.crmJob || {}, L = await list(); w._gcDesignRough(L, { name: P.name || '', pid: J.kind === 'lead' ? '' : J.pid || '', leadId: J.kind === 'lead' ? J.pid || '' : '' }); };
  const a = document.getElementById('btn-pbt'); a && a.parentNode === tb ? a.after(b) : tb.append(b); app.budgetItems = list;
}
