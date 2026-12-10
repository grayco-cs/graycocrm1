/* patch DUPGROUP — customers (owner 12/10, the "Possible duplicate customers (4)" list, each pair "same phone · same name and address":
   "clearly all these are same merge auto if its clear").
   · ONE merge for duplicate customers (the Merge… button and the auto-merge): the kept record keeps every field it has; what it is
     missing is filled from the other (any plain field; contacts / tags / properties added; the other's notes added under it); jobs,
     invoices and leads that name or point at the other record are pointed at the kept one. The other record is ARCHIVED, never purged
     (archived + mergedInto + what the merge moved), and is listed in 🗑 Archive (the data check list) with ↩ Undo (admins).
   · AUTO-MERGE: only when the name, the phone AND the address are exactly the same after normalizing (case, spaces, punctuation; the
     phone's 10 digits), neither record is a sub / supplier / GC account or a staff member, and they do not point at different jobs /
     POs. Anything less keeps the card and the Merge… button. Run on this computer when an Owner / Admin opens the CRM (once per page
     load, after the lists arrive — the sync's own "gc-sync-updated", or the list being opened), never on a timer. Nobody is contacted.
     Each one is logged on the kept customer's timeline: "Auto-merged duplicate: <name>".
   API: window._gcCustDup = { exact(list), auto(why), undo(id), archived(), state() } */
var CD_SKIP = { id: 1, archived: 1, archivedAt: 1, archivedBy: 1, archivedWhy: 1, mergedInto: 1, mergedIntoName: 1, mergedAt: 1, mergedBy: 1, mergedAuto: 1, mergedWas: 1, mergeUndo: 1,
  mergedFrom: 1, noAutoMerge: 1, log: 1, updatedAt: 1, savedAt: 1, updatedBy: 1, createdAt: 1, created: 1, by: 1, deleted: 1, _deleted: 1 };
function cdBorn(c){ var t = Date.parse(s(c && (c.createdAt || c.created || c.date))); return isFinite(t) ? t : 9e15; }
function cdLeads(){ var l = W.__gcLeadsLive; if (Array.isArray(l) && l.length) return l; return arr(crm().leads); }
function cdWrite(next, put){
  try { if (W._gcManualNow) W._gcManualNow('customer merge'); } catch (e) {}
  try { if (W._setCustomers) W._setCustomers(function(prev){ var base = Array.isArray(prev) && prev.length ? prev : next; return base.map(put); }); } catch (e) {}
  try { if (W._gcApplySync) W._gcApplySync('customers', next); } catch (e) {}
  try { if (W.idbSet) W.idbSet('customers', next); } catch (e) {}
  try { if (W._crm && Array.isArray(W._crm.customers) && W._crm.customers.length) W._crm.customers = next; } catch (e) {}
  try { if (Array.isArray(W._graycoCustomers)) W._graycoCustomers = next; } catch (e) {}   /* patch REL: the live copy too */
}
/* keep one record: fill what it is missing from the others, point jobs / invoices / leads that use the other names (or ids) at it,
   ARCHIVE the others (kept whole, with what moved, for ↩ Undo). opt.auto: the auto-merge. Works on the live lists only. */
function mergeCustomers(keep, others, list, opt){
  opt = opt || {};
  return Promise.resolve(list || loadCust()).then(function(all){
    all = arr(all);
    if (!all.length || !keep) return { removed: 0, archived: 0, moved: 0, next: all };
    var at = nowIso(), by = opt.auto ? 'auto: the same customer' : me(), kn = s(keep.name);
    var filled = Object.assign({}, keep), fillBy = {}, noteBy = {};
    others.forEach(function(o){
      var fo = fillBy[s(o.id)] = {};
      Object.keys(o).forEach(function(k){ var v = o[k]; if (CD_SKIP[k] || v == null || typeof v === 'object' || !s(v)) return; if (filled[k] == null || (typeof filled[k] !== 'object' && !s(filled[k]))) { filled[k] = v; fo[k] = v; } });
      ['contacts', 'tags', 'properties', 'altContacts'].forEach(function(k){
        if (!Array.isArray(o[k]) || !o[k].length) return;
        var a = Array.isArray(filled[k]) ? filled[k].slice() : [], seen = {}; a.forEach(function(x){ seen[JSON.stringify(x)] = 1; });
        o[k].forEach(function(x){ var j = JSON.stringify(x); if (!seen[j]) { seen[j] = 1; a.push(x); } }); filled[k] = a;
      });
      if (s(o.notes) && !fo.notes && s(filled.notes).indexOf(s(o.notes)) < 0) { var add = '\n\n🔗 From ' + (s(o.name) || s(o.id)) + ' (merged ' + at.slice(0, 10) + '):\n' + s(o.notes); filled.notes = s(filled.notes) + add; noteBy[s(o.id)] = add; }
    });
    filled.updatedAt = at; filled.savedAt = at;
    filled.mergedFrom = arr(keep.mergedFrom).concat(others.map(function(o){ return { id: o.id, name: o.name, at: at, by: by, auto: !!opt.auto }; }));
    filled.log = arr(keep.log).concat(others.map(function(o){ return { kind: 'merge', at: at, by: by, text: (opt.auto ? 'Auto-merged duplicate: ' : 'Merged duplicate: ') + (s(o.name || o.company) || s(o.id)) }; }));
    var oid = {}, oname = {}; others.forEach(function(o){ oid[s(o.id)] = s(o.id); if (s(o.name) && norm(o.name) !== norm(keep.name)) oname[norm(o.name)] = s(o.id); });
    /* what moves (worked out once from the lists as they are; the same rule runs in the list setters) */
    /* what moves: recorded per other record (for ↩ Undo) — from the lists as they are now and again in the list setters (the same rule) */
    var MV = {}, MK = {}, moved = 0;
    var note = function(o, m){ var k = m.list + '|' + m.id + '|' + m.f; if (MK[k]) return; MK[k] = 1; (MV[o] = MV[o] || []).push(m); moved++; };
    var repoint = function(listName){ return function(r, fieldsN){
      if (!r) return r; var ch = null;
      fieldsN.forEach(function(f){ var o = s(r[f]) && oname[norm(r[f])]; if (o && kn) { note(o, { list: listName, id: s(r.id), f: f, was: r[f], to: kn }); ch = ch || Object.assign({}, r); ch[f] = kn; } });
      var oc = oid[s(r.customerId)]; if (oc) { note(oc, { list: listName, id: s(r.id), f: 'customerId', was: r.customerId, to: keep.id }); ch = ch || Object.assign({}, r); ch.customerId = keep.id; }
      if (ch) { ch.updatedAt = nowIso(); ch.savedAt = ch.updatedAt; return ch; }
      return r;
    }; };
    arr(crm().projects).forEach(function(r){ repoint('projects')(r, ['client', 'customer']); }); arr(crm().invoices || crm().invs).forEach(function(r){ repoint('invoices')(r, ['client', 'customer']); });
    arr(cdLeads()).forEach(function(r){ repoint('leads')(r, ['customer', 'client', 'contactName']); });
    try { if (W._setProjects) W._setProjects(function(l){ return (l || []).map(function(p){ return repoint('projects')(p, ['client', 'customer']); }); }); } catch (e) {}
    try { if (W._setInvoices) W._setInvoices(function(l){ return (l || []).map(function(iv){ return repoint('invoices')(iv, ['client', 'customer']); }); }); } catch (e) {}
    try { if (W._setLeads) W._setLeads(function(l){ return Array.isArray(l) ? l.map(function(x){ return repoint('leads')(x, ['customer', 'client', 'contactName']); }) : l; }); } catch (e) {}
    var arch = {};
    others.forEach(function(o){
      arch[s(o.id)] = Object.assign({}, o, { archived: true, archivedAt: at, archivedBy: by, archivedWhy: 'merged into ' + (kn || s(keep.id)), mergedInto: s(keep.id), mergedIntoName: kn, mergedAt: at, mergedBy: by,
        mergedAuto: !!opt.auto, mergedWas: { archived: o.archived === true }, mergeUndo: { keep: s(keep.id), moved: (MV[s(o.id)] = MV[s(o.id)] || []), filled: fillBy[s(o.id)] || {}, note: noteBy[s(o.id)] || '' }, updatedAt: at, savedAt: at });
    });
    var put = function(c){ if (!c) return c; if (s(c.id) === s(keep.id)) return filled; return arch[s(c.id)] || c; };
    var next = all.map(put);
    cdWrite(next, put);
    return { removed: others.length, archived: others.length, moved: moved, next: next };
  });
}
/* ↩ Undo (🗑 Archive): the record back as it was, what moved moved back (only where nobody changed it since), the kept one's filled-in
   fields and added notes taken off again; a line on the kept customer's timeline */
function unmergeCustomer(id){
  if (!isAdmin()) return Promise.resolve({ ok: false, error: 'Only an Admin / Owner can undo a merge.' });
  return loadCust().then(function(all){
    all = arr(all); var o = custById(id, all); if (!o || !s(o.mergedInto)) return { ok: false, error: 'It was not merged.' };
    var at = nowIso(), u = o.mergeUndo || {}, kid = s(o.mergedInto), keep = custById(kid, all);
    var back = Object.assign({}, o, { archived: !!(o.mergedWas && o.mergedWas.archived), unmergedAt: at, unmergedBy: me(), updatedAt: at, savedAt: at });
    ['archivedAt', 'archivedBy', 'archivedWhy', 'mergedInto', 'mergedIntoName', 'mergedAt', 'mergedBy', 'mergedAuto', 'mergedWas', 'mergeUndo'].forEach(function(k){ delete back[k]; });
    if (!back.archived) delete back.archived;
    var nam = function(r, other){ var l = Array.isArray(r.noAutoMerge) ? r.noAutoMerge.slice() : []; if (l.indexOf(s(other)) < 0) l.push(s(other)); r.noAutoMerge = l; };
    nam(back, kid);   /* undone: never merged by itself again (the Merge… button still can) */
    var k2 = null;
    if (keep) {
      k2 = Object.assign({}, keep);
      k2.mergedFrom = arr(k2.mergedFrom).filter(function(x){ return s(x.id) !== s(id); });
      Object.keys(u.filled || {}).forEach(function(f){ if (k2[f] === u.filled[f]) delete k2[f]; });
      if (u.note && s(k2.notes).indexOf(u.note) >= 0) k2.notes = s(k2.notes).replace(u.note, '');
      k2.log = arr(k2.log).concat([{ kind: 'merge', at: at, by: me(), text: 'Merge undone: ' + (s(o.name) || s(o.id)) }]);
      nam(k2, id); k2.updatedAt = at; k2.savedAt = at;
    }
    var mv = arr(u.moved), by = {}; mv.forEach(function(m){ (by[m.list] = by[m.list] || []).push(m); });
    var undo = function(L){ return function(l){ return Array.isArray(l) ? l.map(function(r){ var ch = null; (by[L] || []).forEach(function(m){ if (r && s(r.id) === m.id && s(r[m.f]) === s(m.to)) { ch = ch || Object.assign({}, r); ch[m.f] = m.was; } }); if (ch) { ch.updatedAt = at; ch.savedAt = at; } return ch || r; }) : l; }; };
    try { if (by.projects && W._setProjects) W._setProjects(undo('projects')); } catch (e) {}
    try { if (by.invoices && W._setInvoices) W._setInvoices(undo('invoices')); } catch (e) {}
    try { if (by.leads && W._setLeads) W._setLeads(undo('leads')); } catch (e) {}
    var put = function(c){ if (!c) return c; if (s(c.id) === s(id)) return back; if (k2 && s(c.id) === kid) return k2; return c; };
    cdWrite(all.map(put), put);
    return { ok: true, id: s(id), keep: kid };
  });
}
/* exact: the same name, phone and address after normalizing — and safe to merge by itself */
function cdName(c){ return low(c && (c.name || c.company)).replace(/[^a-z0-9]/g, ''); }
function cdPhone(c){ var d = s(c && (c.phone || c.cell || c.mobile)).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? d : ''; }
function cdAddr(c){ return low(c && c.address).replace(/[^a-z0-9]/g, ''); }
function cdPlace(a, b){ return ['city', 'state', 'zip'].every(function(f){ var x = low(a[f]).replace(/[^a-z0-9]/g, ''), y = low(b[f]).replace(/[^a-z0-9]/g, ''); return !x || !y || x === y; }); }
var CD_JOBF = ['pid', 'projectId', 'jobId', 'po', 'autoPO', 'jobPO', 'jobNumber'];
function cdConflict(a, b){
  var no = function(x, y){ return Array.isArray(x.noAutoMerge) && x.noAutoMerge.map(s).indexOf(s(y.id)) >= 0; };   /* a merge undone: never again by itself */
  return no(a, b) || no(b, a) || CD_JOBF.some(function(f){ return s(a[f]) && s(b[f]) && s(a[f]).toUpperCase() !== s(b[f]).toUpperCase(); });
}
function cdSubOrStaff(c){
  if (!c) return true;
  if (c.isSub || c.isVendor || c.isSupplier || c.isStaff || /^(gc|sub|subcontractor|vendor|supplier|staff|employee)$/i.test(s(c.type))) return true;
  var n = cdName(c), p = cdPhone(c), e = low(c.email);
  var same = function(x){ return !!x && ((n && cdName(x) === n) || (p && cdPhone(x) === p) || (e && low(x.email) === e)); };
  return arr(crm().subs).concat(arr(crm().vendors)).some(same) || arr(crm().users).some(same);
}
function exactGroups(list){
  var G = {}, order = [];
  arr(list).forEach(function(c){
    if (!c.id || c.deleted === true || c._deleted || c.archived === true || s(c.mergedInto)) return;
    var n = cdName(c), p = cdPhone(c), a = cdAddr(c); if (!n || !p || !a) return;
    var k = n + '|' + p + '|' + a; if (!G[k]) { G[k] = []; order.push(k); } G[k].push(c);
  });
  var out = [];
  order.forEach(function(k){
    var g = G[k]; if (g.length < 2) return;
    var ok = !g.some(cdSubOrStaff) && !g.some(function(a, i){ return g.some(function(b, j){ return j > i && (cdConflict(a, b) || !cdPlace(a, b)); }); });
    if (!ok) return;
    g = g.slice().sort(function(a, b){ return (cdBorn(a) - cdBorn(b)) || (s(a.id) < s(b.id) ? -1 : 1); });
    out.push({ keep: g[0], others: g.slice(1) });
  });
  return out;
}
var CDA = { ran: false, busy: false, last: null };
function autoMergeCustomers(why){
  if (CDA.ran || CDA.busy || !isAdmin()) return Promise.resolve(CDA.last);
  CDA.busy = true;
  return loadCust().then(function(list){
    if (!arr(list).length || !arr(crm().projects).length) return null;   /* the lists are not here yet: the next "lists arrived" runs it */
    CDA.ran = true;
    var groups = exactGroups(list), done = [], cur = list, p = Promise.resolve();
    groups.forEach(function(g){ p = p.then(function(){ return mergeCustomers(g.keep, g.others, cur, { auto: true }).then(function(r){ if (r && r.archived) { cur = r.next; done.push({ keep: s(g.keep.id), others: g.others.map(function(o){ return s(o.id); }) }); } }); }); });
    return p.then(function(){ CDA.last = { at: nowIso(), why: s(why), merged: done }; if (done.length) { try { console.log('[GC] DUPGROUP: ' + done.length + ' exact duplicate customer(s) merged by themselves (archived — 🗑 Archive has Undo)'); } catch (e) {} } return CDA.last; });
  }).then(function(r){ CDA.busy = false; return r; }, function(){ CDA.busy = false; return null; });
}
function archivedCustomers(){ return arr(custNow()).filter(function(c){ return c.archived === true && s(c.mergedInto); }); }
/* a data-check card is still a duplicate only while two of its records are on the list (not archived / merged) */
function liveRef(r){
  if (!r || r.kind !== 'dup-customer') return true;
  var all = custNow(); if (!arr(all).length) return true;
  return (Array.isArray(r.ids) ? r.ids : []).filter(function(id){ var c = custById(id, all); return c && c.deleted !== true && c.archived !== true && !s(c.mergedInto); }).length >= 2;
}
function archiveHtml(){
  var A = archivedCustomers(); if (!A.length) return '';
  return '<div class="gc-a6-h" data-a6-arch="1" style="color:#334155">🗑 Archive — merged customers (' + A.length + ')</div>' + A.slice().sort(function(a, b){ return s(b.mergedAt) < s(a.mergedAt) ? -1 : 1; }).slice(0, 60).map(function(c){
    var k = custById(c.mergedInto);
    return '<div class="gc-a6-row"><div><div class="t">' + esc(s(c.name || c.company) || s(c.id)) + '</div><div class="w" style="color:#475569">' + (c.mergedAuto ? 'Merged by itself (exact duplicate)' : 'Merged by ' + esc(s(c.mergedBy))) + ' into ' + esc(s(k && k.name) || s(c.mergedIntoName) || s(c.mergedInto)) + ' · ' + esc(s(c.mergedAt).slice(0, 10)) + '</div></div>'
      + (isAdmin() ? '<div><button class="gc-a6-btn alt" data-a6-undo="' + esc(c.id) + '">↩ Undo</button></div>' : '') + '</div>';
  }).join('');
}
/* a job / invoice / lead the merge pointed at the kept record, drawn again from an older copy (a list that arrived after the merge):
   pointed at the kept record again — on the same "lists arrived" event, never on a timer; only for records this merge archived */
function healLinks(){
  try {
    var map = {}, n = 0; arr(custNow()).forEach(function(c){ if (c.archived === true && s(c.mergedInto) && c.mergeUndo) { map[s(c.id)] = s(c.mergedInto); n++; } });
    if (!n) return 0;
    var bad = function(l){ return arr(l).some(function(r){ return map[s(r.customerId)]; }); };
    var fix = function(l){ return Array.isArray(l) ? l.map(function(r){ if (!r || !map[s(r.customerId)]) return r; var q = Object.assign({}, r, { customerId: map[s(r.customerId)] }); q.updatedAt = q.savedAt = nowIso(); return q; }) : l; };
    var k = 0;
    if (bad(crm().projects) && W._setProjects) { W._setProjects(fix); k++; }
    if (bad(crm().invoices || crm().invs) && W._setInvoices) { W._setInvoices(fix); k++; }
    if (bad(cdLeads()) && W._setLeads) { W._setLeads(fix); k++; }
    if (k) { try { if (W._gcManualNow) W._gcManualNow('customer merge'); } catch (e) {} }
    return k;
  } catch (e) { return 0; }
}
try { W.addEventListener('gc-sync-updated', function(){ if (CDA.ran && !CDA.busy) healLinks(); autoMergeCustomers('the lists arrived'); }); } catch (e) {}
try { W.addEventListener('load', function(){ if (W.__gcPulledOkAt) autoMergeCustomers('page load'); }); } catch (e) {}   /* only once the cloud's lists are here */
W._gcCustDup = { exact: exactGroups, heal: healLinks, auto: autoMergeCustomers, undo: unmergeCustomer, archived: archivedCustomers, liveRef: liveRef, state: function(){ return { ran: CDA.ran, busy: CDA.busy, last: CDA.last }; } };
