/* ═══ patch ACCTJOB (__GC_PATCH_ACCTJOB__) ═══ 🏢 Account jobs — a running list of small jobs (work orders) for one property / client.
   Owner (12/4): "<an apartment complex> has small items to be fixed, it's an account … i dont want to make a hundred projects for 200$ jobs,
   property manager things like that — can we just have a running list of projects for them, once its a good size project we can separate
   them, but if they are small repairs for big accounts lets mark them all under 1 roof, all invoices will be separate but all the info is
   under 1 project, each one of the tasks can be invoiced separate and can be progressed separate for the portal invoicing".
   The rules are netlify/functions/_lib/acctjob.js (carried word for word as window._gcAcctJobLib; the server's portal / e-mailed invoice
   reader run the same file). Here, in the page:
     · 🏢 Account — running list of small jobs: ✏️ Edit Project (a tick under the PM) and the job page. The office, admins and the job's
       PM (by ROLE, never by a name). An existing job becomes one without losing anything (its papers, invoices, schedule stay as they are).
     · 🧰 Work orders on the account's job page (desk) and on GrayCo Field's job page (big buttons): ＋ Add, Edit, 📅 Scheduled / ▶ Start /
       ✓ Done in one tap; title, unit, what to fix, date requested, who asked, PM / crew, its own schedule date, price (blank until a person
       types it — labor is never guessed), notes, 📎 photos / files (the CRM's file store).
     · 🧾 Invoice this: a normal client invoice on the account job (a draft — nothing is sent), tagged with the work order (invoice.woId,
       woTitle; its line = the work order). A/R, payments, the portal and QuickBooks treat it like any invoice. Invoiced / Paid follow it.
     · ↗ Split into its own job: a normal job (same customer, address, PM; the work order's notes / files linked), the work order kept as
       "moved to job …" (archived, never deleted); its unpaid invoice moves only when the person ticks it (inline — no pop-ups).
     · A new lead / appointment / pasted or imported job at an account's address or customer: "🏢 Add as a work order on <account>" on the
       lead page and on the job page (one tap; the lead / job is archived "added as WO-n", never deleted). LEADSRC2 does not merge it into
       the account by itself.
     · E-mailed invoices / bills booked on an account job carry the work order the paper names (WO-3, the unit, its title), else the account.
     · Job costs (bills / receipts) can be tagged to a work order; the account's totals = the sum of its work orders.
   No cloud timers: saves go through the CRM's own lists; repaints read the page's lists only.
   Console: window._gcAcctJob */
(function(){
'use strict';
var W = window, D = document;
if (W._gcAcctJob) return;
var AJ = W._gcAcctJobLib; if (!AJ) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function usd(n){ return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? (+m[2]) + '/' + (+m[3]) : ''; }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
var MINE = {};   /* the copy of a job this page just saved, read first until the CRM's own copy catches up (its list follows the setter late) */
function proj(pid){
  var p = projects().filter(function(x){ return s(x.id) === s(pid); })[0] || null, m = MINE[s(pid)];
  if (m && (!p || s(m.savedAt) > s(p.savedAt || p.updatedAt))) { if (Date.now() - m.__at < 120e3) return m; delete MINE[s(pid)]; }
  return p;
}
function users(){ return arr(crm().users); }
var RECENT = {};   /* invoices made here, until the CRM's list has them */
function invList(){ var c = crm(), l = arr(c.invs && c.invs.length ? c.invs : c.invoices), have = {}; l.forEach(function(i){ have[s(i.id)] = 1; }); Object.keys(RECENT).forEach(function(k){ if (!have[k]) l = l.concat([RECENT[k]]); }); return l; }
function expList(){ return arr(crm().expenses); }
function leadsNow(){ var L = null; try { if (typeof W._setLeads === 'function') W._setLeads(function(p){ if (Array.isArray(p)) L = p; return p; }); } catch (e) {} return arr(L || W.__gcLeadsLive || crm().leads); }
function me(){
  var m = {}; try { m = W._gcPmTrack ? W._gcPmTrack.me() : {}; } catch (e) {}
  var admin = !!m.admin; try { if (!admin && W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) admin = true; } catch (e) {}
  return { name: s(m.name), admin: admin, priv: !!m.priv || admin };
}
/* the office, admins and the job's PM — by role, never by a name */
function can(p){ var m = me(); return !!p && (m.priv || (!!m.name && low(p.pm) === low(m.name))); }
function canWo(p, w){ var m = me(); return can(p) || (!!w && !!m.name && low(w.pm) === low(m.name)); }
function toast(msg){ try { if (W._gcToast) { W._gcToast(msg); return; } } catch (e) {} try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.textContent = msg; t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483300;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font:14px Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }
function manual(what){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(what); } catch (e) {} ST.call(W, function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function push(){ try { if (W._gcPushAll) ST.call(W, function(){ try { W._gcPushAll(); } catch (e) {} }, 300); } catch (e) {} }

/* ── saves, through the CRM's own lists ── */
function saveList(setter, key, id, fn){
  if (typeof setter !== 'function') return false;
  var put = function(prev){ return Array.isArray(prev) ? prev.map(function(x){ if (!x || s(x.id) !== s(id)) return x; var q = fn(JSON.parse(JSON.stringify(x))); if (!q) return x; q.updatedAt = q.savedAt = nowIso(); return q; }) : prev; };
  try { setter(put); } catch (e) { return false; }
  try {
    var base = key === 'projects' ? proj(id) : null, list0 = Array.isArray(crm()[key]) ? crm()[key] : null;
    if (key === 'projects' && base && list0 && list0.indexOf(base) < 0) list0 = list0.map(function(x){ return x && s(x.id) === s(id) ? base : x; });   /* this page's newer copy */
    if (list0) {
      var next = put(list0); crm()[key] = next;
      if (key === 'projects') { var q = next.filter(function(x){ return x && s(x.id) === s(id); })[0]; if (q && q !== base) { Object.defineProperty(q, '__at', { value: Date.now(), enumerable: false }); MINE[s(id)] = q; } }
    }
  } catch (e) {}
  return true;
}
function saveJob(pid, fn, what){
  manual(what || 'account job');
  var before = proj(pid), b0 = before ? JSON.parse(JSON.stringify(before)) : null;
  var ok = saveList(W._setProjects, 'projects', pid, fn);
  /* the keys this change touched go through the CRM's single job writer (disk + cloud, any role, phone or desk) */
  try {
    var after = MINE[s(pid)] || proj(pid), keys = [];
    if (b0 && after) Object.keys(after).concat(Object.keys(b0)).forEach(function(k){ if (k === 'updatedAt' || k === 'savedAt' || keys.indexOf(k) >= 0) return; if (JSON.stringify(after[k]) !== JSON.stringify(b0[k])) keys.push(k); });
    if (keys.length && W._gcAut && W._gcAut.saveProject) {
      var vals = {}; keys.forEach(function(k){ vals[k] = after[k] === undefined ? undefined : JSON.parse(JSON.stringify(after[k])); });
      W._gcAut.saveProject(pid, function(q){ keys.forEach(function(k){ if (vals[k] === undefined) delete q[k]; else q[k] = JSON.parse(JSON.stringify(vals[k])); }); });
    } else push();
  } catch (e) { push(); }
  ST.call(W, repaintAll, 60); return ok;
}
function repaintAll(){ try { Array.prototype.forEach.call(D.querySelectorAll('.gcacct[data-acct-pid]'), function(b){ repaint(b, b.getAttribute('data-acct-pid'), b.hasAttribute('data-field')); }); } catch (e) {} }
function addJob(j){
  if (typeof W._setProjects !== 'function') return false;
  manual('work order → its own job');
  var add = function(prev){ return Array.isArray(prev) ? (prev.some(function(x){ return x && s(x.id) === s(j.id); }) ? prev : prev.concat([j])) : prev; };
  try { W._setProjects(add); } catch (e) { return false; }
  try { if (Array.isArray(crm().projects)) crm().projects = add(crm().projects); } catch (e) {}
  try { if (typeof W._gcEnsurePOs === 'function') ST.call(W, function(){ try { W._gcEnsurePOs(); } catch (e) {} }, 400); } catch (e) {}
  push(); return true;
}
function saveInvoices(fn){ if (typeof W._setInvoices !== 'function') return false; manual('work order invoice'); try { W._setInvoices(function(l){ return Array.isArray(l) ? fn(l) : l; }); } catch (e) { return false; } try { if (Array.isArray(crm().invoices)) crm().invoices = fn(crm().invoices); } catch (e) {} push(); return true; }
function saveExpenses(fn){ if (typeof W._setExpenses !== 'function') return false; manual('job cost → work order'); try { W._setExpenses(function(l){ return Array.isArray(l) ? fn(l) : l; }); } catch (e) { return false; } try { if (Array.isArray(crm().expenses)) crm().expenses = fn(crm().expenses); } catch (e) {} push(); return true; }
function logOf(w, what){ w.log = arr(w.log).concat([{ at: nowIso(), by: me().name, what: s(what).slice(0, 200) }]).slice(-60); return w; }
function setWo(pid, woId, fn, what){
  return saveJob(pid, function(q){ var ws = arr(q.workOrders), hit = false; q.workOrders = ws.map(function(w){ if (s(w.id) !== s(woId)) return w; hit = true; var x = fn(w); return x ? logOf(x, what) : w; }); return hit ? q : null; }, what);
}

/* ══ 1. 🏢 the account switch ══════════════════════════════════════════ */
function setAcct(pid, on){
  var p = proj(pid); if (!p) return { ok: false, error: 'That job is not here.' };
  if (!can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM makes a job an account.' };
  var m = me(), at = nowIso();
  saveJob(pid, function(q){ q.acctJob = !!on; if (on) { q.acctSince = q.acctSince || at; q.acctBy = q.acctBy || m.name; } q.acctLog = arr(q.acctLog).concat([{ at: at, by: m.name, what: on ? 'made an account (running list of small jobs)' : 'no longer an account (its work orders are kept)' }]).slice(-30); if (!Array.isArray(q.workOrders)) q.workOrders = []; return q; }, on ? 'made an account' : 'account off');
  return { ok: true };
}

/* ══ 2. work orders ═══════════════════════════════════════════════════ */
/* patch YEARACCT: a "Done on" day somebody typed means it is done */
function doneOn(f, w){ return f && s(f.doneAt) && s(f.doneAt).slice(0, 10) !== s(w && w.doneAt).slice(0, 10) && s(f.status) !== 'done' ? Object.assign({}, f, { status: 'done' }) : f; }
function add(pid, f){
  var p = proj(pid); if (!p) return { ok: false, error: 'That job is not here.' };
  if (!AJ.isAcct(p)) return { ok: false, error: 'Make the job an account first.' };
  if (!can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM adds work orders.' };
  var m = me(), at = nowIso(), id = AJ.nextId(p);
  f = doneOn(f, null);   /* patch YEARACCT */
  var w = AJ.clean(f, { id: id, requestedAt: today(), pm: s(p.pm), createdAt: at, createdBy: m.name, files: [] });
  if (f && f.from) w.from = f.from;
  if (!w.requestedAt) w.requestedAt = s(w.status) === 'done' && w.doneAt ? w.doneAt : today();   /* patch ACCTNOW: an old one typed in later */
  if (s(w.status) !== 'done') delete w.doneAt; else if (!w.doneAt) w.doneAt = today();   /* patch ACCTBOARD: typed in already done */
  logOf(w, 'added');
  saveJob(pid, function(q){ if (arr(q.workOrders).some(function(x){ return s(x.id) === id; })) return null; q.workOrders = arr(q.workOrders).concat([w]); return q; }, 'work order added');
  return { ok: true, id: id, wo: w };
}
function edit(pid, woId, f){
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w) return { ok: false, error: 'That work order is not here.' };
  if (!canWo(p, w)) return { ok: false, error: 'Only the office, an admin, the job\'s PM or the work order\'s PM changes it.' };
  if (w.movedTo) return { ok: false, error: 'It is its own job now (' + s(w.movedTo.name) + ').' };
  var was = s(w.status); f = doneOn(f, w);
  setWo(pid, woId, function(x){ var y = AJ.clean(f, x); if (s(y.status) === 'done' && was !== 'done') y.doneAt = y.doneAt || today(); if (s(y.status) !== 'done') delete y.doneAt; return y; }, 'edited' + (f && f.status && f.status !== was ? ' → ' + (AJ.LABEL[f.status] || f.status) : ''));
  return { ok: true };
}
function setStatus(pid, woId, st){ return edit(pid, woId, { status: st }); }
function archive(pid, woId){
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w) return { ok: false, error: 'That work order is not here.' };
  if (!can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM archives a work order.' };
  setWo(pid, woId, function(x){ x.archived = !x.archived; x.archivedAt = x.archived ? nowIso() : ''; x.archivedBy = x.archived ? me().name : ''; return x; }, w.archived ? 'restored' : 'archived (kept)');
  return { ok: true };
}
function attach(pid, woId, file){
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w) return Promise.resolve({ ok: false, error: 'That work order is not here.' });
  if (!canWo(p, w)) return Promise.resolve({ ok: false, error: 'Only the office, an admin or the PM adds photos / files.' });
  if (!file) return Promise.resolve({ ok: false, error: 'Pick a photo or a file.' });
  if (typeof W._gcStoreFile !== 'function') return Promise.resolve({ ok: false, error: 'The file store is not ready yet — try again in a moment.' });
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: pid, name: file.name, type: file.type })).then(function(meta){
    if (!meta || !/^sb:/.test(s(meta.ref))) return { ok: false, error: 'Could not store the file.' };
    var f = { ref: s(meta.ref), name: s(meta.name || file.name).slice(0, 140), type: s(meta.type || file.type).slice(0, 60), at: nowIso(), by: me().name };
    setWo(pid, woId, function(x){ if (arr(x.files).some(function(z){ return z.ref === f.ref; })) return null; x.files = arr(x.files).concat([f]).slice(-80); return x; }, 'file ' + f.name);
    return { ok: true, file: f };
  }, function(e){ return { ok: false, error: (e && e.message) || 'Could not store the file.' }; });
}

/* ══ 3. 🧾 Invoice this — the CRM's normal client invoice, on the account job ══ */
function invoice(pid, woId, o){
  o = o || {};
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w) return { ok: false, error: 'That work order is not here.' };
  if (!canWo(p, w)) return { ok: false, error: 'Only the office, an admin or the PM invoices a work order.' };
  if (w.movedTo) return { ok: false, error: 'It is its own job now — invoice it there.' };
  var open = AJ.invsOf(p, w, invList()).filter(function(i){ return !AJ.invPaid(i); });
  if (open.length && !o.again) return { ok: false, error: 'It already has an open invoice (' + s(open[0].invNum || open[0].id) + ').' };
  var inv = AJ.invoiceFor(p, w, { at: nowIso(), by: me().name, amt: o.amt, date: o.date || AJ.invDay([w], today()), num: o.num, sent: o.sent });
  if (!inv) return { ok: false, error: 'Type its price first — the CRM never guesses labor.' };
  RECENT[inv.id] = inv;
  var ok = false;
  try { if (typeof W._gcMergeInvoices === 'function') { W._gcMergeInvoices([inv]); ok = true; } } catch (e) {}
  if (!ok) ok = saveInvoices(function(l){ return l.some(function(i){ return i && s(i.id) === inv.id; }) ? l : l.concat([inv]); });
  else push();
  if (!ok) { delete RECENT[inv.id]; return { ok: false, error: 'The invoices list is not ready yet — try again in a moment.' }; }
  setWo(pid, woId, function(x){ x.invoiceIds = arr(x.invoiceIds).concat([inv.id]).filter(function(v, i, a){ return a.indexOf(v) === i; }); if (!x.doneAt && s(x.status) !== 'done') { x.status = 'done'; x.doneAt = inv.date; } return x; }, 'invoiced ' + usd(inv.amt) + ' (' + inv.id + (o.sent ? ', they already had it)' : ', a draft)'));
  return { ok: true, invoice: inv };
}

/* patch ACCTTYPE: an invoice the CRM already has is put on the small job that is typed in for it; it is never made a second time.
   → { inv } it is here and free, { error } it is somewhere else or for another amount, {} it is new */
function haveInvoice(pid, f){
  var p = proj(pid) || {}, nr = function(v){ return low(v).replace(/^(inv(oice)?|#|no\.?)\s*/i, '').replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }, k = nr(f.num), amt = Number(f.amt) || 0, same = function(i){ return Math.abs(AJ.invAmt(i) - amt) < 0.005; };
  var free = invList().filter(function(i){ return AJ.isClientInv(i) && i.archived !== true && !s(i.woId) && !arr2(i.woIds).length; }), here = free.filter(function(i){ return s(i.pid || i.projectId || i.jobId) === s(pid) && !arr(p.workOrders).some(function(w){ return arr2(w.invoiceIds).indexOf(s(i.id)) >= 0; }); });
  if (!k) { var d = here.filter(function(i){ return same(i) && s(i.date).slice(0, 10) === s(f.date); })[0]; return d ? { inv: d } : {}; }
  var hit = function(i){ return nr(i.invNum || i.number || i.num || i.qbNum) === k; }, h = here.filter(hit), g = h.filter(same)[0]; if (g) return { inv: g };
  if (h[0]) return { error: 'Invoice #' + s(f.num) + ' is already here for ' + usd(AJ.invAmt(h[0])) + '. Check the number or the price.' };
  var o = free.filter(function(i){ return s(i.pid || i.projectId || i.jobId) !== s(pid) && hit(i) && same(i) && !!(W._gcId && W._gcId.sameInvoice && W._gcId.sameInvoice(i, { type: 'client', pid: s(pid), client: s(p.client || p.customer), invNum: s(f.num), amt: amt, date: s(f.date) })); })[0];
  return o ? { error: 'Invoice #' + s(f.num) + ' is already here on ' + (s((proj(o.pid) || {}).name) || 'another job') + ', so it is not added again.' } : {};
}
function arr2(v){ return Array.isArray(v) ? v.map(s) : []; }
function putInvoice(pid, woId, invId){
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w || !can(p)) return { ok: false, error: 'That work order is not here.' };
  if (!saveInvoices(function(l){ return l.map(function(i){ return !i || s(i.id) !== s(invId) ? i : Object.assign({}, i, { woId: s(w.id), woTitle: s(w.title).slice(0, 120), woUnit: AJ.placeOf(w).slice(0, 160), woPutBy: me().name, updatedAt: nowIso(), savedAt: nowIso() }); }); })) return { ok: false, error: 'The invoices list is not ready yet. Try again in a moment.' };
  setWo(pid, woId, function(x){ x.invoiceIds = arr2(x.invoiceIds).concat([s(invId)]).filter(function(v, i, a){ return a.indexOf(v) === i; }); return x; }, 'its invoice was already here (' + s(invId) + ')');
  return { ok: true, invoice: invList().filter(function(i){ return s(i.id) === s(invId); })[0] };
}

/* patch ACCTBOARD: one invoice for several small jobs (a line each), and a draft they were already given marked sent */
function invoiceMany(pid, ids, o){
  o = o || {};
  var p = proj(pid), ws = (Array.isArray(ids) ? ids : []).map(function(id){ return p && AJ.get(p, id); }).filter(Boolean);
  if (!ws.length) return { ok: false, error: 'Tick the small jobs first.' };
  if (ws.length === 1) return invoice(pid, ws[0].id, o);
  if (!can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM invoices small jobs.' };
  for (var k = 0; k < ws.length; k++) {
    if (ws[k].movedTo) return { ok: false, error: s(ws[k].id) + ' is its own job now. Invoice it there.' };
    if (AJ.invsOf(p, ws[k], invList()).length) return { ok: false, error: s(ws[k].id) + ' ' + s(ws[k].title) + ' already has an invoice.' };
    if (!(Number(ws[k].price) > 0)) return { ok: false, error: 'Type a price for ' + s(ws[k].id) + ' ' + s(ws[k].title) + ' first.' };
  }
  var inv = AJ.invoiceForMany(p, ws, { at: nowIso(), by: me().name, date: o.date || AJ.invDay(ws, today()) }), ok = false; RECENT[inv.id] = inv;
  try { if (typeof W._gcMergeInvoices === 'function') { W._gcMergeInvoices([inv]); ok = true; } } catch (e) {}
  if (!ok) ok = saveInvoices(function(l){ return l.some(function(i){ return i && s(i.id) === inv.id; }) ? l : l.concat([inv]); }); else push();
  if (!ok) { delete RECENT[inv.id]; return { ok: false, error: 'The invoices list is not ready yet. Try again in a moment.' }; }
  saveJob(pid, function(q){ q.workOrders = arr(q.workOrders).map(function(x){ if (inv.woIds.indexOf(s(x.id)) < 0) return x; x.invoiceIds = (Array.isArray(x.invoiceIds) ? x.invoiceIds : []).concat([inv.id]); if (s(x.status) !== 'done') { x.status = 'done'; x.doneAt = x.doneAt || inv.date; } return logOf(x, 'on one invoice with ' + (inv.woIds.length - 1) + ' more (' + inv.id + ', a draft)'); }); return q; }, 'one invoice for several small jobs');
  return { ok: true, invoice: inv };
}
function markSent(ids){ ids = (ids || []).map(s); return saveInvoices(function(l){ return l.map(function(i){ if (!i || ids.indexOf(s(i.id)) < 0 || low(i.status) !== 'draft') return i; return Object.assign({}, i, { status: 'sent', sentDate: s(i.sentDate) || (s(i.date) && s(i.date) < today() ? s(i.date) : today()), sentHow: 'already had it', updatedAt: nowIso(), savedAt: nowIso() }); }); }); }

/* ══ 4. ↗ Split into its own job ═══════════════════════════════════════ */
function split(pid, woId, o){
  o = o || {};
  var p = proj(pid), w = p && AJ.get(p, woId); if (!w) return { ok: false, error: 'That work order is not here.' };
  if (!can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM splits a work order into its own job.' };
  if (w.movedTo) return { ok: false, error: 'It is already its own job (' + s(w.movedTo.name) + ').' };
  var m = me(), at = nowIso(), j = AJ.splitJob(p, w, { at: at, by: m.name });
  if (o.moveInvoice && AJ.invsOf(p, w, invList()).some(function(i){ return AJ.shared(i) && !AJ.invPaid(i); })) return { ok: false, error: 'Its invoice also covers other small jobs, so it stays here. Untick it and try again.' };
  j._dupOk = true;   /* patch SPLITJOB: its own job on purpose */
  try { if (W._gcLeadSrc2) j.leadSrcChecked = true; } catch (e) {}
  if (!addJob(j)) return { ok: false, error: 'The jobs list is not ready yet — try again in a moment.' };
  var moved = [];
  if (o.moveInvoice) {
    var unpaid = AJ.invsOf(p, w, invList()).filter(function(i){ return !AJ.invPaid(i); }).map(function(i){ return s(i.id); });
    if (unpaid.length) {
      saveInvoices(function(l){ return l.map(function(i){ if (!i || unpaid.indexOf(s(i.id)) < 0) return i; moved.push(s(i.id)); return Object.assign({}, i, { pid: j.id, po: '', movedFrom: { pid: s(p.id), po: s(p.autoPO || p.po), woId: s(w.id), at: at, by: m.name }, updatedAt: at }); }); });
      unpaid.forEach(function(id){ if (RECENT[id]) RECENT[id] = Object.assign({}, RECENT[id], { pid: j.id }); });
      moved = unpaid;
    }
  }
  setWo(pid, woId, function(x){ x.movedTo = { pid: j.id, name: j.name, at: at, by: m.name, invoices: moved }; x.archived = true; x.archivedAt = at; x.archivedBy = m.name; return x; }, 'split into its own job "' + j.name + '"' + (moved.length ? ' (its unpaid invoice moved with it)' : ''));
  return { ok: true, job: j, moved: moved };
}

/* ══ 5. intake at an account: "🏢 Add as a work order on <account>" ═══ */
function offerFor(rec){ try { return AJ.acctFor(rec, projects()); } catch (e) { return null; } }
function jobInvoices(pid){ return invList().filter(function(i){ return AJ.isClientInv(i) && s(i.pid || i.projectId) === s(pid); }); }
function addFromIntake(kind, id, acctPid){
  var rec = kind === 'job' ? proj(id) : leadsNow().filter(function(l){ return s(l.id) === s(id); })[0];
  var a = proj(acctPid);
  if (!rec || !a) return { ok: false, error: 'Not found.' };
  if (!AJ.isAcct(a)) return { ok: false, error: 'That job is not an account.' };
  if (!can(a)) return { ok: false, error: 'Only the office, an admin or the account\'s PM adds work orders.' };
  if (kind === 'job' && jobInvoices(id).length) return { ok: false, error: 'This job already has invoices — keep it as its own job.' };
  var m = me(), at = nowIso(), f = AJ.fromIntake(rec, kind, at, m.name);
  var wid = AJ.nextId(a), w = AJ.clean(f, { id: wid, pm: s(a.pm), createdAt: at, createdBy: m.name, files: [] });
  w.from = f.from; w.requestedAt = f.requestedAt; logOf(w, 'added from ' + kind + ' "' + s(rec.name || rec.client) + '"');
  saveJob(acctPid, function(q){ if (arr(q.workOrders).some(function(x){ return s(x.id) === wid; })) return null; q.workOrders = arr(q.workOrders).concat([w]); return q; }, 'work order from intake');
  var mark = function(q){ q.archived = true; q.mergedInto = s(a.id); q.mergedIntoPO = s(a.autoPO || a.po); q.mergedAt = at; q.mergedBy = m.name; q.mergedAs = 'work order'; q.woId = wid; q.acctWo = { pid: s(a.id), woId: wid, at: at, by: m.name }; if (kind === 'job') q.status = 'Archived'; return q; };
  if (kind === 'job') saveJob(id, mark, 'added as a work order'); else { manual('lead → work order'); saveList(W._setLeads, 'leads', id, mark); push(); }
  return { ok: true, id: wid, acct: a };
}
function notPart(kind, id){
  var fn = function(q){ q.acctOfferNo = true; return q; };
  if (kind === 'job') saveJob(id, fn, 'not part of the account'); else { saveList(W._setLeads, 'leads', id, fn); push(); }
  return { ok: true };
}
/* patch ACCTNOW: a big project of this account, put on it by a person and taken off again; it stays an ordinary project with its own money */
function link(pid, acctPid){
  var p = proj(pid), a = acctPid ? proj(acctPid) : null, m = me(), at = nowIso(); if (!p || acctPid && !a) return { ok: false, error: 'That job is not here.' };
  if (!can(p) || a && !can(a)) return { ok: false, error: 'Only the office, an admin or the job\'s PM does this.' };
  if (AJ.isAcct(p) || a && !AJ.isAcct(a)) return { ok: false, error: 'A project goes on an account.' };
  saveJob(pid, function(q){ q.acctPid = a ? s(a.id) : ''; if (!a && q.fromWorkOrder) q.acctPid = 'none'; q.acctPidLog = arr(q.acctPidLog).concat([{ at: at, by: m.name, what: a ? 'part of ' + s(a.name) : 'not part of an account' }]).slice(-20); return q; }, a ? 'part of an account' : 'not part of the account');
  return { ok: true };
}
/* the account an ordinary project is part of */
function acctOf(p){ if (!p || AJ.isAcct(p)) return null; var id = s(p.acctPid) || s(p.fromWorkOrder && p.fromWorkOrder.pid), a = id ? proj(id) : null; return a && AJ.isAcct(a) && !AJ.gone(a) ? a : null; }
/* LEADSRC2 asks: a NEW record at an account is not merged into the account by itself — offered here instead (a line, no pop-up) */
var TOLD = {};
function noticeNew(kind, r){
  var o = offerFor(r); if (!o) return false;
  if (!TOLD[kind + s(r.id)]) { TOLD[kind + s(r.id)] = 1; toast('🏢 ' + (kind === 'job' ? 'New job' : 'New lead') + ' “' + s(r.name || r.client) + '” is at the account ' + s(o.p.name) + ' — open it to add it as a work order.'); }
  return true;
}

/* ══ 6. job costs → a work order (optional); e-mailed invoices / bills booked on an account ═══ */
/* patch ACCTNOW: the costs of the job, each one once (the CRM's one cost count: a bill and its own cost line are one), sub and supplier bills too; one that still
   waits for approval is listed but is not a cost yet. ids = the records it stands on */
function costsOf(pid){
  var out = [], on = {}, ex = expList().filter(function(e){ return s(e.pid || e.jobId || e.projectId) === s(pid) && e.deleted !== true; });
  if (typeof W._gcJobCostRows !== 'function') return ex.map(function(e){ return { ids: [s(e.id)], woId: s(e.woId), amt: Number(e.amt != null ? e.amt : e.amount) || 0, who: s(e.vendor || e.payee), desc: s(e.desc || e.description), date: s(e.date), counts: true }; });
  var now = {}; ex.concat(invList()).forEach(function(r){ if (r && r.id != null) now[s(r.id)] = s(r.woId); });   /* the count is kept by the CRM until an amount changes; the small job is read fresh */
  arr(W._gcJobCostRows(pid)).forEach(function(x){
    var e = x.e || {}, b = x.bill || null, v = x.v || e, ids = [e.__reg ? '' : s(e.id), b ? s(b.id) : ''].filter(function(i, k, a){ return i && a.indexOf(i) === k; }); if (!ids.length) return;
    ids.forEach(function(i){ on[i] = 1; }); out.push({ ids: ids, woId: ids.map(function(i){ return i in now ? now[i] : i === s(e.id) ? s(e.woId) : ''; }).filter(Boolean)[0] || '', amt: Number(x.amt) || 0, who: s(v.vendor || v.payee || v.sub), desc: s(v.desc || v.description), date: s(x.on || v.date), counts: true });
  });
  ex.forEach(function(e){ if (on[s(e.id)] || /^(void|voided|rejected|excluded|denied|income|payment)$/i.test(s(e.status)) || /^(income|payment|mpo|cardpayment)$/i.test(s(e.type))) return; out.push({ ids: [s(e.id)], woId: s(e.woId), amt: Number(e.amt != null ? e.amt : e.amount) || 0, who: s(e.vendor || e.payee), desc: s(e.desc || e.description), date: s(e.date), counts: false }); });
  return out;
}
function costRecs(pid){ return costsOf(pid).filter(function(c){ return c.counts; }).map(function(c){ return { pid: s(pid), woId: c.woId, amt: c.amt }; }); }
function tagCost(expId, pid, woId){
  var p = proj(pid); if (!p || !can(p)) return { ok: false, error: 'Only the office, an admin or the job\'s PM tags costs.' };
  var w = woId ? AJ.get(p, woId) : null; if (woId && !w) return { ok: false, error: 'That work order is not here.' };
  var ids = [].concat(expId).map(s), I = invList(), E = expList(), ok = true, set = function(e){ return !e || ids.indexOf(s(e.id)) < 0 || AJ.isClientInv(e) && /client/i.test(s(e.type)) ? e : Object.assign({}, e, { woId: w ? s(w.id) : '', woTitle: w ? s(w.title) : '', woTagBy: me().name, woTagAt: nowIso() }); };
  if (E.some(function(e){ return ids.indexOf(s(e.id)) >= 0; })) ok = saveExpenses(function(l){ return l.map(set); });
  if (I.some(function(i){ return ids.indexOf(s(i.id)) >= 0; })) ok = saveInvoices(function(l){ return l.map(function(i){ var q = set(i); if (q !== i) q.updatedAt = q.savedAt = nowIso(); return q; }); }) && ok;   /* patch ACCTNOW: a sub or supplier bill */
  return ok ? { ok: true } : { ok: false, error: 'The costs list is not ready yet.' };
}
/* patch MONEY's bookers call this: an invoice / bill on an account job gets the work order the paper names (the server's read, else here) */
function tagRecord(x, rec, pid){
  try {
    var p = proj(pid); if (!x || !p || !AJ.isAcct(p)) return x;
    var si = (rec && rec.si) || {}, r = si.read || {}, wo = null;
    if (si.job && si.job.wo && s(si.job.pid) === s(pid) && AJ.get(p, si.job.wo.id)) wo = si.job.wo;
    if (!wo) wo = AJ.woFor(p, [s(r.customer), s(r.jobAddress), s(r.memo), s(r.description), arr(r.lines).map(function(l){ return s(l.desc || l.description); }).join(' '), s(rec && rec.subject)].concat(arr(rec && rec.files).map(function(f){ return s(f.name); })).join(' '));
    if (!wo) return x;
    var w = AJ.get(p, wo.id) || {};
    x.woId = s(wo.id); x.woTitle = s(w.title || wo.title); x.woUnit = s(w.unit); x.woWhy = s(wo.why);
    if (s(x.type) === 'client') { x.drawType = x.drawType || ('Work order ' + x.woId + ' — ' + x.woTitle); x.desc = 'Work order ' + x.woId + ' — ' + x.woTitle + (x.woUnit ? ' (' + x.woUnit + ')' : '') + ' · ' + s(x.desc); }
    ST.call(W, function(){ try { setWo(pid, x.woId, function(y){ if (s(x.type) === 'client') y.invoiceIds = arr(y.invoiceIds).concat([s(x.id)]).filter(function(v, i, a){ return a.indexOf(v) === i; }); return y; }, (s(x.type) === 'client' ? 'e-mailed invoice ' : 'cost ') + s(x.invNum || x.id) + ' attached (' + s(wo.why) + ')'); } catch (e) {} }, 50);
  } catch (e) {}
  return x;
}

/* ══ the page ══════════════════════════════════════════════════════════ */
function css(){
  if (D.getElementById('gc-acct-css')) return;
  var st = D.createElement('style'); st.id = 'gc-acct-css';
  st.textContent = '.gcacct{margin:10px 0;padding:10px 12px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#0f172a;font:14px Arial,sans-serif;box-sizing:border-box}' +
    '.gcacct h3{margin:0 0 4px;font-size:16px}.gcacct-mut{color:#64748b;font-size:12.5px}.gcacct-sum{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.gcacct-sum span{background:#f1f5f9;border-radius:8px;padding:3px 8px;font-size:12.5px}' +
    '.gcacct-b{padding:6px 11px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;cursor:pointer;min-height:34px;margin:4px 6px 0 0;font-size:13px}.gcacct-b.go{background:#0f766e;border-color:#0f766e;color:#fff}.gcacct-b.warn{background:#b45309;border-color:#b45309;color:#fff}' +
    '.gcacct-wo{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:8px 0}.gcacct-wo.moved,.gcacct-wo.arch{opacity:.7;background:#f8fafc}.gcacct-chip{display:inline-block;border-radius:999px;padding:2px 9px;font:800 11.5px Arial,sans-serif;background:#e2e8f0;color:#0f172a;margin-left:6px}' +
    '.gcacct-chip.new{background:#fef3c7;color:#92400e}.gcacct-chip.scheduled{background:#e0f2fe;color:#075985}.gcacct-chip.in_progress{background:#ede9fe;color:#5b21b6}.gcacct-chip.done{background:#dcfce7;color:#166534}.gcacct-chip.invoiced{background:#ffedd5;color:#9a3412}.gcacct-chip.paid{background:#bbf7d0;color:#14532d}.gcacct-chip.moved{background:#f1f5f9;color:#475569}' +
    '.gcacct-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin:8px 0;padding:8px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0}.gcacct-form label{display:flex;flex-direction:column;font-size:12px;font-weight:700;color:#334155;gap:3px}' +
    '.gcacct-form input,.gcacct-form select,.gcacct-form textarea{font:14px Arial,sans-serif;padding:7px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;box-sizing:border-box;width:100%}.gcacct-form .wide{grid-column:1/-1}' +
    '.gcacct-offer{margin:8px 0;padding:8px 10px;border-radius:10px;background:#fef9c3;border:1px solid #facc15;color:#0f172a;font:13.5px Arial,sans-serif}.gcacct-err{color:#b91c1c;font-weight:700;margin-top:4px}.gcacct-ok{color:#166534;font-weight:700;margin-top:4px}' +
    '.gcacct-conf{margin-top:6px;padding:8px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74}' +
    '.gcacct.big{font-size:16px;border-radius:16px;padding:14px}.gcacct.big h3{font-size:19px}.gcacct.big .gcacct-b{min-height:52px;font-size:16px;padding:10px 14px;border-radius:12px;margin:6px 6px 0 0}.gcacct.big .gcacct-b.full{width:100%;margin:8px 0 0}' +
    '.gcacct.big .gcacct-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.gcacct.big .gcacct-acts .gcacct-b{margin:0;width:100%;justify-content:center}.gcacct.big .gcacct-acts .gcacct-b.main{grid-column:1/-1}' +
    '.gcacct.big .gcacct-wo{padding:12px;border-radius:14px}.gcacct.big .gcacct-form{grid-template-columns:1fr}.gcacct.big .gcacct-form input,.gcacct.big .gcacct-form select,.gcacct.big .gcacct-form textarea{font-size:17px;padding:12px;border-radius:10px}' +
    '@media (max-width:600px){.gcacct-form{grid-template-columns:1fr}}';
  (D.head || D.documentElement).appendChild(st);
}
var UI = {};   /* per job: { form: 'new' | woId, split: woId, cost: woId, all: bool, msg: { key: [ok, text] } } */
function ui(pid){ return UI[pid] || (UI[pid] = { form: '', split: '', cost: '', all: false, msg: {} }); }
var NEXT = { 'new': ['scheduled', '📅 Scheduled'], scheduled: ['in_progress', '▶ Start'], in_progress: ['done', '✓ Done'] };
function btn(a, label, cls, extra){ return '<button type="button" class="gcacct-b ' + (cls || '') + '" data-acct-a="' + a + '"' + (extra || '') + '>' + label + '</button>'; }
function msgHtml(u, k){ var m = u.msg[k]; return m ? '<div class="' + (m[0] ? 'gcacct-ok' : 'gcacct-err') + '" data-acct-msg="' + esc(k) + '">' + esc(m[1]) + '</div>' : ''; }
function userOpts(cur){ var names = users().filter(function(u){ return u.active !== false && s(u.name); }).map(function(u){ return s(u.name); }); if (s(cur) && names.indexOf(s(cur)) < 0) names.unshift(s(cur)); return '<option value="">—</option>' + names.map(function(n){ return '<option' + (n === s(cur) ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join(''); }
function formHtml(p, w, big){
  w = w || { requestedAt: today(), pm: s(p.pm), status: 'new', price: '' };
  var f = function(k, label, inner, wide){ return '<label' + (wide ? ' class="wide"' : '') + '>' + label + inner + '</label>'; };
  var inp = function(k, type, ph){ return '<input data-f="' + k + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' inputmode="decimal" step="0.01" min="0"' : '') + ' value="' + esc(w[k]) + '" placeholder="' + esc(ph || '') + '">'; };
  return '<div class="gcacct-form" data-acct-form="' + esc(w.id || 'new') + '">' +
    f('title', 'What is it (short)', inp('title', 'text', 'e.g. Leaky kitchen faucet'), true) +
    f('unit', 'Unit / location', inp('unit', 'text', 'e.g. Unit 4B, clubhouse')) +
    f('address', 'Address, if it is another place', inp('address', 'text', 'blank: ' + (s(p.address) || 'the account\'s address'))) +
    f('custPo', 'Their PO / work order #', inp('custPo', 'text', 'if they gave one')) +
    f('requestedAt', 'Date requested', inp('requestedAt', 'date')) +
    f('requestedBy', 'Who asked', inp('requestedBy', 'text', 'name · phone')) +
    f('what', 'What to fix (the customer sees this)', '<textarea data-f="what" rows="' + (big ? 4 : 2) + '" placeholder="what they told us">' + esc(w.what) + '</textarea>', true) +
    f('pm', 'PM', '<select data-f="pm">' + userOpts(w.pm) + '</select>') +
    f('crew', 'Crew / sub', inp('crew', 'text', 'who does it')) +
    f('schedDate', 'Scheduled for', inp('schedDate', 'date')) +
    f('doneAt', 'Done on', inp('doneAt', 'date')) +
    f('status', 'Status', '<select data-f="status">' + AJ.STEPS.map(function(k){ return '<option value="' + k + '"' + (s(w.status || 'new') === k ? ' selected' : '') + '>' + AJ.LABEL[k] + '</option>'; }).join('') + '</select>') +
    f('price', 'Price / estimate $ (blank until you know it)', inp('price', 'number', 'blank — never guessed')) +
    f('notes', 'Office note (stays in the office)', '<textarea data-f="notes" rows="2">' + esc(w.notes) + '</textarea>', true) +
    '<div class="wide">' + btn('save', w.id ? '💾 Save' : '＋ Add work order', 'go' + (big ? ' full' : ''), ' data-wo="' + esc(w.id || '') + '"') + btn('cancel', 'Cancel', big ? 'full' : '') + '</div></div>';
}
function woHtml(p, w, t, u, big){
  var st = t ? t.status : AJ.statusOf(p, w, invList()), mine = canWo(p, w), moved = !!w.movedTo;
  var invs = AJ.invsOf(p, w, invList()), open = invs.filter(function(i){ return !AJ.invPaid(i); });
  var sub = [esc(AJ.placeOf(w)), w.requestedAt ? 'asked ' + day(w.requestedAt) + (s(w.requestedBy) ? ' by ' + esc(s(w.requestedBy)) : '') : '', s(w.pm) ? 'PM ' + esc(s(w.pm)) : '', s(w.crew) ? 'crew ' + esc(s(w.crew)) : '', w.schedDate ? '📅 ' + day(w.schedDate) : '', w.doneAt ? 'done ' + day(w.doneAt) : ''].filter(Boolean).join(' · ');
  var h = '<div class="gcacct-wo' + (moved ? ' moved' : w.archived ? ' arch' : '') + '" data-acct-wo="' + esc(w.id) + '">' +
    '<div><b>' + esc(w.id) + ' · ' + esc(w.title) + '</b><span class="gcacct-chip ' + st + '" data-acct-st="' + st + '">' + esc(AJ.LABEL[st] || st) + '</span>' + (w.archived && !moved ? '<span class="gcacct-chip">archived</span>' : '') + '</div>' +
    (sub ? '<div class="gcacct-mut">' + sub + '</div>' : '') + (s(w.what) ? '<div style="margin-top:3px;white-space:pre-wrap">' + esc(w.what) + '</div>' : '') +
    '<div class="gcacct-mut" style="margin-top:3px">' + (s(w.price) === '' ? 'Price: <i>not entered yet</i>' : 'Price ' + usd(w.price)) + (t && t.invoiced ? ' · invoiced ' + usd(t.invoiced) : '') + (t && t.paid ? ' · paid ' + usd(t.paid) : '') + (t && t.owed ? ' · they owe ' + usd(t.owed) : '') + (t && t.cost ? ' · costs ' + usd(t.cost) : '') + '</div>' +
    invs.map(function(i){ return '<div class="gcacct-mut" data-acct-inv="' + esc(i.id) + '">🧾 ' + esc(s(i.invNum) ? '#' + s(i.invNum) : s(i.id)) + ' · ' + usd(AJ.partOf(i, w)) + (AJ.shared(i) ? ' of ' + usd(i.amt || i.amount) : '') + ' · ' + esc(AJ.invPaid(i) ? 'paid' : s(i.status) || 'draft') + '</div>'; }).join('') +
    (s(w.notes) ? '<div class="gcacct-mut">📝 ' + esc(w.notes) + '</div>' : '') +
    (arr(w.files).length ? '<div class="gcacct-mut">' + arr(w.files).map(function(f, i){ return '<a href="#" data-acct-a="file" data-wo="' + esc(w.id) + '" data-i="' + i + '">📎 ' + esc(f.name) + '</a>'; }).join(' · ') + '</div>' : '') +
    (moved ? '<div class="gcacct-mut">↗ Moved to its own job <a href="#" data-acct-a="openjob" data-pid="' + esc(w.movedTo.pid) + '">' + esc(w.movedTo.name) + '</a> ' + day(w.movedTo.at) + ' (' + esc(w.movedTo.by) + ')</div>' : '');
  if (!moved && mine) {
    var nx = NEXT[s(w.status)] && !invs.length ? NEXT[s(w.status)] : null, full = big ? ' full' : '';
    h += '<div class="gcacct-acts">' + (nx && !w.archived ? btn('step', nx[1], 'go main' + full, ' data-wo="' + esc(w.id) + '" data-st="' + nx[0] + '"') : '') +
      (!w.archived && !open.length ? btn('invoice', '🧾 Invoice this', full, ' data-wo="' + esc(w.id) + '"') : '') +
      btn('edit', '✏️ Edit', full, ' data-wo="' + esc(w.id) + '"') +
      '<label class="gcacct-b' + full + '" style="display:inline-flex;align-items:center;gap:4px">📷 Photo / file<input type="file" accept="image/*,application/pdf" data-acct-file="' + esc(w.id) + '" style="display:none" multiple></label>' +
      (can(p) && !w.archived ? btn('splitask', '↗ Split into its own job', full, ' data-wo="' + esc(w.id) + '"') : '') +
      (can(p) && !big ? btn('cost', '💵 Costs', '', ' data-wo="' + esc(w.id) + '"') : '') +
      (can(p) && !big ? btn('archive', w.archived ? '↩ Restore' : '🗄 Archive', '', ' data-wo="' + esc(w.id) + '"') : '') + '</div>';
    if (u.form === s(w.id)) h += formHtml(p, w, big);
    if (u.split === s(w.id)) {
      h += '<div class="gcacct-conf" data-acct-conf="' + esc(w.id) + '"><b>Make “' + esc(w.title) + '” its own job?</b><div class="gcacct-mut">Same customer, address and PM; its notes, photos and files go with it. The work order stays here as “moved to job …” (kept, never deleted).</div>' +
        (open.length ? '<label style="display:block;margin-top:6px"><input type="checkbox" data-acct-moveinv="1"> Also move its unpaid invoice ' + esc(s(open[0].invNum) || s(open[0].id)) + ' (' + usd(open[0].amt || open[0].amount) + ') to the new job</label>' : '') +
        btn('split', '↗ Make it its own job', 'warn' + full, ' data-wo="' + esc(w.id) + '"') + btn('cancel', 'Cancel', full) + '</div>';
    }
    if (u.cost === s(w.id)) {
      var ex = costsOf(p.id).filter(function(e){ return !e.woId || e.woId === s(w.id); });
      h += '<div class="gcacct-conf" data-acct-costs="' + esc(w.id) + '"><b>Job costs on this work order</b>' +
        (ex.length ? ex.map(function(e){ return '<div><label><input type="checkbox" data-acct-cost="' + esc(e.ids.join('|')) + '"' + (e.woId ? ' checked' : '') + '> ' + esc(e.who || 'Cost') + ' · ' + usd(e.amt) + ' · ' + esc(day(e.date)) + ' <span class="gcacct-mut">' + esc(e.desc.slice(0, 80)) + (e.counts ? '' : ' · waits for approval') + '</span></label></div>'; }).join('') : '<div class="gcacct-mut">No bills or receipts on the account yet.</div>') +
        btn('cancel', 'Close') + '</div>';
    }
  }
  return h + msgHtml(u, s(w.id)) + '</div>';
}
function offerHtml(kind, rec, o, big){
  var a = o.p, own = kind === 'job' && jobInvoices(rec.id).length;   /* patch ACCTNOW: a big project stays its own; one with invoices can only be that */
  return '<div class="gcacct-offer" data-acct-offer="' + esc(a.id) + '">🏢 This looks like work at the account <b>' + esc(a.name) + '</b>' + (s(a.autoPO) ? ' (PO ' + esc(a.autoPO) + ')' : '') + ' — same ' + esc(o.how) + '. Small repairs go on its running list.' +
    '<div>' + (own ? '' : btn('intake', '🏢 Add as a work order on ' + esc(a.name), 'go' + (big ? ' full' : ''), ' data-kind="' + kind + '" data-id="' + esc(rec.id) + '" data-acct="' + esc(a.id) + '"')) + (kind === 'job' ? btn('link', 'Its own project, part of ' + esc(a.name), big ? 'full' : '', ' data-acct="' + esc(a.id) + '"') : '') + btn('notpart', 'Not part of it', big ? 'full' : '', ' data-kind="' + kind + '" data-id="' + esc(rec.id) + '"') + '</div></div>';
}
function sectionHtml(p, big){
  var u = ui(s(p.id)), h = '';
  if (!AJ.isAcct(p)) {
    var o = !s(p.mergedInto) && !p.archived ? offerFor(p) : null;
    if (o && can(p)) h += offerHtml('job', p, o, big);
    var of = s(p.acctPid) ? acctOf(p) : null; if (of) h += '<div class="gcacct-mut" data-acct-of="' + esc(of.id) + '">Part of <a href="#" data-acct-a="openjob" data-pid="' + esc(of.id) + '">' + esc(of.name) + '</a>' + (can(p) ? ' ' + btn('unlink', 'Undo', '') : '') + '</div>';
    if (p.fromWorkOrder && s(p.fromWorkOrder.pid)) h += '<div class="gcacct-mut" data-acct-from="1">🧰 From work order ' + esc(p.fromWorkOrder.woId) + ' on <a href="#" data-acct-a="openjob" data-pid="' + esc(p.fromWorkOrder.pid) + '">' + esc(p.fromWorkOrder.acct) + '</a>' +
      (arr(p.fromWorkOrder.files).length ? ' · ' + arr(p.fromWorkOrder.files).map(function(f, i){ return '<a href="#" data-acct-a="fromfile" data-i="' + i + '">📎 ' + esc(f.name) + '</a>'; }).join(' · ') : '') + '</div>';
    if (s(p.mergedAs) === 'work order' && s(p.mergedInto)) h += '<div class="gcacct-mut">🏢 Added as ' + esc(p.woId) + ' on <a href="#" data-acct-a="openjob" data-pid="' + esc(p.mergedInto) + '">the account</a> ' + day(p.mergedAt) + ' (' + esc(p.mergedBy) + ') — this job is archived, kept.</div>';
    if (can(p) && !p.archived && !s(p.mergedInto)) h += '<div class="gcacct-mut" style="margin-top:4px">' + btn('make', '🏢 Make this an account — running list of small jobs', big ? 'full' : '') + (arr(p.workOrders).length ? ' (it has ' + arr(p.workOrders).length + ' work orders kept)' : '') + '</div>';
    return h ? h + msgHtml(u, '_') : '';
  }
  var t = AJ.totals(p, invList(), costRecs(p.id)), all = AJ.list(p, true), shown = all.filter(function(w){ return u.all || (!w.archived && !w.movedTo && !/^(paid)$/.test(t.byWo[s(w.id)] ? t.byWo[s(w.id)].status : '')); });
  shown.sort(function(a, b){ var o = { 'new': 0, scheduled: 1, in_progress: 2, done: 3, invoiced: 4, paid: 5, moved: 6 }; var sa = (t.byWo[s(a.id)] || {}).status || (a.movedTo ? 'moved' : 'new'), sb = (t.byWo[s(b.id)] || {}).status || (b.movedTo ? 'moved' : 'new'); return (o[sa] - o[sb]) || (s(b.requestedAt) > s(a.requestedAt) ? 1 : -1); });
  h += '<h3>🏢 Account — running list of small jobs</h3>' +
    '<div class="gcacct-sum" data-acct-sum="1"><span><b>' + t.open + '</b> open</span><span><b>' + t.done + '</b> done / invoiced</span><span>priced ' + usd(t.price) + '</span><span>invoiced ' + usd(t.invoiced) + '</span><span>paid ' + usd(t.paid) + '</span><span>costs on work orders ' + usd(t.cost) + '</span>' + (t.untaggedCost ? '<span>other job costs ' + usd(t.untaggedCost) + '</span>' : '') + '</div>' +
    '<div class="gcacct-mut">Each work order is progressed and invoiced on its own; all the info stays on this one job.</div>' +
    (can(p) ? btn('new', '＋ Add work order', 'go' + (big ? ' full' : '')) : '') + btn('all', u.all ? 'Open only' : 'Show all (' + all.length + ')', big ? 'full' : '') +
    (me().priv && !big ? btn('unmake', 'Not an account any more', '') : '') + msgHtml(u, '_');
  if (u.form === 'new') h += formHtml(p, null, big);
  h += shown.length ? shown.map(function(w){ return woHtml(p, w, t.byWo[s(w.id)], u, big); }).join('') : '<div class="gcacct-mut" style="margin-top:6px">No ' + (u.all ? '' : 'open ') + 'work orders' + (can(p) ? ' — ＋ Add work order' : '') + '.</div>';
  return h;
}
function readForm(box, key){
  var fm = box.querySelector('[data-acct-form="' + key + '"]'), out = {};
  if (!fm) return out;
  Array.prototype.forEach.call(fm.querySelectorAll('[data-f]'), function(el){ out[el.getAttribute('data-f')] = el.value; });
  return out;
}
function openJob(pid){ try { if (!proj(pid)) return; if (typeof W._gcGoToTaskJob === 'function') W._gcGoToTaskJob(pid, ''); else if (W._navToJob) W._navToJob(pid); } catch (e) {} }
function openFile(f){ try { if (!f || !f.ref) return; if (typeof W._gcFileUrl === 'function') W._gcFileUrl(f.ref).then(function(u){ try { W.open(u, '_blank', 'noopener'); } catch (e) {} }); } catch (e) {} }
function wire(box, pid, big){
  if (box.__acctWired) return; box.__acctWired = true;
  box.addEventListener('change', function(ev){
    var t = ev.target; if (!t || !t.getAttribute) return;
    var wid = t.getAttribute('data-acct-file');
    if (wid && t.files && t.files.length) {
      var u = ui(pid), fs = Array.prototype.slice.call(t.files);
      u.msg[wid] = [true, '⏳ Saving ' + fs.length + ' file' + (fs.length === 1 ? '' : 's') + '…']; repaint(box, pid, big);
      fs.reduce(function(pr, f){ return pr.then(function(n){ return attach(pid, wid, f).then(function(r){ if (!r.ok) throw new Error(r.error); return n + 1; }); }); }, Promise.resolve(0))
        .then(function(n){ u.msg[wid] = [true, '📎 ' + n + ' added']; repaint(box, pid, big); }, function(e){ u.msg[wid] = [false, (e && e.message) || 'Could not save the file.']; repaint(box, pid, big); });
      return;
    }
    var ce = t.getAttribute('data-acct-cost');
    if (ce) { var u2 = ui(pid), r = tagCost(ce.split('|'), pid, t.checked ? u2.cost : ''); if (!r.ok) u2.msg[u2.cost] = [false, r.error]; ST.call(W, function(){ repaint(box, pid, big); }, 250); }
  });
  box.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-acct-a]'); if (!b || !box.contains(b)) return;
    ev.preventDefault(); ev.stopPropagation();
    var a = b.getAttribute('data-acct-a'), wid = s(b.getAttribute('data-wo')), u = ui(pid), r = null, key = wid || '_';
    u.msg = {};
    if (a === 'make') r = setAcct(pid, true);
    else if (a === 'unmake') r = setAcct(pid, false);
    else if (a === 'new') { u.form = u.form === 'new' ? '' : 'new'; u.split = u.cost = ''; }
    else if (a === 'all') u.all = !u.all;
    else if (a === 'cancel') { u.form = u.split = u.cost = ''; }
    else if (a === 'edit') { u.form = u.form === wid ? '' : wid; u.split = u.cost = ''; }
    else if (a === 'save') { var f = readForm(box, wid || 'new'); r = wid ? edit(pid, wid, f) : add(pid, f); if (r.ok) { u.form = ''; if (!wid) { key = s(r.id); r = { ok: true, text: '＋ ' + r.id + ' added' }; } } }
    else if (a === 'step') r = setStatus(pid, wid, b.getAttribute('data-st'));
    else if (a === 'invoice') { r = invoice(pid, wid); if (r.ok) r.text = '🧾 Draft invoice ' + usd(r.invoice.amt) + ' made on this account' + (r.invoice.date !== today() ? ', dated ' + day(r.invoice.date) : '') + ' — nothing was sent. Send it from Invoices.'; }
    else if (a === 'splitask') { u.split = u.split === wid ? '' : wid; u.form = u.cost = ''; }
    else if (a === 'split') { var mv = box.querySelector('[data-acct-conf="' + wid + '"] [data-acct-moveinv]'); r = split(pid, wid, { moveInvoice: !!(mv && mv.checked) }); if (r.ok) { u.split = ''; r.text = '↗ Now its own job: ' + r.job.name + (r.moved.length ? ' (its unpaid invoice moved with it)' : ''); } }
    else if (a === 'cost') { u.cost = u.cost === wid ? '' : wid; u.form = u.split = ''; }
    else if (a === 'archive') r = archive(pid, wid);
    else if (a === 'intake') { r = addFromIntake(b.getAttribute('data-kind'), b.getAttribute('data-id'), b.getAttribute('data-acct')); if (r.ok) r.text = '🏢 Added as ' + r.id + ' on ' + s(r.acct.name) + ' — this record is archived (kept).'; key = '_'; }
    else if (a === 'link') { r = link(pid, b.getAttribute('data-acct')); if (r.ok) r.text = '✓ Part of the account. It stays its own project.'; }
    else if (a === 'unlink') r = link(pid, '');
    else if (a === 'notpart') { r = notPart(b.getAttribute('data-kind'), b.getAttribute('data-id')); key = '_'; }
    else if (a === 'openjob') { openJob(b.getAttribute('data-pid')); return; }
    else if (a === 'file') { var p0 = proj(pid), w0 = p0 && AJ.get(p0, wid); openFile(w0 && arr(w0.files)[+b.getAttribute('data-i')]); return; }
    else if (a === 'fromfile') { var p1 = proj(pid); openFile(p1 && p1.fromWorkOrder && arr(p1.fromWorkOrder.files)[+b.getAttribute('data-i')]); return; }
    if (r) u.msg[key] = [!!r.ok, r.ok ? (r.text || '✓ Saved') : r.error];
    repaint(box, pid, big);
    ST.call(W, function(){ repaint(box, pid, big); }, 400);
  });
}
function sig(p){ try { return JSON.stringify([p.acctJob, p.acctPid, p.acctOfferNo, p.workOrders, p.fromWorkOrder, p.mergedInto, p.archived, p.pm, invList().filter(function(i){ return s(i.pid) === s(p.id); }).map(function(i){ return [i.id, i.status, i.woId, i.paidDate, i.amt, i.amountPaid]; }), costsOf(p.id), JSON.stringify(ui(s(p.id)))]); } catch (e) { return String(Math.random()); } }
function repaint(box, pid, big){
  var p = proj(pid); if (!p || !box) return;
  if (box.contains(D.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(D.activeElement.tagName) && box.__sig) return;   /* never under the person's typing */
  var k = sig(p); if (box.__sig === k) return; box.__sig = k;
  var html = sectionHtml(p, big);
  box.style.display = html ? '' : 'none';
  box.innerHTML = html;
}
function makeBox(pid, big){ css(); var b = D.createElement('div'); b.className = 'gcacct' + (big ? ' big' : ''); b.setAttribute('data-acct-pid', s(pid)); if (big) b.setAttribute('data-field', '1'); wire(b, s(pid), big); repaint(b, s(pid), big); return b; }

/* desk: the job page, under the 🏠 · 🔐 · 📋 bar */
function deskPaint(){
  if (D.hidden || D.documentElement.classList.contains('_fieldmode')) return;
  var main = D.querySelector('main'); if (!main) return;
  var op = W._gcOpenProject, p = op && op.id ? proj(op.id) : null;
  var boxes = main.querySelectorAll('.gcacct:not([data-field])');
  if (!p) { if (W.__gcRowGone && !W.__gcRowGone(boxes)) return; Array.prototype.forEach.call(boxes, function(x){ x.remove(); }); return; }
  var back = null, bs = main.getElementsByTagName('button');
  for (var i = 0; i < bs.length && i < 80; i++) if (/^\s*←\s*All Projects\s*$/.test(bs[i].textContent || '')) { back = bs[i]; break; }
  if (!back || typeof W._gcJobBox !== 'function') return;
  var root = W._gcJobBox(back), have = root.querySelector(':scope > .gcacct:not([data-field])');
  Array.prototype.forEach.call(boxes, function(x){ if (x !== have) x.remove(); });
  if (have && have.getAttribute('data-acct-pid') === s(p.id)) { repaint(have, s(p.id), false); return; }
  if (have) have.remove();
  var box = makeBox(p.id, false), after = root.querySelector(':scope > .gcx10-jobbar') || root.querySelector(':scope > .gcx9-bars');
  root.insertBefore(box, after ? after.nextSibling : root.firstChild);
}
/* GrayCo Field: the job page (big buttons) */
var FIELD_PID = null;
function wrapDash(){
  var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcAcct) return;
  var w = function(jobId){ FIELD_PID = jobId; var r = f.apply(this, arguments); ST.call(W, fieldPaint, 0); ST.call(W, fieldPaint, 700); return r; };
  w.__gcAcct = true; try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  W._gcJobDashboard = w;
}
function fieldPaint(){
  var ov = D.getElementById('_gcJobDash'); if (!ov || !FIELD_PID) return;
  var p = proj(FIELD_PID); if (!p) return;
  var have = ov.querySelector('.gcacct[data-field]');
  if (have && have.getAttribute('data-acct-pid') === s(p.id)) { repaint(have, s(p.id), true); return; }
  if (have) have.remove();
  var body = ov.children[1] || ov, bar = body.querySelector('.gcx10-jobbar[data-field]') || body.querySelector('.gcx9-bars[data-field]');
  var box = makeBox(p.id, true);
  if (bar && bar.parentNode === body) body.insertBefore(box, bar.nextSibling); else body.insertBefore(box, body.firstChild);
}

/* the lead page: "🏢 Add as a work order on <account>" (LEADSRC2's drawer painter is wrapped) */
function leadBox(d, l){
  try {
    if (!d || !l) return;
    var old = d.querySelector('[data-acct-lead]'); if (old) old.remove();
    var o = !s(l.mergedInto) && !l.archived ? offerFor(l) : null, h = '';
    if (o) h = offerHtml('lead', l, o, false);
    else if (s(l.mergedAs) === 'work order') h = '<div class="gcacct-mut">🏢 Added as ' + esc(l.woId) + ' on the account ' + esc(s((proj(l.mergedInto) || {}).name) || s(l.mergedIntoPO)) + ' ' + day(l.mergedAt) + ' (' + esc(l.mergedBy) + ') — this lead is archived, kept.</div>';
    if (!h) return;
    css();
    var box = D.createElement('div'); box.setAttribute('data-acct-lead', s(l.id)); box.innerHTML = h;
    box.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest && ev.target.closest('[data-acct-a]'); if (!b) return; ev.preventDefault(); ev.stopPropagation();
      var a = b.getAttribute('data-acct-a'), r = a === 'intake' ? addFromIntake('lead', l.id, b.getAttribute('data-acct')) : a === 'notpart' ? notPart('lead', l.id) : null;
      if (!r) return;
      box.innerHTML = '<div class="' + (r.ok ? 'gcacct-ok' : 'gcacct-err') + '" data-acct-msg="_">' + esc(r.ok ? (a === 'intake' ? '🏢 Added as ' + r.id + ' on ' + s(r.acct.name) + ' — this lead is archived (kept).' : 'OK — not part of the account.') : r.error) + '</div>';
    });
    var g = d.querySelector('[data-gcls2]');
    if (g && g.parentNode) g.parentNode.insertBefore(box, g.nextSibling); else { var h1 = d.querySelector('h2,h3'); if (h1 && h1.parentNode) h1.parentNode.insertBefore(box, h1.nextSibling); else d.insertBefore(box, d.firstChild); }
  } catch (e) {}
}
function wrapLead(){
  var L = W._gcLeadSrc2; if (!L || L.__gcAcct || typeof L.paintDrawer !== 'function') return;
  var orig = L.paintDrawer; L.paintDrawer = function(d, l){ var r = orig.apply(this, arguments); leadBox(d, l); return r; }; L.__gcAcct = true;
}
/* ✏️ Edit Project: the tick under the PM (patch PMTRACK's spot) */
function editToggle(e, j, z, De){
  try {
    if (!e || !z) return null;
    var base = j || z;
    if (!can(base)) return AJ.isAcct(base) ? e.jsx('div', { 'data-acct-edit': 'locked', style: { marginTop: 4, fontSize: 11.5, color: '#64748b' }, children: '🏢 Account — running list of small jobs' }) : null;
    return e.jsxs('label', { 'data-acct-edit': '1', style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, fontWeight: 700, color: '#0f172a' }, children: [
      e.jsx('input', { type: 'checkbox', 'data-acct-tick': '1', checked: z.acctJob === true, onChange: function(ev){ De(Object.assign({}, z, { acctJob: !!ev.target.checked })); } }),
      '🏢 Account — running list of small jobs (work orders)'] });
  } catch (x) { return null; }
}
function hookEdit(){
  var X = W._gcEditMix; if (!X || X.__acct || typeof X.save !== 'function') return;
  var orig = X.save;
  X.save = function(j, z){
    var out = orig.apply(this, arguments);
    try {
      if (out && j && !!out.acctJob !== !!j.acctJob) {
        if (!can(j)) out.acctJob = j.acctJob;
        else { var at = nowIso(), m = me(); if (out.acctJob) { out.acctSince = out.acctSince || at; out.acctBy = out.acctBy || m.name; if (!Array.isArray(out.workOrders)) out.workOrders = []; } out.acctLog = arr(j.acctLog).concat([{ at: at, by: m.name, what: out.acctJob ? 'made an account (Edit Project)' : 'no longer an account (Edit Project; its work orders are kept)' }]).slice(-30); }
      }
      if (out && j && Array.isArray(j.workOrders) && !Array.isArray(out.workOrders)) out.workOrders = j.workOrders;   /* never lost */
    } catch (e) {}
    return out;
  };
  X.__acct = true;
}

function tick(){ try { wrapDash(); wrapLead(); hookEdit(); deskPaint(); if (FIELD_PID && D.getElementById('_gcJobDash')) fieldPaint(); } catch (e) {} }
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(function(){ try { deskPaint(); } catch (e) {} }); } catch (e) {}
SI.call(W, tick, 2000);   /* the page's own lists only — nothing here reaches the cloud */
ST.call(W, tick, 300);

W._gcAcctJob = { AJ: AJ, isAcct: AJ.isAcct, can: can, setAcct: setAcct, add: add, edit: edit, setStatus: setStatus, archive: archive, attach: attach, invoice: invoice, invoiceMany: invoiceMany, markSent: markSent, invList: invList, proj: proj, projects: projects, addJob: addJob, openJob: openJob, split: split,
  offerFor: offerFor, addFromIntake: addFromIntake, notPart: notPart, noticeNew: noticeNew, link: link, haveInvoice: haveInvoice, putInvoice: putInvoice, acctOf: acctOf, costsOf: costsOf, tagCost: tagCost, tagRecord: tagRecord, editToggle: editToggle,
  totals: function(pid){ var p = proj(pid); return p ? AJ.totals(p, invList(), costRecs(p.id)) : null; }, list: function(pid, all){ var p = proj(pid); return p ? AJ.list(p, all) : []; },
  paint: tick, deskPaint: deskPaint, fieldPaint: fieldPaint, me: me };
try { console.log('[GC] 🏢 Account jobs — work orders, each invoiced and progressed on its own (patch ACCTJOB) — _gcAcctJob'); } catch (e) {}
})();
