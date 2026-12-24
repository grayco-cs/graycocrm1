/* ============================================================================
   GrayCo — a waiting invoice is not shown to the customer until it is approved (patch ACCTANS, owner 12/24)   _lib/invhold.js
   The rule is /acctans-core.js (hold); this reads the two lists it needs: ✅ Approvals (gc_approval_queue) and the invoices a customer
   already saw (gc_kv gc_inv_seen). Everything a customer sees or gets goes through forCustomer(): the portal, the PDF, online payment,
   statements, reminders. Staff screens keep the whole list.
   gc_inv_seen: filled once when this rule first runs (the job's portal was opened after the invoice was made → seen, never taken away),
   then by each real visit. A list that cannot be read: only an invoice whose own status says "pending" is held back.
   ========================================================================== */
'use strict';
const HOLD = require('../../../acctans-core.js').hold, SEEN = 'gc_inv_seen', MAX = 6000;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function C(){ return require('../portal.js')._core; }
function pidOf(r){ return s(r && (r.pid || r.projectId || r.jobId)); }
function madeAt(r){ const t = [r.createdAt, r.created, r.savedAt, r.date].map(s).filter(Boolean).map(Date.parse).filter(isFinite); return t.length ? Math.max.apply(null, t) : NaN; }

/* the first run: what each customer already had a chance to see */
async function seed(c, invs){
  const r = await fetch(c.sbUrl() + '/rest/v1/gc_portal?select=project_id,last_viewed_at', { headers: c.H() });
  if (!r.ok) return null; const rows = await r.json(); if (!Array.isArray(rows)) return null;
  const last = {}; rows.forEach(function(x){ const t = Date.parse(s(x.last_viewed_at)); if (isFinite(t) && !(last[s(x.project_id)] > t)) last[s(x.project_id)] = t; });
  const at = new Date().toISOString(), add = invs.filter(function(v){ const t = last[pidOf(v)], m = madeAt(v); return isFinite(t) && isFinite(m) && t >= m; }).map(function(v){ return { id: s(v.id), at: at, how: 'before' }; });
  const w = await c.kvListUpdate(SEEN, function(l){ if (l.some(function(x){ return s(x.id) === '_start'; })) return null; const have = {}; l.forEach(function(x){ have[s(x.id)] = 1; });
    return { list: l.concat([{ id: '_start', at: at }], add.filter(function(x){ return !have[x.id]; })), check: function(l2){ return l2.some(function(x){ return s(x.id) === '_start'; }); } }; });
  return w && w.ok ? w.list : null;
}
/* { cards, seen } for the rule; seen === null: could not be read (or not started) → the caller holds only by status */
async function lists(data, now){
  const c = C(), out = { now: now, cards: [], seen: null };
  const cand = c.listOf(data, ['invs', 'invoices']).filter(function(r){ return HOLD.candidate(r, now); });
  if (!cand.length) { out.none = true; return out; }
  try { const q = await c.kvListRead(c.AQ_KEY); out.cards = q ? q.list : []; } catch (e) {}
  try { const l = await c.kvListRead(SEEN); let L = l ? l.list : null; if (L && !L.some(function(x){ return s(x.id) === '_start'; })) L = await seed(c, cand); out.seen = L ? L.map(function(x){ return s(x.id); }) : null; } catch (e) { out.seen = null; }
  const jobs = {}; out.wanted = function(r){ try { const pid = pidOf(r); if (!(pid in jobs)) jobs[pid] = c.findProject(data, pid); return !!(c.invMailWanted(r) && jobs[pid] && c.jaAllows(data, jobs[pid], 'invoiceEmail')); } catch (e) { return false; } };
  return out;
}
/* patch COLOCK2 (12/24): a change-order invoice whose work is not done (an open wait mark) is not the customer's, whatever its status says and also
   after the approval rule ends: a sync had put one back to "sent" and the customer was asked to pay for it. Money on it, a person who showed it on
   purpose, or the work marked done = no longer waiting (cardsrc-core.js coWaitOpen). '' = not waiting */
const MARKS = new WeakMap();   /* both lists: the mark can be on the other copy of the same invoice (unless this copy says it was released after it) */
function markOf(data, r){
  if (r.coWait || !data) return r.coWait; let m = MARKS.get(data);
  if (!m) { m = {}; ['invs', 'invoices'].forEach(function(k){ arr(data[k]).forEach(function(x){ if (x.coWait && s(x.id)) m[s(x.id)] = x.coWait; }); }); MARKS.set(data, m); }
  const w = m[s(r.id)], rel = Date.parse(s(r.coWaitReleasedAt)); return w && !(isFinite(rel) && !(Date.parse(s(w.at)) > rel)) ? w : null;
}
function workWait(data, r, now){ const w = r && markOf(data, r); return w && require('../../../cardsrc-core.js').coWaitOpen(r.coWait ? r : Object.assign({}, r, { coWait: w }), C().listOf(data || {}, ['changeOrders', 'cos']), now) ? 'the change-order work is not done yet' : ''; }
function whyOf(r, L){ if (L.none) return ''; if (L.seen === null) return /pending|ready_for_review/i.test(s(r.status)) ? HOLD.why(r, { now: L.now }) : ''; return HOLD.why(r, L); }
/* the CRM's data as the customer may have it: the same record without the invoices that wait. o.keep = the invoice a letter is being written about */
async function forCustomer(data, o){
  o = o || {}; const now = o.now != null ? o.now : Date.now();
  if (!data) return data;
  const held = {}; let n = 0; C().listOf(data, ['invs', 'invoices']).forEach(function(r){ if (workWait(data, r, now)) { held[s(r.id)] = 1; n++; } });   /* patch COLOCK2 */
  const L = HOLD.on(now) ? await lists(data, now) : { none: true }; if (L.none && !n) return data;
  if (!L.none) C().listOf(data, ['invs', 'invoices']).forEach(function(r){ if (!held[s(r.id)] && s(o.keep) !== s(r.id) && whyOf(r, L)) { held[s(r.id)] = 1; n++; } });
  if (!n) return data;
  const cut = function(l){ return Array.isArray(l) ? l.filter(function(r){ return !(r && held[s(r.id)]); }) : l; };
  return Object.assign({}, data, { invs: cut(data.invs), invoices: cut(data.invoices) });
}
/* is this one held? '' = no */
async function held(data, r, now){ now = now != null ? now : Date.now(); const w = workWait(data, r, now); if (w) return w; if (!HOLD.candidate(r, now)) return ''; return whyOf(r, await lists(data, now)); }
/* patch PAYJOIN (12/24): a payment somebody recorded is in the CRM's payment list but not on this invoice (⚠ Data check lists it, the office puts it
   back) → no reminder asks the customer for that money. '' = nothing waiting. The list cannot be read → no reminder this time. */
let PAYL = { at: 0, map: null };
async function payWait(r){
  try {
    if (typeof C().kvRead !== 'function') return '';
    if (!PAYL.map || Date.now() - PAYL.at > 45e3) { let m = (await C().kvRead(['invoicePayments'])).invoicePayments; if (typeof m === 'string') m = JSON.parse(m); PAYL = { at: Date.now(), map: m && typeof m === 'object' && !Array.isArray(m) ? m : {} }; }
    const l = PAYL.map[s(r && r.id)]; return Array.isArray(l) && require('../../../onesource-core.js').inv.missing(r, l).length ? 'a recorded payment is not on this invoice yet (Data check)' : '';
  } catch (e) { return 'the payment list could not be read'; }
}
/* the ids for the CRM page (it shows "Not shown to the customer until approved"); getData is asked only the very first time */
async function seenIds(getData){
  if (!HOLD.on()) return [];
  try { const c = C(), l = await c.kvListRead(SEEN); let L = l ? l.list : null; if (!L) return [];
    if (!L.some(function(x){ return s(x.id) === '_start'; })) { const now = Date.now(); L = await seed(c, c.listOf(await getData(), ['invs', 'invoices']).filter(function(r){ return HOLD.candidate(r, now); })) || []; }
    return L.map(function(x){ return s(x.id); }); } catch (e) { return []; }
}
/* a real customer's visit: what was on the page is theirs from now on */
async function sawAll(data, ids){
  if (!HOLD.on()) return 0; const c = C(), want = {}; arr(ids).forEach(function(x){ if (s(x.id)) want[s(x.id)] = 1; });
  const add = c.listOf(data, ['invs', 'invoices']).filter(function(r){ return want[s(r.id)] && HOLD.candidate(r); }).map(function(r){ return s(r.id); }); if (!add.length) return 0;
  const cur = await c.kvListRead(SEEN); if (!cur) return 0; const have = {}; cur.list.forEach(function(x){ have[s(x.id)] = 1; }); const need = add.filter(function(id){ return !have[id]; }); if (!need.length) return 0;
  const at = new Date().toISOString();
  const w = await c.kvListUpdate(SEEN, function(l){ const h = {}; l.forEach(function(x){ h[s(x.id)] = 1; }); const n = need.filter(function(id){ return !h[id]; }); if (!n.length) return null; return { list: l.concat(n.map(function(id){ return { id: id, at: at, how: 'visit' }; })).slice(-MAX), check: function(l2){ const k = {}; l2.forEach(function(x){ k[s(x.id)] = 1; }); return n.every(function(id){ return k[id]; }); } }; });
  return w && w.ok ? need.length : 0;
}
/* the rule itself could not run: nothing that may be waiting is shown */
function safe(data){ const cut = function(l){ return Array.isArray(l) ? l.filter(function(r){ return !(r && (r.coWait || /pending|ready_for_review/i.test(s(r.status)))); }) : l; }; return Object.assign({}, data, { invs: cut(data && data.invs), invoices: cut(data && data.invoices) }); }
module.exports = { workWait, safe, payWait, _payReset: function(){ PAYL = { at: 0, map: null }; }, forCustomer, held, seenIds, sawAll, SEEN, SAY: HOLD.SAY };
