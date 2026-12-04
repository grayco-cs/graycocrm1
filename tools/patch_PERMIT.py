#!/usr/bin/env python3
"""patch PERMIT — 🏛 Permits on each job, posted to the customer's portal (owner 12/4: "when permits are created and prices are made
from the permit we update crm and once we enter it will go into portal").

  python3 tools/patch_PERMIT.py [index.html]

Owner's rules: residential, environmental and new construction — permits are at cost, paid directly by the homeowner, no markup;
insurance and mitigation — not owner-paid, billed at cost to the insurance claim; commercial — included / per contract.

Extends what is there (no second permit list):
  • the job's permit rows (p.permits — the rows the permit automation seeds and the old 🏗 Permits overlay shows) get: kind
    (building, roofing, electrical, plumbing, mechanical, demolition, other), number, issuing office (prefilled from the job's
    city / county), date applied, issued, expires, cost (at cost), who pays (from the job type; the PM can change it), status,
    "show on the customer portal" (on), the permit card (PDF or photo, the CRM's file store), internal notes, history.
  • 🏛 Permits button on the job bar (🏠 · 🔐 · 📋 — desk job page and GrayCo Field's job page) for admins, the office and PMs
    (by role, never by name); the old 🏗 Permits overlay opens the new panel.
  • A permit saved with its number or its cost shows in the customer's portal (netlify/functions/_lib/jobpermits.js +
    portal.js view.permits + portal.html 🏛 Permits) — portal only: nothing is e-mailed or texted, and it is not a paper so the
    "new in your portal" notice never lists it. Internal notes never leave the CRM.
  • Who pays = the insurance claim or GrayCo pass-through → "➕ Add to invoice at cost" (a click): one line, no markup, on the
    job's next open (not sent, not paid) draw or final invoice — or a new draft invoice when there is none. Homeowner-paid and
    contract permits are never invoiced. The progress-billing fold keeps an invoice's lines in step.
  • Inspections tied to a permit use patch INSPECT2's one inspections list (gc_job_inspections, row.permitId): schedule one
    from the permit, or link an existing one. Results, the schedule and draws work as before.
  • Archive, never delete (kept with who / when). The expiry alert and the automation's open count skip archived permits.
Each anchor occurs exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/* patch PERMIT: 🏛 Permits on each job */'
if MARK in src:
    print('already patched')
    sys.exit(0)


def rep(anchor, new):
    global src
    n = src.count(anchor)
    assert n == 1, ('anchor', anchor[:80], n)
    src = src.replace(anchor, new)


# ── 1. INSPECT2: an inspection can be tied to a permit (row.permitId) ──────────────────────────────────────
rep("reqId: s(f.reqId), createdAt: nowIso(), createdBy: me().name, history: [] };",
    "reqId: s(f.reqId), permitId: s(f.permitId).slice(0, 80), createdAt: nowIso(), createdBy: me().name, history: [] };   /* patch PERMIT: tied to a permit */")
rep("  upcoming: upcoming, remindTick: remindTick, importLegacy: importLegacy, TYPES: TYPES, touches: touches, homeCard: homeCard };",
    "  upcoming: upcoming, remindTick: remindTick, importLegacy: importLegacy, TYPES: TYPES, touches: touches, homeCard: homeCard,\n"
    "  link: function(pid, id, permitId){ var p = proj(pid), row = getRow(pid, id); if (!p || !row) return { error: 'That inspection is not here.' }; if (!canEdit(p)) return { error: 'Only the job\\'s PM, the office or an admin links inspections.' };   /* patch PERMIT: tie an inspection to a permit (or untie: '') */\n"
    "    row.permitId = s(permitId).slice(0, 80); hist(row, { what: 'permit', note: row.permitId ? 'tied to a permit' : 'untied from its permit' }); putRow(pid, row); return { ok: true, row: row }; } };")

# ── 2. the job bar (desk job page + GrayCo Field job page): 🏛 Permits ────────────────────────────────────
rep("'<button type=\"button\" data-x10=\"insp\">📋 Inspections</button></span>';",
    "'<button type=\"button\" data-x10=\"insp\">📋 Inspections</button>' + (W._gcPermit2 && W._gcPermit2.can(p) ? '<button type=\"button\" data-x10=\"permits\">🏛 Permits</button>' : '') + '</span>';   /* patch PERMIT */")
rep("if (k === 'insp') { if (W._gcInsp2 && W._gcInsp2.open) W._gcInsp2.open(p.id); else openInsp(p.id); } });",
    "if (k === 'insp') { if (W._gcInsp2 && W._gcInsp2.open) W._gcInsp2.open(p.id); else openInsp(p.id); } if (k === 'permits' && W._gcPermit2) W._gcPermit2.open(p.id); });   /* patch PERMIT */")

# ── 3. progress billing: folding draws into a draft that carries lines (a permit at cost) keeps the lines in step ──
rep('_ex._autoDrawKey = "AUTODRAW:" + p.id + ":" + _span0 + "-" + _lastNum;',
    '_ex._autoDrawKey = "AUTODRAW:" + p.id + ":" + _span0 + "-" + _lastNum;\n'
    '          if (Array.isArray(_ex.lines) && _ex.lines.length && _ex.lines[0] && !_ex.lines[0].permitId) { _ex.lines = _ex.lines.slice(); _ex.lines[0] = Object.assign({}, _ex.lines[0], { desc: _ex.desc, amt: (parseFloat(_ex.lines[0].amt) || 0) + _sumAmt }); }   /* patch PERMIT: the draw line grows; a permit line stays at cost */')

# ── 4. archived permits: no expiry alert, not counted open ───────────────────────────────────────────────
rep("(p.permits||[]).forEach(function(perm){\n      if(!perm.expires) return;",
    "(p.permits||[]).forEach(function(perm){\n      if(!perm.expires || perm.archived === true) return;   /* patch PERMIT: archived permits are kept, not watched */")
rep("open: arr(p.permits).filter(function(x){ return !/issued|active|closed|final/i.test(s(x.status)); }).length",
    "open: arr(p.permits).filter(function(x){ return x.archived !== true && !/issued|active|closed|final/i.test(s(x.status)); }).length")

# ── 5. the panel ─────────────────────────────────────────────────────────────────────────────────────────
JS = r"""<script id="gc-patch-permit">
/* ═══════════════════════════════════════════════════════════════════════════
   patch PERMIT: 🏛 Permits on each job — owner 12/4: "when permits are created and prices are made from the permit we update
   crm and once we enter it will go into portal". Who pays (owner): residential, environmental, new construction → the homeowner
   pays the permit office directly, at cost, no markup; insurance, mitigation → billed at cost to the insurance claim;
   commercial → included / per contract. The PM can change it per permit.
   The rows are the job's p.permits (the permit automation's rows, the old 🏗 Permits overlay's rows). A row saved with its
   number or its cost is in the customer's portal (portal.js view.permits — type, number, office, status, cost, who pays, the
   card; never the notes). Portal only: no e-mail, no text, no "new in your portal" notice.
   Claim / GrayCo pass-through → "➕ Add to invoice at cost" (a click): one line, no markup, on the next open draw / final invoice.
   Inspections tied to a permit: patch INSPECT2's list (row.permitId). Admins, the office and PMs (by role). Archive, never delete.
   API: window._gcPermit2 = { open(pid), list(pid, all), save(pid, f), archive(pid, id), toInvoice(pid, id), payerDefault(p),
        can(p), inspect(pid, id, f), link(pid, insId, permitId), attach(pid, id, file) }
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if (window.__GC_PATCH_PERMIT__) return; window.__GC_PATCH_PERMIT__ = true;
var W = window, D = document;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function ymdOf(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today(){ return ymdOf(new Date()); }
function ymd(v){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function money(v){ var n = typeof v === 'number' ? v : parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }
function usd(n){ return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function dayTxt(d){ var x = new Date(s(d) + 'T12:00:00'); return isNaN(x) ? s(d) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }

var KINDS = [['building', 'Building'], ['roofing', 'Roofing'], ['electrical', 'Electrical'], ['plumbing', 'Plumbing'], ['mechanical', 'Mechanical'], ['demolition', 'Demolition'], ['other', 'Other']];
var KIND_NAME = {}; KINDS.forEach(function(k){ KIND_NAME[k[0]] = k[1]; });
/* the inspection type a permit's inspection usually is (patch INSPECT2's types) */
var KIND_INSP = { building: 'building', roofing: 'final', electrical: 'electrical', plumbing: 'plumbing', mechanical: 'mechanical', demolition: 'building', other: 'other' };
var PAYERS = [['owner', 'Homeowner pays the permit office directly (at cost, no markup)', 'Paid by you directly to the permit office — at cost, no markup', false],
  ['claim', 'Billed to the insurance claim at cost', 'Billed to your insurance claim at cost', true],
  ['gc', 'GrayCo pays — passed through at cost (no markup)', 'Paid by GrayCo and billed to you at cost — no markup', true],
  ['contract', 'Included / per contract', 'Included in your contract', false]];
var PAY = {}; PAYERS.forEach(function(x){ PAY[x[0]] = { staff: x[1], cust: x[2], invoice: x[3] }; });

/* ── who ── */
function crm(){ return W._crm || {}; }
function A(){ return W._gcAut || null; }
function proj(pid){ var a = A(); var p = a && a.proj ? a.proj(pid) : null; if (p) return p; return arr(crm().projects).filter(function(x){ return String(x.id) === String(pid); })[0] || null; }
function myEmail(){ try { if (W.__GC_AUTH__ && typeof W.__GC_AUTH__.email === 'function') return low(W.__GC_AUTH__.email()); } catch (e) {} return low(crm().user && crm().user.email); }
function me(){
  var e = myEmail(), m = W._gcMeNow, users = arr(crm().users), byE = users.filter(function(x){ return e && low(x.email) === e; });
  var u = m && s(m.name) && (!e || !m.email || low(m.email) === e) ? (users.filter(function(x){ return low(x.name) === low(m.name); })[0] || m) : (byE[0] || crm().user || {});
  return { email: e || low(u.email), name: s(u.name) || e, role: s(u.role || (m && m.role)) || s((byE[0] || {}).role) };
}
function isAdmin(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* admins, the office and project managers — by role, never by name */
function can(p){ if (!p) return false; if (isAdmin()) return true; return /admin|owner|office|project manager|\bp\.?m\b|\bapm\b/i.test(me().role); }

/* ── who pays, from the job (the same rules as netlify/functions/_lib/jobpermits.js) ── */
function jobKind(p){
  p = p || {};
  var t = low([p.type, p.jobType, p.projectType].filter(Boolean).join(' ')), co = low(p.companyId);
  if (/environment|asbestos|lead abat|mold remed/.test(t) || co === 'environmental') return 'environmental';
  if (/new construction/.test(t)) return 'newconstruction';
  if (p.isInsurance === true || (p.isInsurance !== false && /insurance|claim|fire damage|water damage|storm|restoration/.test(t))) return 'insurance';
  if (/mitigation|water mitig|dry.?out/.test(t) || co === 'mitigation') return 'mitigation';
  if (/commercial|industrial|tenant|\bti\b|program|government|municipal/.test(t)) return 'commercial';
  return 'residential';
}
var KIND_WORD = { environmental: 'environmental', newconstruction: 'new construction', insurance: 'insurance', mitigation: 'mitigation', commercial: 'commercial', residential: 'residential' };
function payerDefault(p){ var k = jobKind(p); return k === 'insurance' || k === 'mitigation' ? 'claim' : (k === 'commercial' ? 'contract' : 'owner'); }
function payerOf(r, p){ var v = low(r && r.payer); return PAY[v] ? v : payerDefault(p); }
function kindOf(r){
  var k = low(r && r.kind); if (KIND_NAME[k]) return k;
  var t = low(r && (r.type || r.label));
  if (/roof/.test(t)) return 'roofing'; if (/electr/.test(t)) return 'electrical'; if (/plumb/.test(t)) return 'plumbing';
  if (/mechan|hvac/.test(t)) return 'mechanical'; if (/demo/.test(t)) return 'demolition'; if (/build|rebuild|reno|remodel/.test(t)) return 'building';
  return 'other';
}
function typeName(r){ var k = kindOf(r); if (k !== 'other') return KIND_NAME[k] + ' permit'; var t = s(r && r.type).replace(/\s+permit$/i, '').slice(0, 60); return t ? t + ' permit' : 'Permit'; }
function statusOf(r){
  var st = low(r && r.status);
  if (/final|closed/.test(st)) return 'Closed';
  if (ymd(r && r.expires) && ymd(r.expires) < today()) return 'Expired';
  if (ymd(r && r.issued) || /issued|active/.test(st)) return 'Issued';
  if (ymd(r && r.applied) || /applied|submitted/.test(st)) return 'Applied';
  return 'Needed';
}
function posted(r){ return !!r && r.archived !== true && r.deleted !== true && r.portal !== false && (!!s(r.number) || money(r.cost) > 0); }
function invoiceable(r, p){ return PAY[payerOf(r, p)].invoice === true && money(r && r.cost) > 0; }
function rows(pid, all){ var p = proj(pid); return arr(p && p.permits).filter(function(r){ return all || (r.archived !== true && r.deleted !== true); }); }
function getRow(pid, id){ return rows(pid, true).filter(function(r){ return s(r.id) === s(id); })[0] || null; }
function newId(){ return 'PERM2' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function officeFor(p){ try { var o = W._gcPermits && W._gcPermits.officeFor ? W._gcPermits.officeFor(p) : null; return o || null; } catch (e) { return null; } }

/* ── save (the job's own writer, patch AUT1 — the CRM's synced setter) ── */
function saveRow(pid, id, fn){
  var a = A(); if (!a || !a.saveProject) return Promise.resolve(null);
  var out = null;
  return Promise.resolve(a.saveProject(pid, function(q){
    var l = arr(q.permits).slice(), i = l.findIndex(function(x){ return s(x.id) === s(id); });
    var r = i >= 0 ? Object.assign({}, l[i]) : null;
    r = fn(r, q); if (!r) return false;
    if (i >= 0) l[i] = r; else l.push(r);
    q.permits = l; out = r;
  })).then(function(){ try { D.dispatchEvent(new CustomEvent('gc:permits', { detail: { pid: String(pid), id: out && out.id } })); } catch (e) {} ST(paint, 60); return out; });
}
function hist(r, h){ r.history = arr(r.history).concat([Object.assign({ at: nowIso(), by: me().name }, h)]).slice(-60); }

var FIELDS = ['kind', 'type', 'number', 'office', 'applied', 'issued', 'expires', 'cost', 'payer', 'status', 'portal', 'notes'];
function clean(f, p){
  var o = {};
  if ('kind' in f) o.kind = KIND_NAME[low(f.kind)] ? low(f.kind) : 'other';
  if ('type' in f) o.type = s(f.type).slice(0, 80);
  if ('number' in f) o.number = s(f.number).slice(0, 60);
  if ('office' in f) o.office = s(f.office).slice(0, 120);
  ['applied', 'issued', 'expires'].forEach(function(k){ if (k in f) o[k] = ymd(f[k]); });
  if ('cost' in f) o.cost = money(f.cost) || 0;
  if ('payer' in f) { var py = low(f.payer); o.payer = PAY[py] ? py : payerDefault(p); o.payerAuto = o.payer === payerDefault(p); }
  if ('status' in f) o.status = /^(needed|applied|issued|closed)$/i.test(s(f.status)) ? s(f.status).charAt(0).toUpperCase() + low(f.status).slice(1) : '';
  if ('portal' in f) o.portal = f.portal !== false;
  if ('notes' in f) o.notes = s(f.notes).slice(0, 2000);
  return o;
}
/* f: { id?, kind, type, number, office, applied, issued, expires, cost, payer, status, portal, notes } */
function save(pid, f){
  var p = proj(pid); if (!p) return Promise.resolve({ error: 'That job is not loaded yet.' });
  if (!can(p)) return Promise.resolve({ error: 'Permits are for the PM, the office and admins.' });
  f = f || {};
  var c = clean(f, p);
  if (!f.id && !c.kind) return Promise.resolve({ error: 'Pick the kind of permit.' });
  if (c.kind === 'other' && !s(c.type) && !(f.id && s((getRow(pid, f.id) || {}).type))) return Promise.resolve({ error: 'Say which permit it is.' });
  var id = s(f.id) || newId(), was = null, first = false;
  return saveRow(pid, id, function(r){
    was = r ? Object.assign({}, r) : null;
    r = r || { id: id, createdAt: nowIso(), createdBy: me().name, payer: payerDefault(p), payerAuto: true, portal: true, office: (officeFor(p) || {}).name || '' };
    Object.keys(c).forEach(function(k){ r[k] = c[k]; });
    if (!s(r.type) || (c.kind && c.kind !== 'other' && kindOf({ type: r.type }) !== c.kind)) r.type = KIND_NAME[r.kind || kindOf(r)] + ' permit';
    if (!r.kind) r.kind = kindOf(r);
    if (!r.payer) r.payer = payerDefault(p);
    r.updatedAt = nowIso(); r.updatedBy = me().name;
    if (posted(r) && !r.postedAt) { r.postedAt = nowIso(); first = true; }
    hist(r, { what: was ? 'edited' : 'added', fields: Object.keys(c).filter(function(k){ return !was || JSON.stringify(was[k]) !== JSON.stringify(r[k]); }).filter(function(k){ return k !== 'notes'; }) });
    return r;
  }).then(function(r){
    if (!r) return { error: 'Could not save — try again.' };
    if (first) { try { A().saveProject(pid, function(q){ A().jobNote(q, '🏛 ' + typeName(r) + (r.number ? ' #' + r.number : '') + ' is in the customer portal (portal only — no e-mail or text).'); }); } catch (e) {} }
    return { ok: true, row: r, posted: posted(r), firstPost: first };
  });
}
function archive(pid, id){
  var p = proj(pid); if (!p || !can(p)) return Promise.resolve({ error: 'Permits are for the PM, the office and admins.' });
  if (!getRow(pid, id)) return Promise.resolve({ error: 'That permit is not here.' });
  return saveRow(pid, id, function(r){ if (!r) return null; r.archived = true; r.archivedAt = nowIso(); r.archivedBy = me().name; hist(r, { what: 'archived' }); return r; }).then(function(r){ return r ? { ok: true, row: r } : { error: 'Could not archive.' }; });
}
function unarchive(pid, id){
  var p = proj(pid); if (!p || !can(p)) return Promise.resolve({ error: 'Permits are for the PM, the office and admins.' });
  return saveRow(pid, id, function(r){ if (!r) return null; r.archived = false; hist(r, { what: 'restored' }); return r; }).then(function(r){ return r ? { ok: true, row: r } : { error: 'Could not restore.' }; });
}
/* the permit card: a PDF or a photo, in the CRM's file store (sb:crm-files/…) — the portal shows it with a short-lived link */
function attach(pid, id, file){
  var p = proj(pid); if (!p || !can(p)) return Promise.resolve({ error: 'Permits are for the PM, the office and admins.' });
  if (!file) return Promise.resolve({ error: 'Pick the file.' });
  if (typeof W._gcStoreFile !== 'function') return Promise.resolve({ error: 'The file store is not ready yet — try again in a moment.' });
  return Promise.resolve(W._gcStoreFile(file, { name: file.name, type: file.type })).then(function(meta){
    if (!meta || !/^sb:/.test(s(meta.ref))) return { error: 'Could not store the file.' };
    return saveRow(pid, id, function(r){ if (!r) return null; if (r.card && r.card.ref) r.cards = arr(r.cards).concat([r.card]).slice(-10);   /* the old card is kept */
      r.card = { ref: meta.ref, name: s(meta.name || file.name).slice(0, 120), type: s(meta.type || file.type).slice(0, 60), at: nowIso(), by: me().name }; hist(r, { what: 'card' }); return r; })
      .then(function(r){ return r ? { ok: true, row: r } : { error: 'That permit is not here.' }; });
  }, function(e){ return { error: (e && e.message) || 'Could not store the file.' }; });
}

/* ── ➕ Add to invoice at cost (a click): the next open draw / final invoice, else a new draft ── */
function invList(){ var c = crm(); return arr(c.invs && c.invs.length ? c.invs : c.invoices); }
function invOpen(r, pid){
  if (!r || s(r.pid || r.projectId) !== String(pid) || r.deleted === true || r.archived === true) return false;
  if (low(r.type) === 'sub' || s(r.sub) || r.isSub === true) return false;
  var st = low(r.status);
  if (/\b(paid|void|cancel\w*|sent|partial|overdue|approved)\b/.test(st) || r.paidInFull === true || s(r.sentDate) || s(r.emailedAt) || s(r.sentAt)) return false;
  return /^(draft|pending|unsent|awaiting.*|needs.*|)$/.test(st);
}
function lineDesc(r, p){ return typeName(r) + (s(r.number) ? ' #' + s(r.number) : '') + (s(r.office) ? ' — ' + s(r.office) : '') + ' — at cost, no markup' + (payerOf(r, p) === 'claim' ? ' (billed to the insurance claim)' : ''); }
function toInvoice(pid, id){
  var p = proj(pid), r = getRow(pid, id);
  if (!p || !r) return Promise.resolve({ error: 'That permit is not here.' });
  if (!can(p)) return Promise.resolve({ error: 'Permits are for the PM, the office and admins.' });
  if (!PAY[payerOf(r, p)].invoice) return Promise.resolve({ error: payerOf(r, p) === 'owner' ? 'The homeowner pays this permit directly — it is never invoiced.' : 'This permit is included in the contract — it is not invoiced.' });
  var cost = money(r.cost); if (!cost) return Promise.resolve({ error: 'Put in the permit\'s cost first.' });
  if (r.invoiced && s(r.invoiced.invId)) return Promise.resolve({ error: 'Already on invoice ' + (s(r.invoiced.invNum) || s(r.invoiced.invId)) + '.', invoiced: r.invoiced });
  if (typeof W._setInvoices !== 'function') return Promise.resolve({ error: 'Invoices are not loaded yet — try again in a moment.' });
  var line = { desc: lineDesc(r, p), amt: cost, permitId: s(r.id), atCost: true };
  var open = invList().filter(function(x){ return invOpen(x, pid); }).sort(function(a, b){ return s(a.date || a.created) < s(b.date || b.created) ? -1 : 1; })[0] || null;
  var target = { id: open ? s(open.id) : 'INV_PERMIT_' + s(r.id), num: open ? s(open.invNum || open.num) : '', made: !open };
  W._setInvoices(function(l){
    l = Array.isArray(l) ? l.slice() : [];
    if (l.some(function(x){ return x && arr(x.lines).some(function(ln){ return s(ln.permitId) === s(r.id); }); })) return l;   /* once */
    var i = l.findIndex(function(x){ return x && s(x.id) === target.id; });
    if (i >= 0 && invOpen(l[i], pid)) {
      var x = Object.assign({}, l[i]), base = parseFloat(x.amt != null ? x.amt : (x.amount != null ? x.amount : x.total)) || 0;
      var lines = arr(x.lines).length ? arr(x.lines).slice() : [{ desc: s(x.desc || x.drawType || 'Invoice'), amt: base }];
      lines.push(line); x.lines = lines; x.amt = Math.round((base + cost) * 100) / 100; if (x.amount != null) x.amount = x.amt; if (x.total != null) x.total = x.amt;
      x.permitLines = arr(x.permitLines).concat([{ permitId: s(r.id), amt: cost }]); x.updatedAt = nowIso();
      l[i] = x; return l;
    }
    if (i >= 0) return l;
    var d = today();
    l.push({ id: target.id, pid: String(pid), projectName: s(p.name), type: 'client', drawType: 'permit', desc: 'Permit fees at cost — ' + s(p.name), amt: cost, amount: cost, lines: [line], permitLines: [{ permitId: s(r.id), amt: cost }],
      po: s(p.autoPO), client: s(p.client), status: 'draft', date: d, created: d, createdAt: nowIso(), by: me().name, createdBy: 'Permits' });
    target.made = true; return l;
  });
  return saveRow(pid, id, function(q){ if (!q) return null; q.invoiced = { invId: target.id, invNum: target.num, amt: cost, at: nowIso(), by: me().name, newDraft: target.made }; hist(q, { what: 'invoiced', note: target.id }); return q; })
    .then(function(q){ try { A().saveProject(pid, function(j){ A().jobNote(j, '🏛 ' + typeName(r) + ' (' + usd(cost) + ', at cost) added to ' + (target.made ? 'a new draft invoice' : 'invoice ' + (target.num || target.id)) + '.'); }); } catch (e) {}
      return { ok: true, invId: target.id, newDraft: target.made, row: q }; });
}

/* ── inspections tied to a permit (patch INSPECT2's one list) ── */
function inspOf(pid, id){ var I = W._gcInsp2; if (!I || !I.list) return []; return arr(I.list(pid, false)).filter(function(x){ return s(x.permitId) === s(id); }); }
function inspect(pid, id, f){
  var I = W._gcInsp2, r = getRow(pid, id); if (!I || !I.schedule) return { error: 'Inspections are not loaded yet.' }; if (!r) return { error: 'That permit is not here.' };
  f = f || {}; return I.schedule(pid, Object.assign({ type: KIND_INSP[kindOf(r)] || 'other', other: typeName(r).replace(/\s+permit$/i, ''), inspector: s(r.office) }, f, { permitId: s(r.id) }));
}
function link(pid, insId, permitId){ var I = W._gcInsp2; if (!I || !I.link) return { error: 'Inspections are not loaded yet.' }; return I.link(pid, insId, permitId); }

/* ── the panel (desk + phone). Light card, gold / green / gray — no blocking dialogs ── */
function css(){
  if (D.getElementById('gp2-css')) return;
  var st = D.createElement('style'); st.id = 'gp2-css';
  st.textContent = '.gp2-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(20,20,20,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font:14px Inter,Arial,sans-serif}' +
    '.gp2-card{background:#fff;color:#1c1c1c;width:100%;max-width:840px;border-radius:14px;padding:16px 18px 22px;box-sizing:border-box}.gp2-card h2{margin:0 0 4px;font-size:19px}.gp2-card h3{margin:14px 0 6px;font-size:15px}' +
    '.gp2-x{float:right;border:none;background:#e7e5e4;border-radius:8px;padding:9px 13px;font-weight:800;cursor:pointer;min-height:40px}.gp2-mut{color:#57534e;font-size:12.5px}' +
    '.gp2-btn{padding:9px 13px;border-radius:9px;border:none;background:#d4a017;color:#1c1c1c;font-weight:800;cursor:pointer;min-height:40px;font-size:13.5px}.gp2-btn.sec{background:#e7e5e4;color:#1c1c1c}.gp2-btn.grn{background:#15803d;color:#fff}.gp2-btn.red{background:#b91c1c;color:#fff}' +
    '.gp2-row{border:1px solid #e7e5e4;border-radius:11px;padding:10px 12px;margin:8px 0}.gp2-row.archived{opacity:.65}' +
    '.gp2-chip{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:2px 8px;background:#f5f5f4;color:#44403c;margin-left:6px}.gp2-chip.grn{background:#dcfce7;color:#166534}.gp2-chip.amb{background:#fef3c7;color:#92400e}.gp2-chip.red{background:#fee2e2;color:#991b1b}' +
    '.gp2-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.gp2-f{display:flex;flex-direction:column;gap:3px;margin:8px 0;font-weight:700;font-size:13px}.gp2-f input,.gp2-f select,.gp2-f textarea{font:15px Inter,Arial,sans-serif;padding:9px 10px;border:1px solid #d6d3d1;border-radius:9px;min-height:42px;box-sizing:border-box;width:100%}' +
    '.gp2-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.gp2-three{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.gp2-err{color:#b91c1c;font-weight:700;font-size:13px;min-height:16px}' +
    '.gp2-see{background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px}.gp2-portal{color:#166534;font-weight:700;font-size:12.5px}.gp2-ins{font-size:12.5px;border-left:3px solid #e7e5e4;padding-left:8px;margin-top:6px}' +
    '.gp2-chk{display:flex;gap:8px;align-items:center;font-weight:700;font-size:13px;margin:8px 0}.gp2-chk input{width:20px;height:20px}' +
    '.gp2-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483400;background:#1c1c1c;color:#fff;border-radius:10px;padding:10px 14px;font:600 13px Inter,Arial,sans-serif;max-width:92vw;box-shadow:0 8px 26px rgba(0,0,0,.3)}' +
    '@media (max-width:640px){.gp2-ov{padding:0}.gp2-card{border-radius:0;min-height:100vh;padding:14px 14px 28px}.gp2-two,.gp2-three{grid-template-columns:1fr}}';
  D.head.appendChild(st);
}
function toast(m, bad){ try { var t = D.createElement('div'); t.className = 'gp2-toast'; t.setAttribute('role', 'status'); t.textContent = m; if (bad) t.style.background = '#991b1b'; D.body.appendChild(t); ST(function(){ try { t.remove(); } catch (e) {} }, 4200); } catch (e) {} }
function overlay(id, html){
  css(); var old = D.getElementById(id); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = id; ov.className = 'gp2-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="gp2-card"><button type="button" class="gp2-x" data-gp2-close>Close</button>' + html + '</div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-gp2-close]'))) ov.remove(); });
  D.body.appendChild(ov); return ov;
}
var OPEN = null, ARM = {};
function stChip(r){ var st = statusOf(r); if (r.archived) return '<span class="gp2-chip">Archived</span>';
  return '<span class="gp2-chip ' + (st === 'Issued' || st === 'Closed' ? 'grn' : st === 'Expired' ? 'red' : 'amb') + '" data-gp2-st>' + esc(st) + '</span>'; }
function rowHtml(r, p){
  var pay = payerOf(r, p), cost = money(r.cost), ins = inspOf(p.id, r.id), I = W._gcInsp2;
  var free = I && I.list ? arr(I.list(p.id, false)).filter(function(x){ return !s(x.permitId); }) : [];
  var bits = [r.number ? 'Permit # <b>' + esc(r.number) + '</b>' : '', r.office ? esc(r.office) : '', cost ? '<b>' + esc(usd(cost)) + '</b> at cost' : ''].filter(Boolean).join(' · ');
  var dates = [r.applied ? 'Applied ' + esc(dayTxt(r.applied)) : '', r.issued ? 'Issued ' + esc(dayTxt(r.issued)) : '', r.expires ? 'Expires ' + esc(dayTxt(r.expires)) : ''].filter(Boolean).join(' · ');
  var inv = r.invoiced && s(r.invoiced.invId);
  return '<div class="gp2-row' + (r.archived ? ' archived' : '') + '" data-gp2-row="' + esc(r.id) + '" data-payer="' + esc(pay) + '">' +
    '<div><b>🏛 ' + esc(typeName(r)) + '</b>' + stChip(r) + '</div>' + (bits ? '<div>' + bits + '</div>' : '') + (dates ? '<div class="gp2-mut">' + dates + '</div>' : '') +
    '<div class="gp2-mut" data-gp2-pay>Who pays: <b>' + esc(PAY[pay].staff) + '</b></div>' +
    (r.notes ? '<div class="gp2-mut" data-gp2-notes>🔒 ' + esc(r.notes) + '</div>' : '') +
    (r.card && r.card.ref ? '<div class="gp2-mut">📎 Permit card: ' + esc(r.card.name || 'file') + '</div>' : '') +
    (r.archived ? '' : posted(r) ? '<div class="gp2-portal" data-gp2-posted>👤 In the customer\'s portal (portal only — no e-mail or text)</div>' : (r.portal === false ? '<div class="gp2-mut">Hidden from the customer portal</div>' : '<div class="gp2-mut">Not in the portal yet — it goes in once it has its number or its cost.</div>')) +
    (inv ? '<div class="gp2-mut" data-gp2-inv>🧾 On ' + (r.invoiced.newDraft ? 'draft invoice ' : 'invoice ') + esc(r.invoiced.invNum || r.invoiced.invId) + ' — ' + esc(usd(r.invoiced.amt)) + ' at cost' + (money(r.invoiced.amt) !== cost ? ' <b>(the cost changed since — fix that invoice line)</b>' : '') + '</div>' : '') +
    (ins.length ? '<div class="gp2-ins" data-gp2-insp>' + ins.map(function(x){ return '📋 ' + esc(x.label) + ' · ' + esc(dayTxt(x.date)) + ' · ' + esc(x.status === 'passed' ? 'Passed' : x.status === 'scheduled' ? 'Scheduled' : x.status === 'failed' ? 'Failed — reschedule' : 'Partial — reschedule'); }).join('<br>') + '</div>' : '') +
    (r.archived ? '<div class="gp2-acts"><button type="button" class="gp2-btn sec" data-gp2-a="restore">↩ Restore</button></div>' :
    '<div class="gp2-acts"><button type="button" class="gp2-btn sec" data-gp2-a="edit">✏️ Edit</button>' +
      (PAY[pay].invoice && !inv ? '<button type="button" class="gp2-btn grn" data-gp2-a="invoice"' + (cost ? '' : ' disabled title="Put in the cost first"') + '>➕ Add to invoice at cost</button>' : '') +
      '<button type="button" class="gp2-btn sec" data-gp2-a="insp">📋 Schedule its inspection</button>' +
      (free.length ? '<select class="gp2-btn sec" data-gp2-link aria-label="Tie an inspection to this permit"><option value="">🔗 Tie an inspection…</option>' + free.map(function(x){ return '<option value="' + esc(x.id) + '">' + esc(x.label + ' — ' + dayTxt(x.date)) + '</option>'; }).join('') + '</select>' : '') +
      '<button type="button" class="gp2-btn sec" data-gp2-a="archive">' + (ARM[r.id] ? 'Tap again to archive (kept on file)' : '🗄 Archive') + '</button></div>') + '</div>';
}
function paint(){
  var ov = D.getElementById('gp2-panel'); if (!ov || !OPEN) return;
  var p = proj(OPEN) || {}, all = rows(OPEN, true), live = all.filter(function(r){ return r.archived !== true; }), old = all.filter(function(r){ return r.archived === true; });
  var dp = payerDefault(p), off = officeFor(p);
  var h = '<h2>🏛 Permits — ' + esc(p.name) + '</h2><div class="gp2-mut">' + esc([p.address, p.type || p.jobType].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="gp2-mut" data-gp2-default>This is ' + (/^[aeiou]/.test(KIND_WORD[jobKind(p)]) ? 'an ' : 'a ') + esc(KIND_WORD[jobKind(p)]) + ' job — permits default to: <b>' + esc(PAY[dp].staff) + '</b>. Change it per permit.' + (off ? ' Permit office: ' + esc(off.name) + (off.phone ? ' · ' + esc(off.phone) : '') + '.' : '') + '</div>' +
    '<div class="gp2-acts"><button type="button" class="gp2-btn" data-gp2-a="new">＋ Add a permit</button></div>' +
    (live.length ? live.map(function(r){ return rowHtml(r, p); }).join('') : '<div class="gp2-mut" data-gp2-none style="margin-top:10px">No permits on this job yet.</div>') +
    (old.length ? '<details><summary style="cursor:pointer;font-weight:800;margin-top:12px">Archived (' + old.length + ')</summary>' + old.map(function(r){ return rowHtml(r, p); }).join('') + '</details>' : '');
  ov.querySelector('.gp2-card').innerHTML = '<button type="button" class="gp2-x" data-gp2-close>Close</button>' + h;
}
function open(pid){
  var p = proj(pid); if (!p) { toast('That job is not loaded yet.', true); return null; }
  if (!can(p)) { toast('Permits are for the PM, the office and admins.', true); return null; }
  OPEN = String(pid); ARM = {};
  var ov = overlay('gp2-panel', '');
  ov.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-gp2-a]') : null; if (!b || b.disabled) return;
    var a = b.getAttribute('data-gp2-a'), rowEl = b.closest('[data-gp2-row]'), id = rowEl && rowEl.getAttribute('data-gp2-row');
    if (a === 'new') form(pid, null);
    if (a === 'edit') form(pid, getRow(pid, id));
    if (a === 'insp') inspForm(pid, getRow(pid, id));
    if (a === 'invoice') { b.disabled = true; toInvoice(pid, id).then(function(r){ if (r.error) { toast(r.error, true); b.disabled = false; } else toast('🧾 Added at cost (no markup) to ' + (r.newDraft ? 'a new draft invoice' : 'the next open invoice') + ' — nothing is sent'); paint(); }); }
    if (a === 'archive') { if (!ARM[id]) { ARM[id] = 1; paint(); ST(function(){ if (ARM[id]) { delete ARM[id]; paint(); } }, 5000); return; } delete ARM[id]; archive(pid, id).then(function(r){ toast(r.error || '🗄 Archived — kept on file', !!r.error); }); }
    if (a === 'restore') unarchive(pid, id).then(function(r){ toast(r.error || '↩ Restored', !!r.error); });
  });
  ov.addEventListener('change', function(e){ var c = e.target; if (!c || !c.hasAttribute || !c.hasAttribute('data-gp2-link') || !c.value) return; var rowEl = c.closest('[data-gp2-row]'); var r = link(pid, c.value, rowEl.getAttribute('data-gp2-row')); toast(r.error || '🔗 Inspection tied to this permit', !!r.error); ST(paint, 100); });
  paint();
  return ov;
}
function form(pid, row){
  var p = proj(pid) || {}, re = !!row, k = row ? kindOf(row) : '', pay = row ? payerOf(row, p) : payerDefault(p), off = officeFor(p);
  var ov = overlay('gp2-form', '<h2>' + (re ? '✏️ ' + esc(typeName(row)) : '＋ Add a permit') + '</h2><div class="gp2-mut">' + esc(p.name) + '</div>' +
    '<div class="gp2-two"><label class="gp2-f">Permit type<select id="gp2-kind"><option value="">— pick —</option>' + KINDS.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === k ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label class="gp2-f" id="gp2-otherw">Which permit?<input id="gp2-type" maxlength="80" value="' + esc(row && k === 'other' ? row.type : '') + '" placeholder="e.g. Right-of-way, Fence, Sign"></label></div>' +
    '<div class="gp2-two"><label class="gp2-f">Permit number<input id="gp2-num" maxlength="60" value="' + esc(row ? row.number : '') + '"></label>' +
    '<label class="gp2-f">Issuing office (city or county)<input id="gp2-office" maxlength="120" value="' + esc(row ? row.office : (off ? off.name : '')) + '"></label></div>' +
    '<div class="gp2-three"><label class="gp2-f">Date applied<input id="gp2-applied" type="date" value="' + esc(row ? ymd(row.applied) : '') + '"></label><label class="gp2-f">Date issued<input id="gp2-issued" type="date" value="' + esc(row ? ymd(row.issued) : '') + '"></label><label class="gp2-f">Expires<input id="gp2-expires" type="date" value="' + esc(row ? ymd(row.expires) : '') + '"></label></div>' +
    '<div class="gp2-two"><label class="gp2-f">Cost (at cost — no markup)<input id="gp2-cost" inputmode="decimal" placeholder="0.00" value="' + esc(row && money(row.cost) ? money(row.cost).toFixed(2) : '') + '"></label>' +
    '<label class="gp2-f">Status<select id="gp2-status"><option value="">From the dates</option>' + ['Needed', 'Applied', 'Issued', 'Closed'].map(function(x){ return '<option' + (row && low(row.status) === low(x) ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="gp2-f">Who pays<select id="gp2-payer">' + PAYERS.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === pay ? ' selected' : '') + '>' + esc(x[1]) + (x[0] === payerDefault(p) ? ' — default for this job' : '') + '</option>'; }).join('') + '</select></label>' +
    '<label class="gp2-chk"><input type="checkbox" id="gp2-portal"' + (row && row.portal === false ? '' : ' checked') + '> Show on the customer portal</label>' +
    '<label class="gp2-f">Permit card <span class="gp2-mut">(PDF or photo — optional)</span><input id="gp2-file" type="file" accept="application/pdf,image/*"></label>' +
    '<label class="gp2-f">Notes <span class="gp2-mut">(🔒 internal — never in the portal)</span><textarea id="gp2-notes" rows="3" maxlength="2000">' + esc(row ? row.notes : '') + '</textarea></label>' +
    '<div class="gp2-see" id="gp2-see"></div>' +
    '<div class="gp2-err" id="gp2-err" role="alert"></div><div class="gp2-acts"><button type="button" class="gp2-btn" id="gp2-save">💾 Save the permit</button><button type="button" class="gp2-btn sec" data-gp2-close>Cancel</button></div>');
  var q = function(id){ return ov.querySelector('#' + id); };
  var sync = function(){
    q('gp2-otherw').style.display = q('gp2-kind').value === 'other' ? '' : 'none';
    var num = s(q('gp2-num').value), cost = money(q('gp2-cost').value), py = q('gp2-payer').value;
    q('gp2-see').innerHTML = !q('gp2-portal').checked ? 'Hidden from the customer portal.' : (num || cost ? '👁 <b>Visible to the customer</b> in their portal once saved: the type, number, office, status, ' + (cost ? 'cost (' + esc(usd(cost)) + ', at cost), ' : '') + 'who pays (“' + esc(PAY[py].cust) + '”)' + (q('gp2-file').files.length || (row && row.card) ? ', the permit card' : '') + '. Notes stay internal. <b>No e-mail or text is sent.</b>' : 'Not in the portal yet — it goes in once it has its number or its cost. No e-mail or text is ever sent.') +
      (PAY[py].invoice ? '<br>🧾 After saving: “➕ Add to invoice at cost” puts it on the next draw or final invoice (no markup).' : (py === 'owner' ? '<br>The homeowner pays the permit office directly — it is never invoiced.' : ''));
  };
  ['gp2-kind', 'gp2-payer', 'gp2-portal', 'gp2-file'].forEach(function(id){ q(id).addEventListener('change', sync); });
  ['gp2-num', 'gp2-cost'].forEach(function(id){ q(id).addEventListener('input', sync); });
  sync();
  q('gp2-save').onclick = function(){
    var btn = this; btn.disabled = true;
    var f = { id: row ? row.id : '', kind: q('gp2-kind').value, type: q('gp2-type').value, number: q('gp2-num').value, office: q('gp2-office').value, applied: q('gp2-applied').value, issued: q('gp2-issued').value,
      expires: q('gp2-expires').value, cost: q('gp2-cost').value, payer: q('gp2-payer').value, status: q('gp2-status').value, portal: q('gp2-portal').checked, notes: q('gp2-notes').value };
    if (f.kind !== 'other') delete f.type;   /* a named kind keeps the row's own words ("Building / reroof permit") */
    if (!f.kind && !row) { q('gp2-err').textContent = 'Pick the permit type.'; btn.disabled = false; return; }
    if (s(f.cost) && !money(f.cost)) { q('gp2-err').textContent = 'The cost is not a number.'; btn.disabled = false; return; }
    var file = q('gp2-file').files[0] || null;
    save(pid, f).then(function(r){
      if (r.error) { q('gp2-err').textContent = r.error; btn.disabled = false; return null; }
      return (file ? attach(pid, r.row.id, file) : Promise.resolve(null)).then(function(a){
        if (a && a.error) toast('Saved — but the permit card: ' + a.error, true);
        ov.remove(); toast(r.posted ? '🏛 Saved — in the customer\'s portal (no e-mail or text)' : '🏛 Saved'); paint();
      });
    });
  };
  return ov;
}
function inspForm(pid, row){
  if (!row) return null;
  var I = W._gcInsp2, types = I && I.TYPES ? I.TYPES : [['other', 'Other']], tp = KIND_INSP[kindOf(row)] || 'other';
  var ov = overlay('gp2-form', '<h2>📋 Inspection for the ' + esc(typeName(row).toLowerCase()) + '</h2><div class="gp2-mut">It goes on the job\'s 📋 Inspections and the schedule, tied to this permit.</div>' +
    '<div class="gp2-two"><label class="gp2-f">Type<select id="gp2-itype">' + types.map(function(t){ return '<option value="' + esc(t[0]) + '"' + (t[0] === tp ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label class="gp2-f">Date<input id="gp2-idate" type="date"></label></div>' +
    '<div class="gp2-two"><label class="gp2-f">From<input id="gp2-ifrom" type="time" value="08:00"></label><label class="gp2-f">To<input id="gp2-ito" type="time" value="12:00"></label></div>' +
    '<div class="gp2-err" id="gp2-err" role="alert"></div><div class="gp2-acts"><button type="button" class="gp2-btn" id="gp2-isave">📋 Schedule it</button><button type="button" class="gp2-btn sec" data-gp2-close>Cancel</button></div>');
  ov.querySelector('#gp2-isave').onclick = function(){
    var r = inspect(pid, row.id, { type: ov.querySelector('#gp2-itype').value, date: ov.querySelector('#gp2-idate').value, from: ov.querySelector('#gp2-ifrom').value, to: ov.querySelector('#gp2-ito').value });
    if (r.error) { ov.querySelector('#gp2-err').textContent = r.error; return; }
    ov.remove(); toast('📋 Inspection scheduled — tied to the permit'); paint();
  };
  return ov;
}
D.addEventListener('gc:inspections', function(){ ST(paint, 60); });

/* the old 🏗 Permits overlay (Project Info button) opens this panel — one permit list */
function hookOld(){ var G = W.gcPermits; if (!G || G.__gp2) return; var o = G.open; G.open = function(pid){ if (proj(pid) && can(proj(pid))) return open(pid); return typeof o === 'function' ? o.apply(this, arguments) : null; }; G.__gp2 = true; }
hookOld(); ST(hookOld, 3000);

W._gcPermit2 = { open: open, list: function(pid, all){ return rows(pid, all).map(function(r){ return Object.assign({}, r, { status: statusOf(r), payer: payerOf(r, proj(pid)), posted: posted(r), typeName: typeName(r) }); }); },
  save: save, archive: archive, unarchive: unarchive, attach: attach, toInvoice: toInvoice, inspect: inspect, link: link, payerDefault: function(p){ return payerDefault(typeof p === 'object' ? p : proj(p)); },
  jobKind: jobKind, can: function(p){ return can(typeof p === 'object' ? p : proj(p)); }, invoiceable: invoiceable, posted: posted, KINDS: KINDS, PAYERS: PAYERS };
try { console.log('[GC] 🏛 PERMIT: permits on each job → the customer portal (portal only) — _gcPermit2'); } catch (e) {}
/* patch PERMIT: 🏛 Permits on each job */
})();
</script>"""
assert '</script' not in JS[:-9].lower().replace('<script id="gc-patch-permit">', '')
rep("try { console.log('[GC] 📋 INSPECT2: inspections on every job (desk + Field + portals) — _gcInsp2'); } catch (e) {}\n})();\n</script>",
    "try { console.log('[GC] 📋 INSPECT2: inspections on every job (desk + Field + portals) — _gcInsp2'); } catch (e) {}\n})();\n</script>\n" + JS)

open(path, 'w', encoding='utf-8').write(src)
print('PERMIT ok')
