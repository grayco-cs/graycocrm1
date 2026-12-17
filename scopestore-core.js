/* scopestore-core.js — patch SCOPESTORE (owner 12/17): "Make sure PMs and everyone doesn't have to download and carry all data for
   everyone else's stuff … Admin has to be able to have huge data storage and usage and speed still. It should have arms instead of one
   central storage — everyone has their own and we all come together for admin to have all of it. Office needs good storage too."

   PURE rules (no network, no storage, no clock unless passed). One file for:
     · the CRM page (index.html loads /scopestore-core.js → window.GCScopeCore; scopestore-sync.js uses it),
     · the offline test harness (tools/tests/lib/wN/harness_N.mjs mirrors docs/storage-*.sql with these same rules),
     · the tests (tools/tests/test_SCOPESTORE.mjs).
   The SQL in docs/storage-stage1.sql / storage-rec.sql / storage-rec-scope.sql is the authority on the server; this file is written to
   give the same answers (tools/tests/sql/scopestore_sql_test.sh checks both against the same made-up records).

     sig(str) / listSig(list)      a cheap fingerprint; listSig is order-free for lists of records with ids (a union that only
                                   re-ordered a list is "the same list")
     recSig(rec)                   a record's fingerprint without _sv (the server's version number is not content)
     KINDS / kindOfKey / keyOfKind the lists stored record by record (gc_rec) and how a child finds its parent
     PEOPLE_FIELDS                 pm / apm / estimator / assignedTo / super / author / coAssignees
     peopleIndex(users, staff)     lower(name or e-mail) → e-mail
     ownWho(rec, idx)              the e-mails named on one record
     explode(key, list)            → [{ kind, id, data, pid, pkind }]
     stamp(rows, idx)              who[] for every row, children inherit their parent's people (job → schedule / documents /
                                   estimates / invoices / change orders / expenses; lead → its estimates)
     derive(rows)                  the derived rows: leadq, and for the Marketing Manager mktlead (Google LSA leads), mktjob (all
                                   jobs) and mktdoc (all their photos) with money (and job customer phone / e-mail) removed
     cold(rec, now)                closed (closedAt) more than 90 days ago: loaded only on demand
     queueCard(lead)               the 🙋 Unclaimed leads card (only the fields the card needs), or null (claimed, closed, a bid)
     scopeOf(access)               'all' | 'office' | 'scoped' | 'marketing' | 'none' — gate by ROLE / profile, never by a name
     canRead(scope, me, row)       the read rule of docs/storage-rec-scope.sql
     rebuild(kind, rows)           the list the screens use again (same order rule everywhere)
     diff(baseMap, list)           the records of a list that changed since the cloud copy this computer knows
     patchList(list, recs, base)   what gc_kv_patch does to a stored list (replace / append by id, _sv + 1, conflicts) */
(function(root, factory){
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.GCScopeCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function isRec(r){ return !!r && typeof r === 'object' && !Array.isArray(r) && r.id != null && r.id !== ''; }

/* ── fingerprints ── */
function sig(str){
  str = String(str == null ? '' : str);
  var h = 0x811c9dc5, h2 = 0;
  for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h ^= c; h = Math.imul(h, 0x01000193) >>> 0; h2 = (h2 * 31 + c) | 0; }
  return str.length.toString(36) + '.' + h.toString(36) + '.' + (h2 >>> 0).toString(36);
}
var SKIP_SIG = { _sv: 1 };
function recJSON(r){
  if (!r || typeof r !== 'object') { try { return JSON.stringify(r); } catch (e) { return String(r); } }
  /* top-level field order does not count: a merged copy of the same record has the same fingerprint */
  var ks = Object.keys(r).sort(), o = {};
  for (var i = 0; i < ks.length; i++) if (!SKIP_SIG[ks[i]]) o[ks[i]] = r[ks[i]];
  try { return JSON.stringify(o); } catch (e) { return 'x'; }
}
function recSig(r){ return sig(recJSON(r)); }
/* the record without its save bookkeeping (when / by whom it was last saved): a copy that differs only there has nothing new to send */
var BOOK = { _sv: 1, updatedAt: 1, updated_at: 1, savedAt: 1, updatedBy: 1, modified: 1, _ls: 1 };
function contentSig(r){
  if (!r || typeof r !== 'object') return recSig(r);
  var ks = Object.keys(r).sort(), o = {};
  for (var i = 0; i < ks.length; i++) if (!BOOK[ks[i]]) o[ks[i]] = r[ks[i]];
  try { return sig(JSON.stringify(o)); } catch (e) { return 'x'; }
}
/* a list of records: order-free (sorted per-record fingerprints); anything else: its JSON */
function listSig(v){
  if (typeof v === 'string') return 's' + sig(v);
  if (Array.isArray(v) && v.length && v.every(isRec)) {
    var parts = new Array(v.length);
    for (var i = 0; i < v.length; i++) parts[i] = String(v[i].id) + '=' + recSig(v[i]);
    parts.sort();
    return 'L' + v.length + '.' + sig(parts.join('|'));
  }
  try { return 'j' + sig(JSON.stringify(v)); } catch (e) { return 'x' + Math.random(); }
}

/* ── the lists kept record by record ──
   parent: [field, parent kind] tried in order (an estimate belongs to a job by pid, or to a lead by leadId) */
var KINDS = {
  job:   { key: 'projects',    parent: [] },
  lead:  { key: 'leads',       parent: [] },
  sched: { key: 'schedule',    parent: [['pid', 'job'], ['projectId', 'job'], ['jobId', 'job']] },
  doc:   { key: 'projectDocs', parent: [['pid', 'job'], ['projectId', 'job'], ['jobId', 'job']] },
  est:   { key: 'estimates',   parent: [['pid', 'job'], ['projectId', 'job'], ['leadId', 'lead']] },
  inv:   { key: 'invs',        parent: [['pid', 'job'], ['projectId', 'job'], ['jobId', 'job']] },
  co:    { key: 'cos',         parent: [['pid', 'job'], ['projectId', 'job']] },
  exp:   { key: 'expenses',    parent: [['pid', 'job'], ['projectId', 'job'], ['jobId', 'job']] },
  /* company directories: every staff member reads them whole, as today (shared) */
  cust:  { key: 'customers',   parent: [] },   /* a customer belongs to the people of every job / lead that names it (custKeys) */
  sub:   { key: 'subs',        parent: [], shared: true },
  vend:  { key: 'vendors',     parent: [], shared: true }
};
var KEY2KIND = {}; Object.keys(KINDS).forEach(function(k){ KEY2KIND[KINDS[k].key] = k; });
function kindOfKey(key){ return KEY2KIND[s(key).replace(/__(chunk\d+|manifest)$/, '')] || ''; }
function keyOfKind(kind){ return KINDS[kind] ? KINDS[kind].key : ''; }
function explodedKeys(){ return Object.keys(KEY2KIND); }
/* lists gc_kv_patch may change record by record (stage 1); chunked lists, the people list and the documents list go whole */
var PATCH_KEYS = { projects: 1, leads: 1, schedule: 1, estimates: 1, invs: 1, cos: 1, expenses: 1, customers: 1, subs: 1, vendors: 1, punch: 1, logs: 1 };
function patchable(key){ return !!PATCH_KEYS[s(key)]; }

/* ── which customer a job / lead names, and a customer's own names (the same rule as gc_rec_cust_keys in storage-rec.sql) ──
   'id:<customer id>' from customerId / custId / clientId, 'n:<lower-case name>' from the name fields */
var CUST_ID_FIELDS = ['customerId', 'custId', 'clientId'];
var CUST_NAME_FIELDS = { job: ['client', 'customer', 'clientName'], lead: ['name', 'client', 'customer', 'clientName'], cust: ['name', 'company'] };
function custKeys(kind, r){
  var out = [], add = function(x){ if (x && out.indexOf(x) < 0) out.push(x); };
  if (!r || typeof r !== 'object' || !CUST_NAME_FIELDS[kind]) return out;
  if (kind === 'cust') add(s(r.id).trim() ? 'id:' + s(r.id).trim() : '');
  else CUST_ID_FIELDS.forEach(function(f){ var v = s(r[f]).trim(); if (v) add('id:' + v); });
  CUST_NAME_FIELDS[kind].forEach(function(f){ var v = low(r[f]).trim(); if (v) add('n:' + v); });
  return out.sort();
}

/* ── people ── */
var PEOPLE_FIELDS = ['pm', 'apm', 'estimator', 'assignedTo', 'super', 'author', 'coAssignees'];
function peopleIndex(users, staff){
  var idx = {};
  arr(staff).forEach(function(r){ var e = low(r && r.email); if (!e) return; idx[e] = e; if (low(r.name)) idx[low(r.name)] = idx[low(r.name)] || e; });
  arr(users).forEach(function(u){ var e = low(u && u.email); if (!e || !/@/.test(e)) return; idx[e] = e; if (low(u.name)) idx[low(u.name)] = e; });
  return idx;
}
function namesIn(v, out){
  if (v == null) return;
  if (Array.isArray(v)) { v.forEach(function(x){ namesIn(x, out); }); return; }
  if (typeof v === 'object') { if (v.email) out.push(low(v.email)); if (v.name) out.push(low(v.name)); return; }
  var t = low(v); if (t) out.push(t);
}
function ownWho(rec, idx){
  var raw = [], out = [];
  PEOPLE_FIELDS.forEach(function(f){ namesIn(rec && rec[f], raw); });
  raw.forEach(function(n){ var e = idx[n] || (/@/.test(n) ? n : ''); if (e && out.indexOf(e) < 0) out.push(e); });
  return out.sort();
}

/* ── explode a list into rows ── */
function explode(key, list){
  var kind = kindOfKey(key); if (!kind) return [];
  var K = KINDS[kind], out = [];
  arr(list).forEach(function(r){
    if (!isRec(r)) return;
    var pid = '', pkind = '';
    for (var i = 0; i < K.parent.length; i++) { var f = K.parent[i]; if (s(r[f[0]])) { pid = s(r[f[0]]); pkind = f[1]; break; } }
    out.push({ kind: kind, id: s(r.id), data: r, pid: pid, pkind: pkind });
  });
  return out;
}
function isArchived(r){ return !!r && (r.archived === true || r.deleted === true || /^archived$/i.test(s(r.status))); }
/* who[] for rows (all kinds at once): parents first, children take their parent's people */
function stamp(rows, idx){
  var byKey = {};
  rows.forEach(function(x){ x.who = ownWho(x.data, idx); byKey[x.kind + '|' + x.id] = x; });
  rows.forEach(function(x){
    if (!x.pid || !x.pkind) return;
    var p = byKey[x.pkind + '|' + x.pid]; if (!p) return;
    p.who.forEach(function(e){ if (x.who.indexOf(e) < 0) x.who.push(e); });
    x.who.sort();
  });
  return rows;
}

/* ── the 🙋 Unclaimed leads card ── */
function isBid(l){ return /commercial/i.test(s(l.leadKind) + ' ' + s(l.type)) || !!s(l.bidStatus) || !!s(l.bidDue) || !!s(l.gc) || /bid platform/i.test(s(l.source)); }
function claimed(l){ return !!(s(l.pm) || s(l.assignedTo) || s(l.estimator) || arr(l.coAssignees).length); }
function closed(l){ return isArchived(l) || /^(won|lost|closed|dead|junk|spam|sold|converted)/i.test(s(l.stage)) || !!s(l.convertedTo) || !!s(l.projectId); }
function areaOf(l){
  var a = s(l.city) ? [s(l.city), s(l.state)].filter(Boolean).join(', ') : '';
  if (!a) { var m = /,\s*([^,\d][^,]*?)\s*,\s*[A-Z]{2}\b/.exec(s(l.address)); a = m ? m[1] : s(l.zip); }
  return a.slice(0, 40);
}
function queueCard(l){
  if (!isRec(l) || claimed(l) || closed(l) || isBid(l)) return null;
  var lq = l.lq && typeof l.lq === 'object' ? l.lq : {};
  return { id: s(l.id), leadId: s(l.id), name: s(l.name || l.client || 'New lead').slice(0, 60), area: areaOf(l), job: s(l.type || l.jobType).slice(0, 40),
    source: s(l.source || 'Lead').slice(0, 40), queuedAt: s(lq.queuedAt || l.createdAt), stage: s(l.stage) };
}

/* ── the Marketing Manager's view (owner 12/17; mirror of storage-rec.sql gc_rec_money_keys / gc_rec_contact_keys …) ── */
var MONEY_KEYS = ['contract', 'contractAmount', 'contractFrom', 'price', 'amount', 'amt', 'total', 'totalCharge', 'totalCost', 'cost', 'charge',
  'margin', 'profit', 'budget', 'budgets', 'deposit', 'depositAmount', 'paid', 'balance', 'payments', 'invoices', 'draws', 'drawSchedule',
  'commission', 'retainage', 'subs', 'lines', 'estimate', 'estimateTotal', 'value', 'revenue', 'jobCost', 'cos', 'changeOrders', 'payRate', 'pay'];
var CONTACT_KEYS = ['clientPhone', 'clientEmail', 'phone', 'email', 'mobile', 'altPhone', 'contactPhone', 'contactEmail', 'clientPhone2', 'billingEmail'];
function strip(d, keys){ var o = {}; for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k) && keys.indexOf(k) < 0) o[k] = d[k]; return o; }
function isLSA(l){ return /(\blsa\b|local services|google guaranteed)/i.test([l.source, l.leadOrigin, l.origin, l.channel].map(s).join(' ')); }
/* the Marketing Manager sees ALL jobs (active, finished, closed — owner 12/17, corrected); deleted ones never */
function jobActive(j){ return !!j && j.deleted !== true; }
function isPhoto(d){ return /photo/i.test([d.cat, d.category, d.type, d.kind].map(s).join(' ')) || /\.(jpe?g|png|heic|webp)$/i.test(s(d.name || d.fileName)); }
/* closed (the PM's ✅ Close out job → closedAt) more than 90 days ago */
function cold(d, now){ var t = Date.parse(s(d && d.closedAt)); return isFinite(t) && t < (now || Date.now()) - 90 * 864e5; }
/* the derived rows of stamped base rows (leadq / mktlead / mktjob / mktdoc) */
function derive(rows){
  var out = [], jobs = {};
  rows.forEach(function(x){ if (x.kind === 'job') jobs[x.id] = x; });
  rows.forEach(function(x){
    if (x.deleted) return;
    if (x.kind === 'lead') {
      var c = queueCard(x.data); if (c) out.push({ kind: 'leadq', id: x.id, data: c, pid: x.id, who: [], cls: 'staff' });
      if (isLSA(x.data)) out.push({ kind: 'mktlead', id: x.id, data: strip(x.data, MONEY_KEYS), pid: x.id, who: [], cls: 'mkt' });
    } else if (x.kind === 'job' && jobActive(x.data)) out.push({ kind: 'mktjob', id: x.id, data: strip(x.data, MONEY_KEYS.concat(CONTACT_KEYS)), pid: x.id, who: [], cls: 'mkt' });
    else if (x.kind === 'doc' && isPhoto(x.data) && jobs[x.pid] && !jobs[x.pid].deleted && jobActive(jobs[x.pid].data)) out.push({ kind: 'mktdoc', id: x.id, data: strip(x.data, MONEY_KEYS), pid: x.pid, who: [], cls: 'mkt' });
  });
  return out;
}

/* ── who may read what (mirror of docs/storage-rec-scope.sql gc_rec_can_read) ──
   access = { email, role: 'admin'|'staff', profile, payroll, active, scope_all, mkt } */
var SCOPED_PROFILES = { estimator: 1, pm: 1, apm: 1, super: 1, field: 1, insurance: 1 };
var TAKER_PROFILES = { estimator: 1, pm: 1, apm: 1, insurance: 1 };
function scopeOf(a){
  if (!a || !a.email) return 'none';
  if (a.mkt) return 'marketing';
  if (a.active === false) return 'none';
  if (a.role === 'admin') return 'all';
  if (a.scope_all || low(a.profile) === 'office') return 'office';
  if (SCOPED_PROFILES[low(a.profile)]) return 'scoped';
  return 'office';   /* a role we do not know stays company-wide, as today (myscope.js: "staff" is never scoped) */
}
function clsOk(scope, a, cls){
  if (cls === 'mkt') return scope === 'all' || scope === 'marketing';
  if (cls === 'admin') return scope === 'all';
  if (cls === 'payroll') return scope === 'all' || !!(a && a.payroll);
  return scope !== 'none' && scope !== 'marketing';
}
function canRead(scope, a, row){
  if (!row || !clsOk(scope, a, row.cls || 'staff')) return false;
  if (row.cls === 'mkt') return true;
  if (scope === 'all' || scope === 'office') return true;
  if (scope !== 'scoped') return false;
  if (row.kind === 'leadq') return !!TAKER_PROFILES[low(a.profile)];
  if (KINDS[row.kind] && KINDS[row.kind].shared) return true;
  return arr(row.who).indexOf(low(a.email)) >= 0;
}

/* ── the lists again ── */
function ordKey(r){ return s(r && (r.createdAt || r.addedAt || r.uploadedAt || r.date)) + '\u0000' + s(r && r.id); }
function rebuild(kind, rows){
  var L = arr(rows).filter(function(x){ return x && x.kind === kind && !x.deleted; }).map(function(x){ return x.data; });
  L.sort(function(a, b){ var x = ordKey(a), y = ordKey(b); return x < y ? -1 : x > y ? 1 : 0; });
  return L;
}

/* ── what changed since the cloud copy this computer knows ──
   base = { id: { s: recSig, sv, at } }   → { changed: [rec], removed: [id], same: bool } */
function diff(base, list){
  var changed = [], seen = {}, removed = [];
  arr(list).forEach(function(r){
    if (!isRec(r)) return; var id = s(r.id); seen[id] = 1;
    var b = base[id]; if (!b || (b.s !== recSig(r) && (!b.c || b.c !== contentSig(r)))) changed.push(r);   /* a new stamp alone is not a change */
  });
  Object.keys(base || {}).forEach(function(id){ if (!seen[id]) removed.push(id); });
  return { changed: changed, removed: removed, same: !changed.length && !removed.length };
}
function baseOf(list){
  var m = {};
  arr(list).forEach(function(r){ if (isRec(r)) m[s(r.id)] = { s: recSig(r), c: contentSig(r), sv: +r._sv || 0, at: s(r.updatedAt) }; });
  return m;
}

/* ── gc_kv_patch on a stored list (the SQL does exactly this, in one locked row) ──
   recs: [record]; base: { id: { sv, at } } → { ok, list, sv: { id: n }, conflicts: [{ id, rec }] } */
function patchList(list, recs, base){
  var L = arr(list).slice(), at = {}, conflicts = [], sv = {};
  L.forEach(function(r, i){ if (isRec(r)) at[s(r.id)] = i; });
  arr(recs).forEach(function(r){
    if (!isRec(r)) return; var id = s(r.id), b = (base || {})[id] || {};
    if (id in at) {
      var cur = L[at[id]], csv = +cur._sv || 0, bsv = +b.sv || 0;
      var newerThere = s(cur.updatedAt) && s(b.at) && s(cur.updatedAt) > s(b.at);   /* an old build changed it (same _sv, newer stamp) */
      if (csv !== bsv || newerThere) { conflicts.push({ id: id, rec: cur }); return; }
    }
  });
  if (conflicts.length) return { ok: false, list: list, sv: {}, conflicts: conflicts };
  arr(recs).forEach(function(r){
    if (!isRec(r)) return; var id = s(r.id), o = Object.assign({}, r);
    if (id in at) { o._sv = (+L[at[id]]._sv || 0) + 1; L[at[id]] = o; }
    else { o._sv = 1; at[id] = L.length; L.push(o); }
    sv[id] = o._sv;
  });
  return { ok: true, list: L, sv: sv, conflicts: [] };
}

/* ── field-by-field merge by field stamps (mirror of gc_rec_merge in storage-rec.sql; the rule of localsafe-core.js guardList) ──
   A field's time is its own stamp _fe[f].at (or .t), else the record's stamp (updatedAt / updated_at / savedAt / modified); an
   incoming copy that stamps fields but not this one counts as older than a stored stamp for it. For each field considered (fields,
   or every field) the incoming value lands unless the stored one is NEWER; then the stored value stays (lists of entries with ids
   keep both sides' entries). updatedAt / savedAt = the newer, _fe = the newer stamp per field, _sv = the higher.
   A save from an older copy never puts back an older value of any field. */
var MERGE_META = { updatedAt: 1, updated_at: 1, savedAt: 1, updatedBy: 1, modified: 1, _fe: 1, _ls: 1, _sv: 1, id: 1 };
function isObj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
function ms(v){ if (typeof v === 'number') return v; var t = s(v); if (!t) return 0; if (/^\d{10,}$/.test(t)) return +t; var n = Date.parse(t); return isFinite(n) ? n : 0; }
function stampOf(r){ return isObj(r) ? s(r.updatedAt || r.updated_at || r.savedAt || r.modified || '') : ''; }
function feAt(r, f){ var fe = isObj(r) && isObj(r._fe) && r._fe[f]; return fe ? s(fe.at || fe.t) : ''; }
function fieldAt(r, f){ return feAt(r, f) || stampOf(r); }
function isIdList(v){ return Array.isArray(v) && v.length > 0 && v.every(isRec); }
function stableStr(v){
  if (Array.isArray(v)) return '[' + v.map(stableStr).join(',') + ']';
  if (isObj(v)) return '{' + Object.keys(v).sort().map(function(k){ return JSON.stringify(k) + ':' + stableStr(v[k]); }).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
/* both sides' entries: entries with ids by id; a log (field named …Log: {at, by, from, to}) by the whole entry; else null */
function unionList(f, a, b){
  if (isIdList(a) && isIdList(b)) { var have = {}; a.forEach(function(e){ have[s(e.id)] = 1; }); return a.concat(b.filter(function(e){ return !have[s(e.id)]; })); }
  if (/log$/i.test(f) && Array.isArray(a) && Array.isArray(b)) { var h2 = {}; a.forEach(function(e){ h2[stableStr(e)] = 1; }); return a.concat(b.filter(function(e){ return !h2[stableStr(e)]; })); }
  return null;
}
/* was (sent with fields by this build): the values those fields had in the copy the device started from (see gc_rec_merge) */
function mergeRec(cur, inc, fields, was){
  if (!isObj(cur)) return inc;
  if (!isObj(inc)) return cur;
  var out = Object.assign({}, cur), ks = fields || Object.keys(cur).concat(Object.keys(inc).filter(function(k){ return !(k in cur); }));
  var put = function(f){ if (f in inc) out[f] = inc[f]; else delete out[f]; };
  ks.forEach(function(f){
    if (MERGE_META[f]) return;
    var tc = fieldAt(cur, f), u;
    if (isObj(was) && fields) {
      var own = feAt(inc, f), curOwn = feAt(cur, f);
      if (stableStr(cur[f]) === stableStr(was[f])) {   /* nobody changed it since this device's copy… */
        if (own && curOwn && ms(own) < ms(curOwn)) return;   /* …unless both are stamped and the device's stamp is older */
        if (/log$/i.test(f) && Array.isArray(cur[f]) && Array.isArray(inc[f])) { out[f] = unionList(f, inc[f], cur[f]); return; }   /* a log only grows */
        put(f); return;
      }
      u = unionList(f, cur[f], inc[f]);
      if (u) out[f] = u; else if (own && ms(own) > ms(tc)) put(f);
      return;
    }
    var ti = feAt(inc, f) || (isObj(inc._fe) && isObj(cur._fe) && (f in cur._fe) ? '' : stampOf(inc));
    if (ms(tc) > ms(ti)) {
      u = unionList(f, cur[f], inc[f]);
      if (u && stableStr(u) !== stableStr(cur[f])) out[f] = u;
      return;
    }
    put(f);
  });
  ['updatedAt', 'savedAt'].forEach(function(k){ if (ms(inc[k]) > ms(cur[k])) out[k] = inc[k]; });
  if (/^\d+$/.test(s(inc._sv)) && (!/^\d+$/.test(s(cur._sv)) || +inc._sv > +cur._sv)) out._sv = inc._sv;
  if (ms(stampOf(inc)) > ms(stampOf(cur)) && ('updatedBy' in inc)) out.updatedBy = inc.updatedBy;
  if (isObj(cur._fe) || isObj(inc._fe)) {
    var fe = Object.assign({}, isObj(cur._fe) ? cur._fe : {});
    if (isObj(inc._fe)) Object.keys(inc._fe).forEach(function(k){
      var a = inc._fe[k] || {}, b = fe[k];
      if (!b || ms(a.at || a.t) > ms(b.at || b.t)) fe[k] = inc._fe[k];
    });
    out._fe = fe;
  }
  return out;
}
/* the values of those fields in the copy it started from (gc_rec_put's p_was) */
function wasOf(base, fields){ var o = {}; (fields || []).forEach(function(f){ o[f] = isObj(base) && (f in base) ? base[f] : null; }); return o; }
/* the fields a device changed against the copy it started from (what gc_rec_put's p_fields names) */
function changedFields(base, rec){
  if (!isObj(base) || !isObj(rec)) return null;
  var out = [];
  Object.keys(rec).concat(Object.keys(base).filter(function(k){ return !(k in rec); })).forEach(function(f){
    if (MERGE_META[f]) return;
    if (JSON.stringify(rec[f]) !== JSON.stringify(base[f])) out.push(f);
  });
  return out;
}

/* ── duplicate / caller check keys (mirror of gc_rec_find) ── */
function digits(v){ var d = s(v).replace(/\D+/g, ''); return d.length > 10 ? d.slice(-10) : d; }
function addrKey(v){ var m = /^\s*(\d+)\s+([A-Za-z0-9]+)/.exec(s(v)); return m ? (m[1] + ' ' + m[2]).toLowerCase() : ''; }
function findIn(rows, q){
  var ph = digits(q.phone), ad = addrKey(q.address), nm = low(q.name), out = [];
  arr(rows).forEach(function(x){
    if (!x || x.deleted || (x.kind !== 'lead' && x.kind !== 'job')) return;
    var d = x.data || {}, hit = '';
    if (ph.length >= 7 && [d.phone, d.clientPhone, d.mobile].some(function(p){ return digits(p) === ph; })) hit = 'phone';
    else if (ad && addrKey(d.address) === ad) hit = 'address';
    else if (nm.length >= 4 && [d.name, d.client].some(function(n){ return low(n) === nm; })) hit = 'name';
    if (hit) out.push({ kind: x.kind, id: x.id, by: hit, whose: s(d.pm || d.assignedTo || d.estimator) || 'Unassigned' });
  });
  return out.slice(0, 10);
}

return { sig: sig, recSig: recSig, contentSig: contentSig, listSig: listSig, KINDS: KINDS, kindOfKey: kindOfKey, keyOfKind: keyOfKind, explodedKeys: explodedKeys,
  patchable: patchable, PEOPLE_FIELDS: PEOPLE_FIELDS, peopleIndex: peopleIndex, ownWho: ownWho, explode: explode, stamp: stamp,
  isArchived: isArchived, cold: cold, derive: derive, isLSA: isLSA, jobActive: jobActive, isPhoto: isPhoto, MONEY_KEYS: MONEY_KEYS, CONTACT_KEYS: CONTACT_KEYS,
  queueCard: queueCard, isBid: isBid, scopeOf: scopeOf, canRead: canRead, clsOk: clsOk, rebuild: rebuild,
  custKeys: custKeys, mergeRec: mergeRec, changedFields: changedFields, wasOf: wasOf, stableStr: stableStr, diff: diff, baseOf: baseOf, patchList: patchList, findIn: findIn, digits: digits, addrKey: addrKey,
  SCOPED_PROFILES: SCOPED_PROFILES, TAKER_PROFILES: TAKER_PROFILES };
});
