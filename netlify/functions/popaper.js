/* netlify/functions/popaper.js — patch POPAPER: the CRM's 🚚 PO paper screen (desktop + phone).
   POST (signed-in GrayCo staff only — the same staff check as every CRM function):
     { action: 'list', pid }                       → the job's POs (no costs unless the person has cost permission)
     { action: 'get', poId | apprId }              → one PO + the paper model(s) + what this person may do
     { action: 'pdf', poId, copy }                 → { filename, base64 } — copy 'internal' needs cost permission (403 otherwise)
     { action: 'save', poId, patch }               → needed-by, site contact, ship-to, notes, tax-exempt, lines (qty / unit / spec / sheet;
                                                     agreed price + internal cost: cost permission); includePrices: Admin / Owner only.
                                                     Lines change only while the PO is a draft.
     { action: 'status', poId, to }                → confirmed / partial / delivered / closed / void (popaper.js MOVES; 'sent' only by ✅ Approve)
     { action: 'receive', poId, lines:[{i, qty}] } → quantities received (adds up; all in full → delivered, some → partial) — any staff
     { action: 'create', pid, source: 'estimate' | 'takeoff', estimateId?, vendorId, pick? } → a new DRAFT PO + its ✅ Approvals card
                                                     (only after the contract / estimate is signed — the existing rule)
   Cost permission (by ROLE, never by name): Admin / Owner / Office / Bookkeeping / Accounting — the people who already see the
   PO cost on 📨 Proposals → Supplier orders. Everyone else gets the PO with every cost field removed here, on the server.
   Nothing here e-mails or texts anyone: the supplier e-mail goes only when a person approves it in ✅ Approvals. */
'use strict';
const P = require('./_lib/popaper.js');
const PS = require('./_lib/po-send.js');
const KEY = 'gc_supplier_pos';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function clip(v, n){ return s(v).slice(0, n); }
function core(){ return D.core(); }
const D = { core: function(){ return require('./portal.js')._core; }, auth: function(ev){ return core().gcStaffAuth(ev); }, kvRaw: async function(key){   /* an internal key (the auto takeoff) — never through portal.js, which hides it */
  const url = String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  if (!k) return null; const r = await fetch(url + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: { apikey: k, Authorization: 'Bearer ' + k } });
  if (!r.ok) return null; const rows = await r.json(); let v = Array.isArray(rows) && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; } };

/* ── who may do what (role words; gc_staff role + the people record's role) ── */
function rights(who, data){
  const u = arr(data && data.users).find(function(x){ return low(x.email) === low(who.email); }) || {};
  const t = low(who.role) + ' ' + low(u.role) + ' ' + low(u.title) + ' ' + low(u.payType);
  const admin = /\b(admin|administrator|owner)\b/.test(t) || u.isAdmin === true || u.admin === true;
  const mkt = /^marketing/.test(low(u.role)) || low(who.role) === 'marketing';
  const cost = admin || /office|book|account/.test(t);
  const edit = !mkt && (cost || /project|\bpm\b|\bapm\b|manager|estimat|super|foreman|lead/.test(t));
  return { admin: admin, cost: cost, edit: edit, receive: !mkt, owner: admin, name: s(u.name || who.name) || who.email };
}
function view(po, R){ const v = R.cost ? JSON.parse(JSON.stringify(po)) : P.noCost(po); v.statusNow = P.status(po); v.label = P.label(po); v.blockers = P.blockers(po); v.committed = R.cost ? P.committed(po) : null; return v; }
async function loadAll(){ return arr((await core().kvRead([KEY]))[KEY]); }
async function update(poId, fn){
  let out = null, why = '';
  const w = await core().kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return s(y.id) === poId; }); if (!x) { why = 'This PO is not in the CRM.'; return null; }
    const before = JSON.stringify(x), r = fn(x); if (r && r.error) { why = r.error; return null; } if (JSON.stringify(x) === before) { out = x; return null; }
    x.updatedAt = new Date().toISOString(); out = x; const want = JSON.stringify(x); return { list: l, check: function(a){ const z = a.find(function(y){ return s(y.id) === poId; }); return !!z && JSON.stringify(z) === want; } }; });
  if (why) return { ok: false, error: why };
  if (!w || !w.ok) return { ok: false, error: 'The PO list is busy — try again.' };
  return { ok: true, po: out };
}
function cleanLine(i, old, R){
  const o = Object.assign({}, old || {});
  if ('desc' in i) o.desc = clip(i.desc, 300);
  if ('qty' in i) o.qty = s(i.qty) === '' ? null : (num(i.qty) > 0 ? num(i.qty) : null);   /* blank stays blank */
  if ('unit' in i) o.unit = clip(i.unit, 20);
  if ('spec' in i) o.spec = clip(i.spec, 300);
  if ('sheet' in i) o.sheet = clip(i.sheet, 60);
  if (R.cost && 'agreedPrice' in i) o.agreedPrice = s(i.agreedPrice) === '' ? null : num(i.agreedPrice);
  if (R.cost && 'cost' in i) o.cost = s(i.cost) === '' ? null : num(i.cost);
  return o;
}
function signedOk(data, p, estId){
  const reqs = arr(data.gc_sign_requests);
  const e = arr(data.estimates).find(function(x){ return s(x.id) === s(estId); });
  const est = e && (reqs.some(function(r){ return r.kind === 'estimate' && s(r.refId) === s(e.id) && r.status === 'signed'; }) || /signed|accepted|won/i.test(s(e.status)) || !!e.signedAt);
  return !!(est || (p && (p.contractSigned || p.contractSignedAt || p.signedAt || /active|in progress|scheduled/i.test(s(p.status)))));
}

async function act(body, who){
  const C = core(), a = s(body.action);
  let data = {}; try { data = await C.crmData(false); } catch (e) {}
  const R = rights(who, data);
  if (a === 'list') {
    const pid = s(body.pid); const all = await loadAll();
    return { ok: true, can: R, pos: all.filter(function(x){ return !pid || s(x.pid) === pid; }).map(function(x){ return view(x, R); }) };
  }
  let poId = clip(body.poId, 90);
  if (!poId && s(body.apprId)) {   /* from the ✅ Approvals card */
    let q = []; try { q = arr((await C.kvRead([C.AQ_KEY]))[C.AQ_KEY]); } catch (e) {}
    const want = s(body.apprId).replace(/^[a-z0-9]+:/i, ''); const it = q.find(function(x){ return s(x.id) === want || s(x.id).endsWith(want); });
    poId = s(it && it.meta && it.meta.poId);
    if (!poId) return { ok: false, code: 404, error: 'This approval has no PO paper.' };
  }
  if (a === 'create') return create(body, who, R, data);
  if (!poId) return { ok: false, code: 400, error: 'Which PO?' };
  const all = await loadAll(), po = all.find(function(x){ return s(x.id) === poId; });
  if (!po) return { ok: false, code: 404, error: 'This PO is not in the CRM.' };
  if (a === 'get') {
    const ctx = await PS.ctxFor(C, po, all), today = new Date().toISOString().slice(0, 10);
    const sup = P.model(po, ctx, { copy: 'supplier', today: today }), out = { ok: true, can: R, po: view(po, R), job: { id: s(ctx.job.id), name: s(ctx.job.name), address: s(ctx.job.address), commercial: P.isCommercial(ctx.job) }, supplier: sup };
    if (R.cost) out.internal = P.model(po, ctx, { copy: 'internal', today: today });
    return out;
  }
  if (a === 'pdf') {
    const copy = s(body.copy) === 'internal' ? 'internal' : 'supplier';
    if (copy === 'internal' && !R.cost) return { ok: false, code: 403, error: 'The internal copy (with costs) is for staff with cost permission.' };
    const ctx = await PS.ctxFor(C, po, all), m = P.model(po, ctx, { copy: copy, today: new Date().toISOString().slice(0, 10) });
    return { ok: true, filename: P.filename(m), base64: PS._D.pdf(m).toString('base64') };
  }
  if (a === 'save') {
    if (!R.edit) return { ok: false, code: 403, error: 'Editing a PO is for the office, PMs and estimators.' };
    const pt = body.patch && typeof body.patch === 'object' ? body.patch : {};
    if ('includePrices' in pt && !R.owner) return { ok: false, code: 403, error: 'Only an Owner / Admin decides whether prices go on the supplier copy.' };
    const r = await update(poId, function(x){
      const st = P.status(x); if (st === 'closed' || st === 'void') return { error: 'A ' + st + ' PO is not changed.' };
      if ('neededBy' in pt) x.neededBy = /^\d{4}-\d{2}-\d{2}$/.test(s(pt.neededBy)) ? s(pt.neededBy) : '';
      if ('siteContact' in pt) x.siteContact = { name: clip(pt.siteContact && pt.siteContact.name, 80), phone: clip(pt.siteContact && pt.siteContact.phone, 30) };
      if ('shipTo' in pt) x.shipTo = clip(pt.shipTo, 200);
      if ('notes' in pt) x.notes = clip(pt.notes, 2000);
      if ('taxExempt' in pt) x.taxExempt = { on: !!(pt.taxExempt && pt.taxExempt.on), cert: clip(pt.taxExempt && pt.taxExempt.cert, 60) };
      if ('includePrices' in pt) x.includePrices = pt.includePrices === true;
      if (Array.isArray(pt.items)) {
        if (st !== 'draft') return { error: 'The lines of a sent PO are not changed — mark what was received instead.' };
        x.items = pt.items.slice(0, 300).map(function(i){ const old = typeof i.i === 'number' ? (x.items || [])[i.i] : null; return cleanLine(i, old, R); }).filter(function(i){ return s(i.desc); });
        x.missingQty = P.blankQty(x);
      }
      x.editedBy = R.name;
    });
    return r.ok ? { ok: true, po: view(r.po, R) } : r;
  }
  if (a === 'status') {
    const to = s(body.to);
    if (!R.edit) return { ok: false, code: 403, error: 'Changing a PO\'s status is for the office, PMs and estimators.' };
    const r = await update(poId, function(x){ if (!P.canMove(x, to)) return { error: 'A ' + P.label(x).toLowerCase() + ' PO cannot be marked ' + (P.LABEL[to] || to).toLowerCase() + '.' };
      x.status = to; x.history = arr(x.history).concat([{ at: new Date().toISOString(), to: to, by: R.name }]).slice(-40); if (to === 'confirmed') x.confirmedAt = new Date().toISOString(); });
    return r.ok ? { ok: true, po: view(r.po, R) } : r;
  }
  if (a === 'receive') {
    if (!R.receive) return { ok: false, code: 403, error: 'Not allowed.' };
    let state = '';
    const r = await update(poId, function(x){ const st = P.status(x); if (st === 'draft' || st === 'void' || st === 'closed') return { error: 'Only a sent PO can be received.' };
      const out = P.applyReceive(x, body.lines, R.name, new Date().toISOString()); if (!out.changed) return { error: 'Type how many came for at least one line.' };
      Object.keys(out.po).forEach(function(k){ x[k] = out.po[k]; }); state = out.state; });
    return r.ok ? { ok: true, state: state, po: view(r.po, R) } : r;
  }
  return { ok: false, code: 400, error: 'Unknown action.' };
}

async function create(body, who, R, data){
  const C = core();
  if (!R.edit) return { ok: false, code: 403, error: 'Making a PO is for the office, PMs and estimators.' };
  const pid = s(body.pid), p = C.findProject(data, pid); if (!p) return { ok: false, code: 404, error: 'No job.' };
  const src = s(body.source) === 'takeoff' ? 'takeoff' : 'estimate';
  let items = [], estId = s(body.estimateId);
  if (src === 'estimate') { const e = arr(data.estimates).find(function(x){ return s(x.id) === estId && s(x.pid || x.projectId || pid) === pid; }); if (!e) return { ok: false, error: 'Pick the estimate.' }; items = P.estimateItems(e); }
  else { const rec = await D.kvRaw('gc_autotakeoff_' + pid.replace(/[^A-Za-z0-9_.-]/g, '')); if (!rec) return { ok: false, error: 'No takeoff material list on this job yet (⚡ Auto takeoff / PlanBuilder).' }; items = P.takeoffItems(rec); }
  if (Array.isArray(body.pick)) items = items.filter(function(x, i){ return body.pick.indexOf(i) >= 0; });
  if (!items.length) return { ok: false, error: 'No material lines to order.' };
  try { data = Object.assign({}, data, { gc_sign_requests: (await C.kvRead(['gc_sign_requests'])).gc_sign_requests }); } catch (e) {}
  if (!signedOk(data, p, estId)) return { ok: false, refused: true, error: 'Nothing is ordered before the contract is signed.' };
  let vend = []; try { vend = arr((await C.kvRead(['vendors'])).vendors); } catch (e) {}
  const v = vend.find(function(x){ return s(x.id) === s(body.vendorId) || low(x.name || x.company) === low(body.vendorId); });
  if (!v) return { ok: false, error: 'Pick the supplier.' };
  const email = low(v.orderEmail || v.email || v.contactEmail), now = new Date().toISOString();
  const po = { id: 'PO_' + (src === 'takeoff' ? 'TO_' : 'PA_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), pid: pid, estimateId: estId, supplier: s(v.name || v.company), supplierEmail: email, vendorId: s(v.id),
    items: items.map(function(i){ return { desc: i.desc, qty: i.qty, unit: i.unit, cat: i.cat, spec: i.spec, sheet: i.sheet, cost: i.cost }; }), status: email ? 'waiting' : 'needs-supplier',
    createdAt: now, updatedAt: now, by: R.name + ' (PO paper, ' + src + ')', source: src };
  let no = '';
  const w = await C.kvListUpdate(KEY, function(l){ no = P.mint(l, pid, p); po.poNo = no; po.paperNo = no; po.missingQty = P.blankQty(po); return { list: l.concat([po]), check: function(a){ return a.some(function(x){ return x.id === po.id; }); } }; });
  if (!w || !w.ok) return { ok: false, error: 'The PO list is busy — try again.' };
  let card = null;
  if (email) { const r = await C.approvalAction({ op: 'queue', kind: 'supplier_po', projectId: pid, poId: po.id, to: email, supplier: po.supplier, priority: 'normal',
    title: ('🚚 Purchase order ' + no + ' — ' + po.supplier + (po.missingQty ? ' — ⚠ enter qty on ' + po.missingQty + ' line(s)' : '')).slice(0, 120), subject: 'Purchase order ' + no + ' — GrayCo Construction Services', html: '<p>Purchase order ' + no + ' — the PO PDF is attached when this is approved.</p>' }, who);
    card = !!(r && r.out && r.out.ok); }
  return { ok: true, po: view(po, R), card: card, noEmail: !email };
}

exports.handler = async function(event){
  const C = core(), headers = Object.assign(C.gcCors(event, 'POST, OPTIONS'), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: headers, body: JSON.stringify({ ok: false, error: 'POST only' }) };
  const who = await D.auth(event);
  if (!who.ok) return { statusCode: who.statusCode || 401, headers: headers, body: JSON.stringify({ ok: false, error: who.error }) };
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  let out; try { out = await act(body, who); } catch (e) { out = { ok: false, code: 500, error: 'The PO screen hit an error: ' + s(e && e.message).slice(0, 120) }; }
  return { statusCode: out.code || 200, headers: headers, body: JSON.stringify(out) };
};
exports._t = { act: act, rights: rights, D: D };
