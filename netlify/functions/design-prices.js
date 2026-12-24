/* netlify/functions/design-prices.js — patch DESIGNPRICE: the budget price sheet for staff (owner 12/24). Work: _lib/designprice.js.
   ADMINS ONLY, by role; the office only when an Admin turned it on (settings). A PM, a super, an APM, the Marketing Manager, a sub or a customer gets 403 / 401.
     POST { op: 'state' }                          the whole sheet, the settings, the last changes, the To-Do
     POST { op: 'todo' }                           only the counts (the January To-Do line)
     POST { op: 'save', cells: [{ row, lv, lo, hi, cost, ans, c, ok, mk, checked }], via }      what is typed, answered, pasted, uploaded, marked OK to show
     POST { op: 'known' }                          what Products and the Rate Book already cover, with source and date: suggestions, nothing is saved
     POST { op: 'sheet', lines: [{ row, lv, price, n, ok }], file }                  the lines of a supplier's sheet a person confirmed
     POST { op: 'item', item: { id, lo, hi, ok } } one choice or product with a price of its own on top of its row
     POST { op: 'undo', id } · { op: 'skip', cells } · { op: 'set', cuts, spread, office (Admins), note, unskip } · { op: 'close', on }
     POST { op: 'find', q }                        Rate Book / Products items to link to
     POST { op: 'sample', space, style, picks, layout } or { op: 'sample', plan: [...] }   a design's rough budget
     POST { op: 'store', row, lv, url } · { op: 'store', row, lv, del, src }         a store page of an appliance for the monthly price check
     POST { op: 'supply', job, on }                "We supply the appliances" for one job (a lead or a project)
     POST { op: 'lead', lead }                     the saved design(s) of a website lead with their rough budget                                          */
'use strict';
require('./_lib/pause').install();
const DP = require('./_lib/designprice.js'), ROLE = require('./_lib/staff-role.js');
const J = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }, body: JSON.stringify(body) }), s = v => v == null ? '' : String(v).trim();
async function handle(event, deps){
  deps = deps || {}; if (String(event.httpMethod || 'POST').toUpperCase() !== 'POST') return J(405, { ok: false, error: 'POST.' });
  const who = deps.staff ? await deps.staff(event) : await require('./_lib/access.js').staff(event); if (!who || !who.ok) return J((who && who.statusCode) || 401, { ok: false, error: 'Sign in to the CRM.' });
  const admin = ROLE.isAdmin(who), office = !admin && ROLE.isOfficeOrAdmin(who), no = () => J(403, { ok: false, error: 'Design prices are for Admins.' }); if (!admin && !office) return no();
  let b; try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request.' }); }
  try {
    const doc = await DP.load(b.op === 'state'); if (!admin && !doc.set.office) return no();
    if (b.op === 'state') { const B = await DP.book(doc, true); return J(200, Object.assign({ ok: true, admin, todo: DP.todo(doc, B), want: await DP.wanted() }, DP.sheet(doc, B))); }
    if (b.op === 'todo') return J(200, { ok: true, admin, office: doc.set.office === true, todo: DP.todo(doc, await DP.book(doc)) });
    if (b.op === 'save') { const via = /^(typed|paste|excel|same|between|show|mark|checked|known|lead)$/.test(s(b.via)) ? s(b.via) : 'typed'; return J(200, await DP.save(b.cells, who, via)); }
    if (b.op === 'known') return J(200, await DP.known());
    if (b.op === 'sheet') return J(200, await DP.fromSheet(b.lines, b.file, who));
    if (b.op === 'item') return J(200, await DP.saveItem(Object.assign({}, b.item), who));
    if (b.op === 'undo') return J(200, await DP.undo(b.id, who));
    if (b.op === 'skip') return J(200, await DP.setup({ skip: b.cells }, who));
    if (b.op === 'set') { if (Object.prototype.hasOwnProperty.call(b, 'office') && !admin) return no(); return J(200, await DP.setup(b, who)); }
    if (b.op === 'close') { if (!admin) return no(); return J(200, await DP.closeTodo(b.on, who)); }
    if (b.op === 'store') return J(200, await DP.store(b, who, deps.stores));
    if (b.op === 'supply') return J(200, await DP.supply(b.job, b.on, who));
    if (b.op === 'find') { const q = s(b.q).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6), B = await DP.book(doc, true), out = []; if (q.length) for (const src of ['rate', 'prod']) for (const id of Object.keys(B[src])) { const it = B[src][id]; if (out.length >= 40) break; if (it.c > 0 && q.every(w => (it.n + ' ' + id).toLowerCase().includes(w))) out.push({ src, id, n: it.n, u: it.u, c: it.c }); } return J(200, { ok: true, items: out }); }
    if (b.op === 'sample') return J(200, await DP.sample(b));
    if (b.op === 'lead') return J(200, await lead(s(b.lead), who, deps));
    return J(400, { ok: false, error: 'Unknown step.' });
  } catch (e) { try { console.log('[design-prices] ' + s(b.op) + ': ' + s(e && e.message).slice(0, 160)); } catch (x) {} return J(503, { ok: false, retry: true, error: 'Could not reach the price sheet just now. Nothing was lost; it is tried again.' }); }
}
/* a website design lead: its saved rooms come from the design-lead part of the CRM (docs/DESIGN-LEADS.md); staff only */
async function lead(id, who, deps){ if (!id) return { ok: false, error: 'No lead.' }; let card = null; try { card = deps.card ? await deps.card(id, who) : await require('./_lib/designlead.js').card(id, who); } catch (e) { console.error('design-prices: the design card could not be read:', e && e.message); return { ok: false, error: 'The saved design could not be opened. Try again.' }; } const b = card && (card.body || card), rooms = []; if (!b || b.ok === false) return { ok: false, error: 'No saved design on this lead.' }; for (const d of [].concat(b.rooms || b.designs || (b.design ? [b.design] : []))) { const f = design(d); if (!f) continue; const r = await DP.sample(Object.assign({ job: id }, f)); rooms.push(Object.assign({ room: f.space || 'plan', style: s(d.style && d.style.name) }, r, { design: f })); } return rooms.length ? { ok: true, rooms } : { ok: false, error: 'This design has no list to price yet.' }; }
/* a saved design in whatever shape its tool kept it → { space, style, picks, layout } or { plan } */
function design(d){ d = d && typeof d === 'object' ? d : {}; const st = d.state && typeof d.state === 'object' ? d.state : {}, plan = d.plan || st.plan; if (Array.isArray(plan)) return { plan }; const picks = Array.isArray(d.picks) ? d.picks : [], sp = s(d.room || d.space || st.space) || s(picks[0] && (picks[0].id || picks[0])).split('.')[0]; if (!/^(kitchen|bath|outdoor)$/.test(sp)) return null; return { space: sp, style: d.style, picks, layout: d.layout || st.layout || (st.sel && st.sel.layout) || (st.sels && st.sels[sp] && st.sels[sp].layout) || {} }; }
exports.handler = event => handle(event || {});
exports._t = { handle, design };
