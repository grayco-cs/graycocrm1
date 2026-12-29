<script id="gc-patch-ownrules">
/*__GC_PATCH_OWNRULES__ (the owner's decisions of 12/9). "Owner" = Owner 1 / Owner 2 (by role: Admin / owner, never an Executive); "office" =
  the office role. Gated by role, never by a name. In the CRM only: no text, no e-mail, no popup. The rules: window._gcOwnRulesCore
  (netlify/functions/_lib/ownrules.js, inlined above).
  1. Change orders: the job's PM approves (final); no PM → the office (the server: portal.js stepsFor). Here: an Owner's "waiting on me"
     never holds a change order unless he is that job's PM; a change order with no PM reads "Waiting on: the office (no PM on this job)".
  2. The office assigns a lead (no Owner approval) → the Owners get ONE small in-app notice "Office assigned <lead> to <name> (<title>)"
     (gc_office_tasks, NUDGE's "given" format, fyi: done by itself once seen) — and a line in the Friday update (friday()).
     Every assign path fires gc-lead-assigned; another path calls window._gcAssignNudge(lead, by, to) itself.
  3. Margin alerts: insurance under 30 %, every other job under 20 %, or under the job's own "expected margin %" when set (desktop job
     page, money tiles → the card under them; Owners, the office and the job's PM may set it). The CRM's own numbers: the job page's
     money (_gcFpMoney.of: contract + approved COs vs costs) and job costing's projected margin (_gcDP2) — the lower one; no contract or
     no costs → skipped. ONE To-Do per job ("Margin alert: …") for the job's PM (not an Owner) and the office; checked when the numbers
     change and once a day (the computers that see the books); again only after a further 5-point drop, or after it recovered and
     dropped again. Owners: a badge on the job and the job in the Friday update's "Needs an Owner" (needsOwner()).
  4. "Costs to confirm" on a PM's own job: the charges the office matched to it (Match & approve) or the CRM filed to it, and the open
     Match & approve questions that point at it. ✓ Right job · Not mine (+ a note → a To-Do for the office). gc_kv gc_cost_confirm.
  API: window._gcOwnRules = { sweep, checkJob, marginNow, line, setExpected, costs, confirm, nudge, friday, needsOwner, state } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_OWNRULES__) return; W.__GC_PATCH_OWNRULES__ = true;
var R = W._gcOwnRulesCore; if (!R || !D) return;
var OT = 'gc_office_tasks', CK = 'gc_cost_confirm', DAYK = 'gc_ownrules_day';
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
var SI = function(f, ms){ return (W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval).call(W, f, ms); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,%\s]/g, '')); return isFinite(n) ? n : 0; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ var v = Math.round(num(n)); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US'); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function day(v){ var m = /(\d{4}-\d\d-\d\d)/.exec(s(v)); return m ? m[1] : ''; }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function warn(e){ try { console.warn('[GC OWNRULES]', e && e.message || e); } catch (x) {} }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function authEmail(){ try { var A = W.__GC_AUTH__, e = A && A.email && A.email(); return low(e); } catch (e) { return ''; } }
function crm(){ return W._crm || {}; }
function users(){ return arr(crm().users); }
function projects(){ return arr(crm().projects).filter(function(p){ return !p.deleted; }); }
function proj(pid){ pid = s(pid); return projects().filter(function(p){ return s(p.id) === pid; })[0] || null; }
function jobName(p){ return s(p && (p.name || p.address || p.client)) || 'Job'; }
function invoices(){ var a = arr(crm().invs); return a.length ? a : arr(crm().invoices); }
function live(u){ return !!u && u.active !== false && !u.departed && !/disabled|inactive|terminated/i.test(s(u.status)); }
function userOf(n){ n = low(n); if (!n) return null; return users().filter(function(u){ return low(u.email) === n || low(u.name) === n; })[0] || null; }
function SU(){ return W._gcSetupTo || null; }
function isExec(u){ try { return low(u && u.adminTier) === 'executive' || !!(W._gcIsExecEmail && W._gcIsExecEmail(u && u.email)); } catch (e) { return false; } }
function isOwnerU(u){
  var x = SU(); if (x && x.isOwnerUser) return !!x.isOwnerUser(u);
  if (!u || isExec(u) || /^office@/.test(low(u.email))) return false;
  return /^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner';
}
function meUser(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u && (u.name || u.email)) return u; } } catch (e) {} return userOf(authEmail()); }
function myName(){ var u = meUser(); return s(u && u.name) || authEmail().split('@')[0]; }
function iAmOwner(){ var x = SU(); if (x && x.iAmOwner) return !!x.iAmOwner(); var u = meUser(); return !!u && isOwnerU(u); }
function iAmAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function officeRole(u){ if (!u || isOwnerU(u)) return false; var r = low(u.role), t = low(u.title || u.jobTitle); return /^office/.test(r) || /office manager/.test(t) || /^office@/.test(low(u.email)); }
function iAmOffice(){
  if (iAmOwner() || iAmAdmin()) return false;
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  return authEmail() === 'office@grayco-cs.com' || officeRole(meUser());
}
function seesBooks(){ try { return typeof W._gcCanSeeMoney === 'function' && !!W._gcCanSeeMoney(); } catch (e) { return false; } }
function samePerson(a, b){ a = low(a); b = low(b); return !!a && !!b && a === b; }
function pmOfJob(p){ return s(p && (p.pm || p.projectManager)); }
function iAmPmOf(p){ var u = meUser() || {}, pm = pmOfJob(p); return !!pm && (samePerson(pm, u.name) || samePerson(pm, u.email) || samePerson(p.pmEmail, authEmail())); }
function office(){ var x = SU(); if (x && x.office) return x.office(); return { to: 'office', keys: ['office@grayco-cs.com'], name: 'the office' }; }
function ownerKeys(){ return R.ownerEmails(users().filter(function(u){ return isOwnerU(u) && live(u); })); }
function insJob(p){ try { if (typeof W._gcIsInsuranceJob === 'function') return !!W._gcIsInsuranceJob(p); } catch (e) {} return p && (p.isInsurance === true || !!s(p.claimNumber)); }

/* ── gc_office_tasks (patch NUDGE's "given" format, as patch SETUPTO writes it) ── */
function list(){ return arr(lsGet(OT) || '[]'); }
function save(l){
  if (vas()) return false;   /* "View as" is a preview: nothing is written */
  try { W.localStorage.setItem(OT, JSON.stringify(l)); } catch (e) { return false; }
  try { if (W._gcApplySync) W._gcApplySync(OT, l); } catch (e) {}
  try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); else if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow(OT, JSON.stringify(l)); } catch (e) {}
  try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {}
  return true;
}
function keysOf(v){ return (Array.isArray(v) ? v : []).map(low).filter(Boolean).sort().join('|'); }

/* ═══ 2 · the Owners' nudge when the office assigns a lead ═══ */
function leadById(id){ id = s(id); return arr(crm().leads).filter(function(l){ return s(l.id) === id || s(l.inboxId) === id; })[0] || null; }
function titleOf(u){ return s(u && (u.title || u.jobTitle || u.role)); }
/* lead: the lead (or its id) · by: who assigned it (a user / name / e-mail; empty = this person) · to: the assignee (name / e-mail) */
function nudge(lead, by, to){
  if (vas() || !authEmail()) return null;
  if (!lead || typeof lead !== 'object') lead = leadById(lead) || (lead ? { id: s(lead) } : null);
  if (!lead || !s(lead.id)) return null;
  var who = by && typeof by === 'object' ? by : by ? userOf(by) : null;
  var office0 = who ? officeRole(who) : (!by && iAmOffice());
  if (!office0) return null;   /* an Owner's (or anyone else's) own assignment is no news to the Owners */
  to = s(to) || s(lead.pm || lead.estimator || lead.assignedTo);
  var tu = userOf(to), owners = ownerKeys(); if (!owners.length) return null;
  var rec = R.assignNudgeTask({ lead: lead, to: s(tu && tu.name) || to, toTitle: titleOf(tu), by: s(who && who.name) || s(by) || myName(), owners: owners });
  var l = list(); if (l.some(function(t){ return s(t.id) === rec.id; })) return null;   /* once per lead + assignee */
  l.push(rec); save(l); return rec;
}
W.addEventListener('gc-lead-assigned', function(ev){
  var d = ev && ev.detail; if (!d || !d.id || !iAmOffice()) return;
  ST(function(){ try { nudge(d.id, '', d.to); } catch (e) { warn(e); } }, 400);
});
/* the notice is for their information: done once the Owner has seen it (✓ Got it / Open on the in-app card) */
function fyiSweep(){
  if (vas() || !authEmail()) return 0;
  var me = [authEmail(), low((meUser() || {}).email)], l = list(), at = nowIso(), n = 0;
  l.forEach(function(t){ if (t && t.fyi && t.asgNudge && !t.done && t.seenAt && arr2(t.assignees).some(function(k){ return me.indexOf(k) >= 0; })) { t.done = true; t.doneAt = at; t.updatedAt = at; t.autoDone = 'seen'; t.doneBy = s(t.seenBy) || myName(); n++; } });
  if (n) save(l); return n;
}
function arr2(v){ return (Array.isArray(v) ? v : []).map(low).filter(Boolean); }

/* ═══ 3 · margin alerts ═══ */
function line(p){ return R.threshold(p, insJob(p)); }
/* the CRM's own numbers: the job page's money (contract + approved COs vs costs) and job costing's projected margin */
function marginNow(p){
  if (!p) return null;
  var rev = 0, cost = 0, pj = null;
  try { var m = W._gcFpMoney && W._gcFpMoney.of ? W._gcFpMoney.of(p) : null; if (m) { rev = num(m.contract) + num(m.co); cost = num(m.costs); } } catch (e) { warn(e); }
  try { var r = W._gcDP2 && W._gcDP2.jc && W._gcDP2.jc.compute ? W._gcDP2.jc.compute(p) : null; if (r && r.revenue > 0 && r.projected > 0 && !r.noEstimate) pj = r.projMargin; } catch (e) { warn(e); }
  return R.marginOf({ revenue: rev, costs: cost, projMargin: pj });
}
var OPEN_JOB = /^(active|approved|won|on_hold|in_progress|in progress|scheduled|started|signed)$/;
function checkable(p){ if (!p || p.archived || /lost|dead|cancel|void|closed|archiv/.test(low(p.status))) return false; try { if (W._gcIsPipelineJob && W._gcIsPipelineJob(p)) return false; } catch (e) {} return OPEN_JOB.test(low(p.status)); }
function routeOf(p){
  var u = userOf(pmOfJob(p)), off = office(), keys = off.keys.slice();
  if (u && live(u) && !isOwnerU(u)) { var k = low(u.email) || low(u.name); if (keys.indexOf(k) < 0) keys.unshift(k); return { keys: keys, name: (s(u.name) || k) + ' and the office' }; }
  return { keys: keys, name: 'the office' };
}
function rid(pid){ return 'OWNM_' + s(pid); }
/* one job → its To-Do brought up to date in l; returns what happened */
function checkJob(p, l, at){
  var own = !l; l = l || list(); at = at || nowIso();
  var id = rid(p.id), t = l.filter(function(x){ return s(x.id) === id; })[0] || null, m = marginNow(p), L = line(p);
  var act = !checkable(p) ? (t && !t.done ? 'recover' : 'skip') : R.decide(t, m, L.pct), r = routeOf(p);
  if (act === 'alert' || act === 'realert') {
    var lab = R.marginLabel(jobName(p), m, L);
    if (!t) { t = { id: id, kind: 'given', ownMargin: true, addedBy: 'GrayCo CRM', addedByEmail: '', personal: false, shared: false, self: false, prio: 'high', note: '', pid: s(p.id) }; l.push(t); }
    Object.assign(t, { label: lab, givenNote: 'open job costing to see where the money went — or set the job’s expected margin %', done: false, doneAt: '', doneBy: '', deleted: false, seenAt: '', addedAt: at, updatedAt: at, due: today(),
      assignees: r.keys.slice(0, 12), assignee: r.name, linkName: jobName(p), alertPct: m.pct, which: m.which, linePct: L.pct, lineWhy: L.why, recovered: false, ownAt: at });
    delete t.autoDone;
  } else if (act === 'recover' && t) {
    Object.assign(t, { done: true, doneAt: at, updatedAt: at, recovered: true, doneBy: 'Auto (margin)', autoDone: m ? 'margin back to ' + m.pct + '% (' + L.label + ')' : 'the job is closed or has no numbers' });
  } else if (t && !t.done && keysOf(t.assignees) !== keysOf(r.keys)) { t.assignees = r.keys.slice(0, 12); t.assignee = r.name; t.seenAt = ''; t.updatedAt = at; act = 'moved'; }
  else if (act !== 'skip') act = 'none';
  if (own && /alert|recover|moved/.test(act)) save(l);
  return { act: act, margin: m, line: L, rec: t };
}
var SW = { sig: '', at: 0, last: null };
function sig(){
  var P = projects(), x = arr(crm().expenses), iv = invoices(), co = arr(crm().changeOrders || crm().cos), sum = 0;
  x.forEach(function(e){ sum += num(e.amt || e.amount); }); iv.forEach(function(v){ sum += num(v.amt || v.amount); }); co.forEach(function(c){ sum += num(c.amt || c.amount) + (low(c.status) === 'approved' ? 1 : 0); });
  return [P.length, x.length, iv.length, co.length, Math.round(sum), P.map(function(p){ return s(p.id) + ':' + num(p.contract) + ':' + s(p.expectedMargin) + ':' + s(p.status) + ':' + s(p.pm); }).join(',')].join('|');
}
/* the computers that see the books (Owners, the office) check every open job: when the numbers change, and once a day */
function sweep(force){
  if (vas() || !authEmail() || !seesBooks() || !projects().length) return null;
  var g = sig(), d = today();
  if (!force && g === SW.sig && lsGet(DAYK) === d) return null;
  SW.sig = g; SW.at = Date.now(); lsSet(DAYK, d);
  var l = list(), at = nowIso(), out = { alert: 0, realert: 0, recover: 0, moved: 0, checked: 0 };
  projects().forEach(function(p){ try { var r = checkJob(p, l, at); if (r.act !== 'skip') out.checked++; if (out[r.act] != null && r.act !== 'checked') out[r.act]++; } catch (e) { warn(e); } });
  /* a job that is gone from the list: its open alert closes */
  l.forEach(function(t){ if (t && t.ownMargin && !t.done && !proj(t.pid)) { t.done = true; t.doneAt = at; t.updatedAt = at; t.recovered = true; t.autoDone = 'the job is gone'; out.recover++; } });
  if (out.alert || out.realert || out.recover || out.moved) save(l);
  SW.last = out; return out;
}
function openAlert(pid){ var t = list().filter(function(x){ return s(x.id) === rid(pid); })[0]; return t && t.ownMargin && !t.done && !t.deleted ? t : null; }
function needsOwner(){ return R.fridayLines(list(), '').needsOwner; }
/* the Friday update: { assigned: the week's "Office assigned …" lines, needsOwner: the jobs whose margin alert is open } */
function friday(o){ o = o || {}; var since = s(o.since) || new Date(Date.now() - 7 * 864e5).toISOString(); return R.fridayLines(list(), since); }

/* the expected margin %: Owners, the office and the job's PM (by role) */
function canSetExpected(p){ if (vas() || !p) return false; return iAmOwner() || iAmAdmin() || iAmOffice() || iAmPmOf(p); }
function setExpected(pid, v){
  var p = proj(pid); if (!p) return Promise.resolve({ ok: false, error: 'The job is not on this computer.' });
  if (!canSetExpected(p)) return Promise.resolve({ ok: false, error: 'Owners, the office and the job’s PM set the expected margin.' });
  var n = s(v) === '' ? null : num(v);
  if (n != null && !(n > 0 && n < 100)) return Promise.resolve({ ok: false, error: 'Type a margin between 1 and 99 %, or leave it empty.' });
  var patch = { expectedMargin: n == null ? null : Math.round(n * 10) / 10, expectedMarginBy: myName(), expectedMarginAt: nowIso() };
  if (typeof W._gcxPatchJob !== 'function') return Promise.resolve({ ok: false, error: 'Reload the page and try again.' });
  return Promise.resolve(W._gcxPatchJob(s(pid), patch, 'expected margin')).then(function(){
    ST(function(){ try { var q = proj(pid); if (q && seesBooks()) checkJob(q); } catch (e) { warn(e); } JOB.sig = ''; }, 600);
    return { ok: true, expectedMargin: patch.expectedMargin };
  }, function(e){ return { ok: false, error: s(e && e.message) || 'Not saved — try again.' }; });
}

/* ═══ 4 · Costs to confirm (a PM's own job) ═══ */
function sbBase(){ return s(lsGet('grayco_sb_url') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function authHdr(k){ var h = { apikey: k }; try { var A = W.__GC_AUTH__, t = A && typeof A.token === 'function' ? A.token() : ''; if (!t && A && typeof A.session === 'function') { var ss = A.session(); t = ss && ss.access_token; } if (typeof t === 'string' && t) h.Authorization = 'Bearer ' + t; } catch (e) {} return h; }
function kvGet(key){
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(undefined);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: authHdr(k), cache: 'no-store' })
    .then(function(r){ return r && r.ok ? r.json() : undefined; }).then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return undefined; });
}
function kvPut(key, value){
  var k = s(lsGet('grayco_sb_key')); if (!k || !W.fetch) return Promise.resolve(false);
  return W.fetch(sbBase() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: Object.assign(authHdr(k), { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
var CONF = { items: obj(function(){ try { return JSON.parse(lsGet(CK) || '{}'); } catch (e) { return {}; } }()), at: 0, loading: null };
function merge(a, b){ var o = Object.assign({}, obj(a)); Object.keys(obj(b)).forEach(function(k){ var x = b[k], y = o[k]; if (x && typeof x === 'object' && (!y || s(x.at) >= s(y.at))) o[k] = x; }); return o; }
function pullConf(force){
  if (CONF.loading) return CONF.loading;
  if (!force && Date.now() - CONF.at < 60000) return Promise.resolve(CONF.items);
  CONF.at = Date.now();
  CONF.loading = kvGet(CK).then(function(v){ CONF.items = merge(CONF.items, obj(v).items); lsSet(CK, JSON.stringify(CONF.items)); CONF.loading = null; JOB.sig = ''; return CONF.items; }, function(){ CONF.loading = null; return CONF.items; });
  return CONF.loading;
}
function pushConf(key, rec){
  var o = {}; o[key] = rec; CONF.items = merge(CONF.items, o); lsSet(CK, JSON.stringify(CONF.items));
  return kvGet(CK).then(function(v){ CONF.items = merge(obj(v).items, CONF.items); lsSet(CK, JSON.stringify(CONF.items)); return kvPut(CK, { items: CONF.items, at: nowIso() }); });
}
var COSTY = /^(payment|mpo|cardpayment|income|bill|purchase)$/;
function amtOf(r){ return num(r.amt != null && r.amt !== '' ? r.amt : r.amount != null ? r.amount : r.total); }
function whoOf(r){ return s(r.sub || r.vendor || r.payee || r.merchant || r.from) || s(r.desc).slice(0, 40) || 'a cost'; }
/* filed to the job by the office (Match & approve) or by the CRM itself (a PO / job number, an approved rule …) */
function howFiled(r){
  if (r._matchConfirmed === true && s(r.matchedBy)) return 'the office matched it (' + s(r.matchedBy) + ')';
  if (r.splitGroup && s(r.splitBy)) return 'the office split it across jobs';
  var w = s(r.postedHow) || (r.autoFiledByPo ? 'by PO ' + s(r.autoFiledByPo) : '') || s(r.jobWhy) || s(r.linkedBy) || s(r.matchWhy);
  if (r.autoLinked === true || r.autoMatched === true || r.autoFiledByPo || /auto|finder|router|by po|\bpo\b|rule/i.test(w)) return 'the CRM filed it' + (w ? ' — ' + w : '');
  return '';
}
/* patch DASHODD: the same answers for many jobs, the lists read once */
function costsMany(pids){
  var X = { ex: Object.create(null), inv: Object.create(null), Q: [], dec: {} }, out = {}, put = function(m, r){ if (r) (m[s(r.pid)] = m[s(r.pid)] || []).push(r); };
  arr(crm().expenses).forEach(function(r){ put(X.ex, r); }); invoices().forEach(function(r){ put(X.inv, r); });
  try { X.Q = W._gcMatchOk && W._gcMatchOkUI && W._gcMatchOkUI.questions ? W._gcMatchOkUI.questions() : []; if (X.Q.length) { X.idx = W._gcMatchOk.index(projects()); X.usual = W._gcMatchOk.usualMap(crm().expenses, today()); } } catch (e) { warn(e); X.Q = []; }
  (Array.isArray(pids) ? pids : []).forEach(function(id){ out[s(id)] = costs(id, X); }); return out;
}
function costs(pid, X){
  var p = proj(pid); if (!p) return [];
  var since = Date.now() - 60 * 864e5, out = [], C = CONF.items;
  [['expenses', X ? arr(X.ex[s(pid)]) : arr(crm().expenses)], ['invs', X ? arr(X.inv[s(pid)]) : invoices()]].forEach(function(L){ L[1].forEach(function(r){
    if (s(r.pid) !== s(pid) || r.deleted || r.archived || /void|denied|rejected|cancel/i.test(s(r.status)) || !amtOf(r)) return;
    if (L[0] === 'invs' && !/^(sub|supplier)$/i.test(s(r.type))) return;
    if (L[0] === 'expenses' && (COSTY.test(low(r.type)) || amtOf(r) < 0)) return;
    var how = howFiled(r); if (!how) return;
    var t = Date.parse(s(r.matchedAt || r.postedAt || r.splitAt || r.updatedAt || r.createdAt || r.date)); if (isFinite(t) && t < since) return;
    var key = L[0] + ':' + s(r.id); if (C[key] && s(C[key].pid) === s(pid)) return;
    out.push({ key: key, kind: 'filed', list: L[0], rid: s(r.id), vendor: whoOf(r), amount: amtOf(r), date: day(r.date || r.recvDate || r.createdAt), memo: s(r.desc || r.description || r.memo).slice(0, 140), how: how });
  }); });
  /* the open Match & approve questions that point at this job (its likely jobs) */
  try {
    var MO = W._gcMatchOk, Q = X ? X.Q : W._gcMatchOkUI && W._gcMatchOkUI.questions ? W._gcMatchOkUI.questions() : [];
    if (MO && Q.length) {
      var idx = X ? X.idx : MO.index(projects()), usual = X ? X.usual : MO.usualMap(crm().expenses, today());
      Q.forEach(function(it){
        if (!it || it.owner || it.skipped) return;
        var d = X && X.dec[s(it.id)] || MO.decide({ vendor: it.vendor, memo: it.memo, desc: it.title, address: it.address, po: it.po, text: [it.address, it.memo, it.klass].join(' \n ') }, { idx: idx, usual: usual }); if (X) X.dec[s(it.id)] = d;
        var hit = d.auto && s(d.pid) === s(pid) ? { why: d.why } : arr(d.cands).filter(function(c){ return s(c.pid) === s(pid); })[0];
        if (!hit) return;
        var key = 'q:' + s(it.id); if (C[key] && s(C[key].pid) === s(pid)) return;
        out.push({ key: key, kind: 'waiting', vendor: s(it.vendor) || 'a cost', amount: num(it.amount), date: s(it.date), memo: s(it.memo).slice(0, 140), how: 'waiting on the office — ' + (s(hit.why) || 'it may be this job') });
      });
    }
  } catch (e) { warn(e); }
  return out.sort(function(a, b){ return s(b.date).localeCompare(s(a.date)); }).slice(0, 30);
}
/* ✓ Right job / Not mine (+ a note → the office) — the job's PM (an Owner / the office may answer too) */
function confirm(pid, key, ok, note){
  var p = proj(pid); if (!p || vas()) return Promise.resolve({ ok: false, error: 'The job is not on this computer.' });
  if (!(iAmPmOf(p) || iAmOwner() || iAmOffice() || iAmAdmin())) return Promise.resolve({ ok: false, error: 'The job’s PM confirms its costs.' });
  var it = costs(pid).filter(function(x){ return x.key === key; })[0]; if (!it) return Promise.resolve({ ok: false, error: 'That cost is not waiting any more.' });
  note = s(note).slice(0, 500);
  if (!ok && !note) return Promise.resolve({ ok: false, needNote: true, error: 'Write a short note for the office (which job, or why it is not this one).' });
  var at = nowIso(), rec = { k: key, pid: s(pid), ok: ok ? 'right' : 'notmine', by: myName(), byEmail: authEmail(), at: at, note: note, vendor: it.vendor, amount: it.amount, kind: it.kind };
  /* the office hears it in the CRM: "not mine" always; a confirmed question too (she can approve it in Match & approve) */
  if (!ok || it.kind === 'waiting') {
    var off = office(), l = list(), id = 'CCONF_' + key.replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 80) + '_' + s(pid);
    var lab = (ok ? 'PM confirms ' + it.vendor + ' ' + usd(it.amount) + ' is on ' + jobName(p) + ' — approve it in Match & approve' : 'PM says not their job: ' + it.vendor + ' ' + usd(it.amount) + ' on ' + jobName(p) + ' — ' + note).slice(0, 220);
    var t = l.filter(function(x){ return s(x.id) === id; })[0];
    if (!t) { t = { id: id, kind: 'given', costConfirm: true, addedBy: myName(), addedByEmail: authEmail(), personal: false, shared: false, self: false, prio: ok ? 'med' : 'high', pid: s(pid) }; l.push(t); }
    Object.assign(t, { label: lab, givenNote: ok ? 'the PM checked it' : note, note: '', done: false, deleted: false, seenAt: '', addedAt: at, updatedAt: at, due: today(), assignees: off.keys.slice(0, 12), assignee: off.name, linkName: jobName(p), costKey: key });
    save(l);
  }
  JOB.sig = '';
  return pushConf(key, rec).then(function(){ return { ok: true, rec: rec }; }, function(){ return { ok: true, rec: rec, cloud: false }; });
}

/* ═══ the desktop job page: under the money tiles ═══ */
var HINT = 'expected margin ↓';
function wrapTiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function' || f.__or) return;
  var w = function(j, kt, ue, u, canSee){
    var t = f.apply(this, arguments);
    try { if (canSee && j && j.id && Array.isArray(t)) { JOB.pid = s(j.id); var e = num(j.expectedMargin); t.push({ l: 'Expected margin', v: e > 0 ? e + '%' : 'Not set', h: HINT }); } } catch (e) { warn(e); }
    return t;
  };
  w.__or = true; W._gcJobMoneyTiles = w;
}
var JOB = { pid: '', sig: '', open: {} };
function grid(){
  var hs = D.querySelectorAll('[data-gc-tile-hint]');
  for (var i = 0; i < hs.length; i++) { var h = hs[i], tile = h.parentElement; if (h.textContent === HINT && tile && tile.firstElementChild && tile.firstElementChild.textContent === 'Expected margin') return tile.parentElement; }
  return null;
}
var CSS = '#gc-ownrules-job{background:#fff;color:#1f2937;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:0 0 12px;font:13px/1.4 inherit;font-family:inherit;box-sizing:border-box;max-width:100%}'
  + '#gc-ownrules-job .or-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:2px 0}'
  + '#gc-ownrules-job .or-badge{display:inline-block;padding:3px 9px;border-radius:999px;font-weight:800;font-size:12px}'
  + '#gc-ownrules-job .or-bad{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}#gc-ownrules-job .or-ok{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}#gc-ownrules-job .or-mut{color:#6b7280;font-size:12px}'
  + '#gc-ownrules-job input[type=number],#gc-ownrules-job input[type=text]{border:1px solid #d1d5db;border-radius:7px;padding:5px 8px;font:inherit;background:#fff;color:#111827}'
  + '#gc-ownrules-job button{border:1px solid #d1d5db;background:#f9fafb;color:#111827;border-radius:7px;padding:5px 10px;font:700 12px/1.2 inherit;font-family:inherit;cursor:pointer;min-height:30px}'
  + '#gc-ownrules-job button.or-pri{background:#16a34a;border-color:#16a34a;color:#fff}'
  + '#gc-ownrules-job .or-cost{border-top:1px solid #f3f4f6;padding:6px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}#gc-ownrules-job .or-cost .or-t{flex:1;min-width:180px;overflow-wrap:anywhere}'
  + '#gc-ownrules-job h4{margin:8px 0 2px;font-size:13px;color:#111827}';
function css(){ if (D.getElementById('gc-ownrules-css')) return; var st = D.createElement('style'); st.id = 'gc-ownrules-css'; st.textContent = CSS; D.head.appendChild(st); }
function cardHtml(p){
  var m = marginNow(p), L = line(p), al = openAlert(p.id), can = canSetExpected(p), e = num(p.expectedMargin), mine = iAmPmOf(p), h = '';
  var under = m && m.pct < L.pct;
  h += '<div class="or-row" data-or="margin">' + (m ? '<span class="or-badge ' + (under ? 'or-bad' : 'or-ok') + '" data-or-badge="' + (under ? 'under' : 'ok') + '">' + (under ? '⚠ ' : '') + 'Margin ' + m.pct + '% ' + (m.which === 'projected' ? 'projected' : 'actual') + (under ? ' — under ' + esc(L.label) : '') + '</span>' : '<span class="or-mut">Margin: not checked yet (no contract or no costs)</span>')
    + '<span class="or-mut">Line: ' + L.pct + '%' + (L.why === 'expected' ? ' (this job’s expected margin)' : L.why === 'insurance' ? ' (insurance job)' : '') + (al ? ' · alert open for ' + esc(al.assignee || 'the PM and the office') : '') + '</span></div>';
  h += '<div class="or-row" data-or="expected"><label for="or-exp" style="font-weight:700">Expected margin %</label>'
    + (can ? '<input type="number" id="or-exp" min="1" max="99" step="0.5" style="width:84px" value="' + (e > 0 ? esc(e) : '') + '" placeholder="' + (insJob(p) ? 30 : 20) + '"><button type="button" class="or-pri" data-or-a="exp">Save</button>'
      : '<b>' + (e > 0 ? esc(e) + '%' : 'not set') + '</b>')
    + '<span class="or-mut">Set it when a job is bid at a lower margin (e.g. a commercial job at 18%) — the alert then waits for that number.</span><span class="or-mut" data-or-msg></span></div>';
  if (mine) {
    var C = costs(p.id);
    h += '<h4>Costs to confirm (' + C.length + ')</h4>' + (C.length ? C.map(function(c){
      var open = JOB.open[c.key];
      return '<div class="or-cost" data-or-key="' + esc(c.key) + '"><span class="or-t"><b>' + esc(c.vendor) + '</b> ' + usd(c.amount) + (c.date ? ' · ' + esc(c.date) : '') + (c.memo ? ' · ' + esc(c.memo) : '') + '<br><span class="or-mut">' + esc(c.how) + '</span></span>'
        + (open ? '<input type="text" data-or-note placeholder="Note for the office (which job, or why)" maxlength="500" style="min-width:200px;flex:1"><button type="button" data-or-a="send">Send to the office</button><button type="button" data-or-a="cancel">Cancel</button>'
          : '<button type="button" class="or-pri" data-or-a="ok">✓ Right job</button><button type="button" data-or-a="no">Not mine</button>') + '</div>';
    }).join('') : '<div class="or-mut">Nothing to confirm — every cost the office or the CRM put on this job is checked.</div>');
  }
  return h;
}
function paintJob(){
  wrapTiles();
  var g = grid(), el = D.getElementById('gc-ownrules-job');
  if (!g || !JOB.pid || vas()) { if (el && !g) el.remove(); return; }
  var p = proj(JOB.pid); if (!p) return;
  /* JOBTOP3: this desk card goes into Job tools (#gc-job-widgets), never between the summary strip and the tab bar */
  var back = null; Array.prototype.forEach.call(D.querySelectorAll('main button'), function(b){ if (!back && /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) back = b; }); var jbox = back && typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null;
  if (jbox && el && el.parentNode !== jbox) jbox.appendChild(el);
  if (!el || (jbox ? el.parentNode !== jbox : el.previousElementSibling !== g)) {
    if (el) el.remove(); css();
    el = D.createElement('div'); el.id = 'gc-ownrules-job'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Margin and costs to confirm');
    if (jbox) jbox.appendChild(el); else g.parentNode.insertBefore(el, g.nextSibling); el.addEventListener('click', onClick); JOB.sig = '';
  }
  if (el.contains(D.activeElement) && D.activeElement && /INPUT/.test(D.activeElement.tagName)) return;   /* never under a person's typing */
  var h = cardHtml(p), k = s(p.id) + '|' + h;
  if (JOB.sig === k && el.getAttribute('data-pid') === s(p.id)) return;
  JOB.sig = k; el.setAttribute('data-pid', s(p.id)); el.innerHTML = h;
}
function msg(t, bad){ var m = D.querySelector('#gc-ownrules-job [data-or-msg]'); if (m) { m.textContent = t; m.style.color = bad ? '#b91c1c' : '#166534'; } }
function onClick(e){
  var b = e.target.closest && e.target.closest('[data-or-a]'); if (!b) return;
  var el = D.getElementById('gc-ownrules-job'), pid = el && el.getAttribute('data-pid'), a = b.getAttribute('data-or-a'), row = b.closest('[data-or-key]'), key = row && row.getAttribute('data-or-key');
  if (a === 'exp') { var v = (el.querySelector('#or-exp') || {}).value; b.disabled = true; setExpected(pid, v).then(function(r){ b.disabled = false; JOB.sig = ''; if (r.ok) { if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); paintJob(); } msg(r.ok ? (r.expectedMargin ? 'Saved — the alert line is ' + r.expectedMargin + '% now.' : 'Cleared — the standard line again.') : r.error, !r.ok); }); return; }
  if (a === 'ok') { confirm(pid, key, true).then(function(r){ JOB.sig = ''; paintJob(); if (r && !r.ok) msg(r.error, true); }); return; }
  if (a === 'no') { JOB.open[key] = 1; JOB.sig = ''; paintJob(); var n = row && D.querySelector('#gc-ownrules-job [data-or-key="' + key.replace(/"/g, '') + '"] [data-or-note]'); if (n) n.focus(); return; }
  if (a === 'cancel') { delete JOB.open[key]; JOB.sig = ''; if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); paintJob(); return; }
  if (a === 'send') { var nt = row.querySelector('[data-or-note]'); confirm(pid, key, false, nt && nt.value).then(function(r){ if (!r.ok) { if (nt) { nt.placeholder = r.error; nt.style.borderColor = '#b91c1c'; nt.focus(); } return; } delete JOB.open[key]; JOB.sig = ''; if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); paintJob(); }); }
}

/* ── the loop ── */
SI(function(){ try { if (!D.hidden) paintJob(); } catch (e) { warn(e); } }, 1500);
SI(function(){ try { if (!D.hidden) { fyiSweep(); sweep(false); } } catch (e) { warn(e); } }, 60000);
ST(function(){ try { fyiSweep(); sweep(false); } catch (e) { warn(e); } }, 15000);
SI(function(){ if (!D.hidden && JOB.pid && D.getElementById('gc-ownrules-job')) pullConf(false); }, 30000);
ST(function(){ pullConf(true); }, 5000);

W._gcAssignNudge = nudge;
W._gcOwnRules = { sweep: function(){ return sweep(true); }, checkJob: function(pid){ var p = proj(pid); return p ? checkJob(p) : null; }, marginNow: function(pid){ return marginNow(proj(pid)); }, line: function(pid){ return line(proj(pid)); },
  setExpected: setExpected, costs: function(pid){ return costs(pid); }, costsMany: costsMany, confirm: confirm, nudge: nudge, fyiSweep: fyiSweep, friday: friday, needsOwner: needsOwner, openAlert: openAlert, pullConf: pullConf, paint: function(){ JOB.sig = ''; paintJob(); },
  canSetExpected: function(pid){ return canSetExpected(proj(pid)); }, isCoKind: R.isCoKind, state: function(){ return { job: JOB.pid, last: SW.last, conf: Object.keys(CONF.items).length }; } };
try { console.log('[GC] patch OWNRULES: change orders to the PM / office, office lead nudge, margin alerts, costs to confirm — _gcOwnRules'); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
</script>
