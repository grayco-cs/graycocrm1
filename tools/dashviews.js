<script id="gc-patch-dashviews">
/* patch DASHVIEWS (owner 12/9): the Dashboard's views, as tabs under the money boxes. No popups. CASH BASIS by year: income in the
   year it was RECEIVED (payment date), costs on the RECEIPT date; a job running over two years shows in each year with only that
   year's money. Every number opens the list behind it (in the page, under the numbers); a list's count and total are the number's.
   Gated by ROLE, never by a name:
     Owners (+ executive): This year · Year vs year · Active jobs · Pipeline · Finished
     Owners only (not executive / office / PMs): Cash coming in · Insurance · Change orders · Retainage · Lead sources · Crew load
     PMs (their own jobs — the job's PM): My active jobs · Estimating · Finished · My year
     Office: Owed to us · Bills to pay · Costs to confirm
   A phone gets one compact tab (the first of the person's).
   patch DASHODD (owner 12/28: "shouldn't we have different filters in this dashboard, we used to"): the place of the tabs is part of the
   Dashboard itself and they are drawn with it. Before, only a background timer drew them; with many jobs, a moving mouse or an open form
   that timer was put off again and again, so the five boxes stood there without the tabs. One year picker, at the top right of the page.
   A number that cannot be worked out says so; the tab row and the other numbers stay.
   Reads the lists the page already holds (window._crm) and window._gcDashMoney (patch CONTOTAL); writes nothing.
   API: window._gcDashViews = { role, tabs, compute, paint, at, state } */
(function(){
'use strict';
if (window.__GC_DASHVIEWS__) return; window.__GC_DASHVIEWS__ = true;
var W = window, D = document;
function s(v){ if (v == null || v !== v) return ''; if (typeof v === 'object') v = plain(v); return String(v).trim(); }
function plain(v){ try { if (v instanceof Date) return isFinite(v.getTime()) ? v.toISOString() : ''; if (Array.isArray(v)) return v.filter(function(x){ return x != null && typeof x !== 'object'; }).join(', '); var x = v.name || v.label || v.title || v.email || v.id; return x == null || typeof x === 'object' ? '' : x; } catch (e) { return ''; } }   /* a record where a word is expected: its name */
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function DM(){ return W._gcDashMoney || null; }
function num(v){ if (v && typeof v === 'object') return 0; var M = DM(); if (M) return M.num(v); var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function day(v){ if (v && typeof v === 'object') v = s(v); var M = DM(); return M ? M.day(v) : (/^\d{4}-\d\d-\d\d/.test(s(v)) ? s(v).slice(0, 10) : ''); }
function r2(x){ return Math.round(x * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(x){ var n = Math.round(num(x) * 100) / 100, neg = n < 0; n = Math.abs(n); return (neg ? '−$' : '$') + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function pct(x){ return x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10) + '%'; }
function iso(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today(){ return W.__GC_DV_TODAY__ || iso(new Date()); }
function thisYear(){ return +today().slice(0, 4); }
function addDays(ds, n){ var d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC] DASHVIEWS', e); } catch (x) {} }
/* one look at the data: kept while this piece of code runs (the lists cannot change meanwhile) */
var RUN = { on: 0 };
function run(){ var P = crm().projects; if (RUN.on && RUN.p === P) return RUN; var me = RUN = { on: 1, p: P, name: null }; try { Promise.resolve().then(function(){ me.on = 0; }); } catch (e) { me.on = 0; } return me; }
function authEmail(){ try { var A = W.__GC_AUTH__, e = A && A.email && A.email(); return low(e); } catch (e) { return ''; } }
function meUser(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u && (u.name || u.email)) return u; } } catch (e) {} var e = authEmail(); return arr(crm().users).filter(function(u){ return u && low(u.email) === e; })[0] || null; }

/* ── who is looking (by role) ── */
function isExec(u){ try { return low(u && u.adminTier) === 'executive' || !!(W._gcIsExecEmail && W._gcIsExecEmail((u && u.email) || authEmail())); } catch (e) { return false; } }
function isOwner(u){
  try { if (W._gcSetupTo && W._gcSetupTo.iAmOwner) return !!W._gcSetupTo.iAmOwner(); } catch (e) {}
  if (!u || isExec(u) || /^office@/.test(low(u.email))) return false;
  return /^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner';
}
function isOffice(u){
  try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {}
  return authEmail() === 'office@grayco-cs.com' || (!!u && (/^office/.test(low(u.role)) || /office manager/.test(low(u.title || u.jobTitle))));
}
function role(){
  if (W.__GC_DV_ROLE__) return W.__GC_DV_ROLE__;
  var u = meUser();
  try { if ((W._gcNoCustMoney && W._gcNoCustMoney()) || (W._gcIsMM && W._gcIsMM())) return ''; } catch (e) {}   /* NOMONEYDASH: an APM, a superintendent, marketing: never drawn */
  try { if (W._gcDashScope && W._gcDashScope.kind() === 'staff') return u ? 'pm' : ''; } catch (e) {}   /* DASHSCOPE: staff → their own jobs */
  if (isExec(u)) return 'exec';
  if (isOwner(u)) return 'owner';
  if (isOffice(u)) return 'office';
  return u ? 'pm' : '';
}
var OWNER_TABS = [['year', 'This year'], ['yoy', 'Year vs year'], ['active', 'Active jobs'], ['pipe', 'Pipeline'], ['done', 'Finished']];
var OWNER_ONLY = [['cash', 'Cash coming in'], ['ins', 'Insurance'], ['cos', 'Change orders'], ['ret', 'Retainage'], ['leads', 'Lead sources'], ['crew', 'Crew load']];
var PM_TABS = [['myactive', 'My active jobs'], ['myest', 'Estimating'], ['mydone', 'Finished'], ['myyear', 'My year']];
var OFFICE_TABS = [['aging', 'Owed to us'], ['bills', 'Bills to pay'], ['confirm', 'Costs to confirm'], ['year', 'This year']];   /* patch FIVENUM: + the year, which stood in the old tiles (the office sees spent and profit, owner 12/9) */
function phone(){ return (W.innerWidth || 1200) <= 640; }
function tabs(r, ph){
  r = r || role();
  var t = r === 'owner' ? OWNER_TABS.concat(OWNER_ONLY) : r === 'exec' ? OWNER_TABS.slice() : r === 'office' ? OFFICE_TABS.slice() : r === 'pm' ? PM_TABS.slice() : [];
  return (ph == null ? phone() : ph) ? t.slice(0, 1) : t;
}

/* ── the data in view ── */
function jobsAll(){
  var L = arr(crm().projects).filter(function(p){ return p && p.id && p.deleted !== true && !/^QB_/.test(s(p.id)); });
  try { if (W._gcCoOwnJobs) L = W._gcCoOwnJobs(L); } catch (e) {}
  return L;
}
function invsAll(){
  var a = arr(crm().invs); if (!a.length) a = arr(crm().invoices);
  try { if (W._gcCo && W._gcCo.filter() !== 'all') a = a.filter(function(i){ return W._gcCo.pass(i, 'inv'); }); } catch (e) {}
  return a;
}
function costPid(e){ var M = DM(); if (M && M.costPid) return M.costPid(e); var p = e && e.pid; if (p && typeof p === 'object' && p.job) return s(p.job.id); return p === '__overhead__' ? '' : s(p); }
function costAmt(e){ var M = DM(); if (M && M.costAmt) return M.costAmt(e); var a = num(e.amt != null ? e.amt : e.amount); if (a < 0 && e.__reg && !/refund|credit|return|rebate/i.test(s(e.category) + ' ' + s(e.desc))) a = -a; return a; }
function costOn(e){ var M = DM(); if (M && M.costOn) return M.costOn(e); return day(e.date) || day(e.recvDate) || today(); }
function costRows(all){
  var r = null, M = DM();
  try { if (!all && M && M.jobCostRows) r = M.jobCostRows(); else if (W._gcSpendRows) r = W._gcSpendRows(all ? {} : { jobsOnly: true }); } catch (e) {}
  if (!r) r = arr(crm().expenses).filter(function(e){ return e && (all || costPid(e)) && !/denied/i.test(s(e.status)); });
  return r;
}
function mine(p, u){
  if (!u) return false;
  try { if (W._gcDashOwnJob) return !!W._gcDashOwnJob(p, u); } catch (e) {}   /* DASHSCOPE: PM, APM or estimator */
  try { if (W._gcSamePM) return !!W._gcSamePM(p.pm, u, p); } catch (e) {}
  var pm = low(p.pm || p.projectManager); return !!pm && (pm === low(u.name) || pm === low(u.email));
}
/* each part is read when a number needs it, once; a part that cannot be read stops only the numbers that need it */
function lazy(S, k, f){ var st = 0, v, er; Object.defineProperty(S, k, { get: function(){ if (!st) { var t0 = Date.now(); try { v = f(); st = 1; } catch (e) { er = e; st = 2; } S.cost += Date.now() - t0; } if (st === 2) throw er; return v; } }); }
function refs(){ var c = crm(); return [c.projects, c.invs, c.invoices, c.expenses, c.changeOrders, c.cos, c.users, c.leads, c.schedule]; }
function same(a, b){ return !!a && !!b && a.length === b.length && a.every(function(x, i){ return x === b[i]; }); }
function life(ms){ return ms < 25 ? 0 : Math.min(30000, ms * 40); }   /* what took long to work out is kept a while, as long as the lists are the same ones */
var SC = null;
function scope(r){
  var co = false, f = ''; try { f = W._gcCo ? W._gcCo.filter() : 'all'; co = !!W._gcCo && f !== 'all'; } catch (e) {}
  var key = refs().concat([r, f, authEmail(), today()]);
  if (SC && same(SC.key, key) && Date.now() - SC.at < life(SC.S.cost)) return SC.S;
  var all = r === 'owner' || r === 'exec' || r === 'office', S = { role: r, all: all, co: co, cost: 0, me: meUser() };
  lazy(S, 'jobs', function(){ var J = jobsAll(); return all ? J : J.filter(function(p){ return mine(p, S.me); }); });
  lazy(S, 'ids', function(){ var ids = {}; S.jobs.forEach(function(p){ ids[s(p.id)] = 1; }); return ids; });
  lazy(S, 'invs', invsAll);
  lazy(S, 'client', function(){ var M = DM(), ci = M ? M.clientInvoices(S.invs) : S.invs.filter(function(i){ return i && i.type === 'client'; }); return all ? ci : ci.filter(function(i){ return S.ids[s(i.pid)]; }); });
  lazy(S, 'costs', function(){ return costRows(false).filter(function(e){ return (all && !co) || S.ids[costPid(e)]; }); });
  lazy(S, 'spent', function(){ return S.costs.map(function(e){ var on = costOn(e), pid = costPid(e); return { a: jobName(pid) || 'Job', b: (s(e.vendor || e.payee || e.desc) || 'Cost') + ' · ' + (on || 'no date'), amt: r2(costAmt(e)), pid: pid, on: on || today() }; }); });
  lazy(S, 'billed', function(){ return S.client.map(function(i){ var on = invOn(i); return { a: invLabel(i), b: 'Invoice ' + invNo(i) + ' · dated ' + (on || 'no date'), amt: r2(num(i.amt != null ? i.amt : i.amount)), pid: i.pid, on: on }; }); });
  lazy(S, 'collected', function(){ var o = []; S.client.forEach(function(i){ var a = null; paid(i).forEach(function(q){ if (a == null) a = invLabel(i); o.push({ a: a, b: 'Invoice ' + invNo(i) + ' · received ' + q.on, amt: r2(q.amount), pid: i.pid, on: q.on }); }); }); return o; });
  ['spent', 'billed', 'collected'].forEach(function(k){ lazy(S, k + 'By', function(){ var m = Object.create(null); S[k].forEach(function(x){ var id = s(x.pid); (m[id] = m[id] || []).push(x); }); return m; }); });
  lazy(S, 'money', function(){ return jobMoney(S); });
  SC = { key: key, at: Date.now(), S: S }; return S;
}
function byYear(L, y){ y = String(y); return L.filter(function(x){ return x.on.slice(0, 4) === y; }); }
function jobName(pid){
  var U = run(), m = U.name; if (!m) { m = U.name = Object.create(null); arr(U.p).forEach(function(p){ if (!p) return; var k = s(p.id); if (!(k in m)) m[k] = s(p.name) || s(p.address) || s(p.client) || 'Job'; }); }
  return m[s(pid)] || '';
}
function invLabel(i){ return jobName(i.pid) || s(i.client || i.project) || 'Invoice'; }
function invNo(i){ return s(i.invNum || i.qbNum || i.num || i.id); }
function paid(i){ var M = DM(); return M ? M.paidOf(i) : []; }
function invOn(i){ var M = DM(); return M ? M.invOn(i) : (day(i.date) || day(i.recvDate)); }
function balance(i){ var _mf = (window.GCOneSrc&&window.GCOneSrc.inv&&window.GCOneSrc.inv.got?window.GCOneSrc.inv:null); if (_mf) return Math.max(0, _mf.balance(i));   /* patch MONEYFLOW: a refund on a paid invoice is not money owed */
  var b = num(i.amt != null ? i.amt : i.amount) - paid(i).reduce(function(t, q){ return t + q.amount; }, 0); return low(i.status) === 'paid' && !(num(i.amountPaid) > 0) ? 0 : r2(Math.max(0, b)); }
function line(p){
  var e = num(p && p.expectedMargin);
  if (e > 0 && e < 100) return { pct: e, why: 'expected' };
  var ins = p && (p.isInsurance === true || /insur/i.test(s(p.type) + ' ' + s(p.sector)));
  return ins ? { pct: 30, why: 'insurance' } : { pct: 20, why: 'standard' };
}
function status(p){ return low(p && p.status); }
var PIPE = /^(bidding|bid|estimating|estimate|negotiating)$/;
var DONE = /^(completed?|closed|done|finished)$/;
function doneOn(p){ return day(p.completionDate) || day(p.completedAt) || (DONE.test(status(p)) ? day(p.statusChangedAt) : ''); }

/* ── lists: every number is one of these ── */
function Lists(){ this.m = {}; }
Lists.prototype.add = function(key, title, rows){ var o = this.m[key] = { title: title, rows: [] }; try { o.rows = arr(typeof rows === 'function' ? rows() : rows); } catch (e) { o.bad = true; warn(e); } return key; };   /* a list that cannot be read is marked: its number is left out, never shown as $0.00 */
Lists.prototype.need = function(key){ var l = this.m[key]; if (!l || l.bad) throw new Error('no list ' + key); return l.rows; };
Lists.prototype.total = function(key){ return this.m[key] && this.m[key].bad ? null : r2(arr(this.m[key] && this.m[key].rows).reduce(function(t, r){ return t + num(r.amt); }, 0)); };
Lists.prototype.count = function(key){ return arr(this.m[key] && this.m[key].rows).length; };

function collectedRows(S, y){ return byYear(S.collected, y); }
function spentRows(S, y, pid){ var L = pid == null ? S.spent : S.spentBy[s(pid)] || []; return y == null ? L.slice() : byYear(L, y); }
function billedRows(S, y, pid){ var L = pid == null ? S.billed : S.billedBy[s(pid)] || []; return y == null ? L.slice() : L.filter(function(x){ return !x.on || x.on.slice(0, 4) === String(y); }); }
function owedRows(S, asOf){
  var o = []; S.client.forEach(function(i){ var d = invOn(i); if (d && d > asOf) return; var left = balance(i); if (!(left > 0.005)) return; var due = day(i.dueDate || i.due);
    o.push({ a: invLabel(i), b: 'Invoice ' + invNo(i) + ' · dated ' + (d || 'no date') + (due ? ' · due ' + due : ''), amt: left, pid: i.pid, on: d, due: due }); });
  return o;
}
function signedRows(S, y){ var M = DM(); return M ? M.contractedRows(S.jobs, y).map(function(r){ return { a: jobName(r.id) || 'Job', b: (r.kind === 'contract' ? 'Contract signed ' : 'Change order approved ') + r.on + (r.from && r.from !== 'signed' ? ' (no signed date: ' + r.from + ' date)' : ''), amt: r2(r.amount), pid: r.id }; }) : []; }
function backlogRows(S, y){ var M = DM(); return M ? M.backlogRows(S.jobs, y, S.invs).map(function(r){ return { a: jobName(r.id) || 'Job', b: 'Contract ' + money(r.contract) + (r.changeOrders ? ' + change orders ' + money(r.changeOrders) : '') + ' − billed ' + money(r.billed), amt: r.left, pid: r.id }; }) : []; }

/* per-job money, all time */
function jobMoney(S){
  var M = DM(), out = {};
  S.jobs.forEach(function(p){ out[p.id] = { contract: M ? M.value(p) : num(p.contract), co: 0, billed: 0, collected: 0, spent: 0 }; });
  if (M) M.approvedCOs(S.jobs).forEach(function(c){ if (out[c.pid]) out[c.pid].co += M.coAmt(c); });
  S.client.forEach(function(i){ var o = out[i.pid]; if (!o) return; o.billed += num(i.amt != null ? i.amt : i.amount); paid(i).forEach(function(q){ o.collected += q.amount; }); });
  S.costs.forEach(function(e){ var o = out[costPid(e)]; if (o) o.spent += costAmt(e); });
  Object.keys(out).forEach(function(k){ var o = out[k]; o.rev = r2(o.contract + o.co); ['co', 'billed', 'collected', 'spent'].forEach(function(f){ o[f] = r2(o[f]); }); });
  return out;
}
function marginOf(p, m){
  try { if (W._gcOwnRules && W._gcOwnRules.marginNow) { var r = W._gcOwnRules.marginNow(p.id); if (r && isFinite(r.pct)) return r.pct; } } catch (e) {}
  return m.rev > 0 && m.spent > 0 ? r2((m.rev - m.spent) / m.rev * 100) : null;
}
function openJobs(S, y){
  var M = DM(), end = y + '-12-31';
  return S.jobs.filter(function(p){
    if (!(M ? M.counts(p) : /^(active|approved|on_hold)$/.test(status(p)))) return false;
    var sd = M ? M.signedOn(p).date : ''; if (sd && sd > end) return false;
    return !DONE.test(status(p));
  });
}
/* the job page's margin for many jobs: its records sorted by job once, not searched through for every job */
function byJob(){
  var c = crm(), M = {}, put = function(l){ var m = Object.create(null); arr(l).forEach(function(x){ if (!x) return; var a = {}; [x.pid, x.jobId, x.projectId].forEach(function(k){ k = String(k == null ? '' : k).trim(); if (k && !a[k]) { a[k] = 1; (m[k] = m[k] || []).push(x); } }); }); return m; };
  M.i = put(c.invoices || c.invs); M.c = put(c.changeOrders || c.cos); M.e = put(c.expenses);
  return function(id){ return { invoices: M.i[id] || [], changeOrders: M.c[id] || [], expenses: M.e[id] || [] }; };
}
function together(f){ var F = W._gcFpMoney; if (!F || F.by) return f(); try { F.by = byJob(); } catch (e) { F.by = null; } try { return f(); } finally { F.by = null; } }
function jobTable(L, S, jobs, y, withNext){ return together(function(){ return jobTable1(L, S, jobs, y, withNext); }); }
function jobTable1(L, S, jobs, y, withNext){
  var JM = S.money, rows = [];
  jobs.forEach(function(p){
    var m = JM[p.id] || { rev: 0, billed: 0, collected: 0, spent: 0 }, mg = marginOf(p, m), ln = line(p), low_ = mg != null && mg < ln.pct;
    var kb = L.add('job:' + p.id + ':billed', jobName(p.id) + ' — billed (all invoices)', billedRows(S, null, p.id));
    var kc = L.add('job:' + p.id + ':collected', jobName(p.id) + ' — collected', collectedAll(S, p.id));
    var ks = L.add('job:' + p.id + ':spent', jobName(p.id) + ' — spent', spentRows(S, null, p.id));
    rows.push({ p: p, m: m, margin: mg, line: ln, low: low_, gap: r2(m.spent - m.billed), keys: { billed: kb, collected: kc, spent: ks }, next: withNext ? nextStep(p) : '' });
  });
  return rows;
}
function collectedAll(S, pid){ return (S.collectedBy[s(pid)] || []).slice(); }
function nextStep(p){
  var t = today(), n = arr(crm().schedule).filter(function(x){ return x && s(x.pid || x.projectId) === s(p.id) && day(x.date) >= t; }).sort(function(a, b){ return day(a.date) < day(b.date) ? -1 : 1; })[0];
  if (n) return day(n.date) + ' · ' + s(n.title || n.task || n.desc || 'scheduled');
  return s(p.nextStep) || s(p.jobStage) || '—';
}
function pipeRows(S, pred){ return S.jobs.filter(function(p){ return PIPE.test(status(p)) && (!pred || pred(p)); }).map(function(p){ var v = num(p.estValue) || num(p.contract); return { a: jobName(p.id), b: (status(p) === 'estimating' || status(p) === 'estimate' ? 'Estimating' : 'Bidding') + (day(p.bidDue) ? ' · bid due ' + day(p.bidDue) : '') + ' · Est. (not a contract)', amt: r2(v), pid: p.id, due: day(p.bidDue) }; }); }
function lostRows(S, y){ return S.jobs.filter(function(p){ return /^lost$/.test(status(p)) && s(day(p.statusChangedAt) || day(p.updatedAt)).slice(0, 4) === String(y); }).map(function(p){ return { a: jobName(p.id), b: 'Lost ' + (day(p.statusChangedAt) || day(p.updatedAt)), amt: r2(num(p.estValue) || num(p.contract)), pid: p.id }; }); }
function finishedRows(S, y){
  var JM = S.money;
  return S.jobs.filter(function(p){ return DONE.test(status(p)) && doneOn(p).slice(0, 4) === String(y); }).map(function(p){
    var m = JM[p.id], rev = m.billed > 0 ? m.billed : m.rev, mg = rev > 0 ? r2((rev - m.spent) / rev * 100) : null, ln = line(p);
    return { a: jobName(p.id), b: 'Finished ' + doneOn(p) + ' · final margin ' + pct(mg) + ' vs ' + ln.pct + '% expected', amt: r2(rev), pid: p.id, margin: mg, line: ln.pct, spent: m.spent };
  });
}

/* ── one tab's numbers ── */
function card(L, key, label, opt){ opt = opt || {}; return { key: key, label: label, value: opt.value != null ? opt.value : L.total(key), count: L.count(key), fmt: opt.fmt || 'money', tone: opt.tone || '', note: opt.note || '', bad: !!(L.m[key] && L.m[key].bad) || opt.bad === true }; }
var NOW_TABS = /^(cash|ins|cos|ret|crew|bills|confirm)$/;
function compute(tab, y, r){
  r = r || role(); y = +y || thisYear();
  var out = work(tab, y, r); if (out.denied) return out;
  var miss = arr(out.miss); arr(out.cards).forEach(function(c){ if (c.bad) miss.push(c.label); });
  arr(out.table).forEach(function(t){ if (t.cells.some(function(c){ return c.value == null; })) miss.push(t.label); });
  arr(out.months).forEach(function(m){ if (m.c.value == null || m.p.value == null) miss.push('Collected, month by month'); if (m.s && m.s.value == null && !out.noSpent) miss.push('Spent, month by month'); });
  arr(out.sources).forEach(function(x){ if (x.coll.bad || x.won.bad || x.spend.bad || x.leads.bad) miss.push(x.name); });
  out.miss = miss.filter(function(x, i){ return miss.indexOf(x) === i; });
  return out;
}
/* records in view with an amount or a date nobody can read (typed in another way): said in one line, with the list */
function amtOdd(v){ return v != null && v !== '' && !(typeof v === 'number' && isFinite(v)) && !/^-?\(?\$?\s*-?[\d,]*\.?\d+\)?$/.test(String(typeof v === 'object' ? '?' : v).trim()); }
function dayOdd(a, b2){ if (typeof a === 'string' && /^\d{4}-\d\d-\d\d/.test(a)) return false; return !day(a) && !day(b2) && !!(s(a) || s(b2) || (a && typeof a === 'object')); }
var DEAD = /^(draft|void|voided|denied|rejected|cancell?ed)$/;
function oddRows(S, costs){
  var o = [], T = W._gcIsTombstoned, dead = function(l, x){ return x.deleted || x.archived || DEAD.test(low(x.status)) || !!(T && T(l, x.id)); };
  S.invs.forEach(function(i){ if (!i || !/^(client|customer)$/.test(low(i.type))) return; var a = amtOdd(i.amt != null ? i.amt : i.amount), d = dayOdd(i.date, i.recvDate) || (i.paidDate && !day(i.paidDate)); if ((a || d) && (S.all || S.ids[s(i.pid)]) && !dead('invs', i)) o.push({ a: invLabel(i), b: 'Invoice ' + invNo(i) + (a ? ' · amount: ' + s(i.amt != null ? i.amt : i.amount) : '') + (d ? ' · date: ' + s(day(i.date) ? i.paidDate : i.date || i.recvDate) : ''), amt: num(i.amt != null ? i.amt : i.amount), pid: i.pid }); });
  if (costs) arr(crm().expenses).forEach(function(e){ if (!e || typeof e !== 'object') return; var a = amtOdd(e.amt != null ? e.amt : e.amount), d = dayOdd(e.date, e.recvDate); if ((a || d) && costPid(e) && ((S.all && !S.co) || S.ids[costPid(e)]) && !dead('expenses', e)) o.push({ a: jobName(costPid(e)) || 'Job', b: (s(e.vendor || e.payee || e.desc) || 'Cost') + (a ? ' · amount: ' + s(e.amt != null ? e.amt : e.amount) : '') + (d ? ' · date: ' + s(e.date || e.recvDate) : ''), amt: num(e.amt != null ? e.amt : e.amount), pid: costPid(e) }); });
  return o;
}
function work(tab, y, r){
  var allowed = tabs(r, false).map(function(t){ return t[0]; });
  if (allowed.indexOf(tab) < 0) return { tab: tab, denied: true, cards: [], lists: {} };
  var S = scope(r), L = new Lists(), out = { tab: tab, year: y, cards: [], lists: L.m }, end = y + '-12-31', asOf = y === thisYear() ? today() : end;
  try { part(tab, y, r, S, L, out, end, asOf); } catch (e) { warn(e); out.miss = arr(out.miss).concat('some numbers of this tab'); }
  try { if (/^(year|yoy|active|done|aging|cash|myactive|mydone|myyear)$/.test(tab)) { var od = oddRows(S, seeSpent(r) || /active$/.test(tab)); if (od.length) { L.add('odd', 'Records with an amount or a date that cannot be read', od); out.odd = od.length; } } } catch (e) { warn(e); }
  if (y !== thisYear() && NOW_TABS.test(tab)) out.note = (out.note ? out.note + ' ' : '') + 'These numbers are as of today, whatever year is picked.';
  return spentGate(out, r);
}
function part(tab, y, r, S, L, out, end, asOf){
  if (tab === 'year' || tab === 'myyear') {
    var years = tab === 'myyear' ? [y, y - 1] : [y];
    years.forEach(function(Y){
      var kc = L.add('collected:' + Y, 'Collected (cash in) ' + Y, function(){ return collectedRows(S, Y); });
      var ks = L.add('spent:' + Y, 'Spent (job costs) ' + Y, function(){ return spentRows(S, Y); });
      var kp = L.add('profit:' + Y, 'Profit ' + Y + ' = collected − spent', function(){ return L.need(kc).concat(L.need(ks).map(function(x){ return Object.assign({}, x, { amt: -x.amt }); })); });
      var c = L.total(kc), sp = L.total(ks), sfx = tab === 'myyear' ? ' ' + Y : '';
      out.cards.push(card(L, kc, 'Collected (cash in)' + sfx), card(L, ks, 'Spent (job costs)' + sfx), card(L, kp, 'Profit' + sfx, { tone: c - sp >= 0 ? 'good' : 'bad' }));
      if (tab === 'myyear' || tab === 'year') out.cards.push({ key: kp, label: 'Margin' + sfx, value: c > 0 && sp != null ? r2((c - sp) / c * 100) : null, count: L.count(kp), fmt: 'pct', bad: c == null || sp == null });
    });
    if (tab === 'year') {
      out.cards.push(card(L, L.add('billed:' + y, 'Billed (invoices sent) ' + y, function(){ return billedRows(S, y); }), 'Billed (invoices sent)'));
      out.cards.push(card(L, L.add('owed', 'Owed to us (open invoices)', function(){ return owedRows(S, asOf); }), 'Owed to us'));
      out.cards.push(card(L, L.add('signed:' + y, 'Contracts signed ' + y, function(){ return signedRows(S, y); }), 'Contracts signed ' + y));
      out.cards.push(card(L, L.add('backlog:' + y, 'Backlog: signed, not yet billed', function(){ return backlogRows(S, y); }), 'Backlog (signed, not billed)'));
    }
  } else if (tab === 'yoy') {
    out.years = [y, y - 1, y - 2]; out.table = [];
    var MET = [['collected', 'Collected (cash in)', function(Y){ return collectedRows(S, Y); }], ['spent', 'Spent (job costs)', function(Y){ return spentRows(S, Y); }],
      ['billed', 'Billed (invoices sent)', function(Y){ return billedRows(S, Y); }], ['signed', 'Contracts signed', function(Y){ return signedRows(S, Y); }],
      ['backlog', 'Backlog at year end', function(Y){ return backlogRows(S, Y); }]];
    MET.forEach(function(m){ out.table.push({ label: m[1], cells: out.years.map(function(Y){ var k = L.add('yy:' + m[0] + ':' + Y, m[1] + ' ' + Y, function(){ return m[2](Y); }); return { key: k, value: L.total(k), count: L.count(k) }; }) }); });
    out.table.push({ label: 'Profit (collected − spent)', cells: out.years.map(function(Y){ var k = L.add('yy:profit:' + Y, 'Profit ' + Y, function(){ return L.need('yy:collected:' + Y).concat(L.need('yy:spent:' + Y).map(function(x){ return Object.assign({}, x, { amt: -x.amt }); })); }); return { key: k, value: L.total(k), count: L.count(k) }; }) });
    out.months = [];
    var cut = function(k, p){ return function(){ return L.need(k).filter(function(x){ return x.on.slice(0, 7) === p; }); }; };
    for (var mo = 1; mo <= 12; mo++) {
      var mm = String(mo).padStart(2, '0'), pre = y + '-' + mm, preP = (y - 1) + '-' + mm;
      var k1 = L.add('m:c:' + pre, 'Collected ' + pre, cut('yy:collected:' + y, pre));
      var k2 = L.add('m:s:' + pre, 'Spent ' + pre, cut('yy:spent:' + y, pre));
      var k3 = L.add('m:c:' + preP, 'Collected ' + preP, cut('yy:collected:' + (y - 1), preP));
      out.months.push({ m: mo, c: { key: k1, value: L.total(k1) }, s: { key: k2, value: L.total(k2) }, p: { key: k3, value: L.total(k3) } });
    }
  } else if (tab === 'active' || tab === 'myactive') {
    var T0 = null; try { T0 = jobTable(L, S, openJobs(S, y), y, tab === 'myactive'); } catch (e) { warn(e); out.miss = ['the job list']; }
    var T = function(){ if (!T0) throw new Error('no job list'); return T0; };
    out.jobs = T0;
    var kA = L.add('active:jobs', 'Active jobs — contract + approved change orders', function(){ return T().map(function(t){ return { a: jobName(t.p.id), b: 'Contract' + (t.m.co ? ' + change orders' : '') + ' · ' + pct(t.margin) + ' margin', amt: t.m.rev, pid: t.p.id }; }); });
    var kLow = L.add('active:low', 'Under the margin line', function(){ return T().filter(function(t){ return t.low; }).map(function(t){ return { a: jobName(t.p.id), b: pct(t.margin) + ' vs ' + t.line.pct + '% (' + t.line.why + ')', amt: t.m.rev, pid: t.p.id }; }); });
    var kGap = L.add('active:gap', 'Spent more than billed (WIP gap)', function(){ return T().filter(function(t){ return t.gap > 0.005; }).map(function(t){ return { a: jobName(t.p.id), b: 'Spent ' + money(t.m.spent) + ' · billed ' + money(t.m.billed), amt: t.gap, pid: t.p.id }; }); });
    out.cards.push(card(L, kA, tab === 'myactive' ? 'My active jobs' : 'Active jobs'), card(L, kLow, 'Low margin', { tone: L.count(kLow) ? 'bad' : 'good' }), card(L, kGap, 'Spent more than billed', { tone: L.count(kGap) ? 'warn' : '' }));
  } else if (tab === 'pipe' || tab === 'myest') {
    var est = function(p){ return /^estimat/.test(status(p)); };
    var kB = L.add('pipe:bidding', 'Bidding (estimates — never counted as contract)', function(){ return pipeRows(S, function(p){ return !est(p); }); });
    var kE = L.add('pipe:estimating', 'Estimating (estimates — never counted as contract)', function(){ return pipeRows(S, est); });
    var kD = L.add('pipe:due', 'Bids due from today', function(){ return pipeRows(S, function(p){ return day(p.bidDue) >= today(); }).sort(function(a, b){ return a.due < b.due ? -1 : 1; }); });
    out.cards.push(card(L, kB, 'Bidding'), card(L, kE, 'Estimating'), card(L, kD, 'Bids due'));
    if (tab === 'pipe') {
      var won = [], lost = [], kW = L.add('pipe:win:' + y, 'Won and lost in ' + y, function(){ won = signedRows(S, y).filter(function(x){ return /^Contract/.test(x.b); }); lost = lostRows(S, y); return won.map(function(x){ return Object.assign({}, x, { b: 'Won · ' + x.b }); }).concat(lost); });
      out.cards.push({ key: kW, label: 'Win rate ' + y + (L.m[kW].bad ? '' : ' (' + won.length + ' won · ' + lost.length + ' lost)'), bad: !!L.m[kW].bad, value: won.length + lost.length ? r2(won.length / (won.length + lost.length) * 100) : null, count: L.count(kW), fmt: 'pct' });
    }
  } else if (tab === 'done' || tab === 'mydone') {
    var kF = L.add('done:' + y, 'Finished in ' + y + ' — best margin first', function(){ return finishedRows(S, y).sort(function(a, b){ return (b.margin == null ? -1e9 : b.margin) - (a.margin == null ? -1e9 : a.margin); }); }), best = L.m[kF].rows;
    var kU = L.add('done:under:' + y, 'Finished under the expected margin', function(){ return L.need(kF).filter(function(x){ return x.margin != null && x.margin < x.line; }).reverse(); });
    out.cards.push(card(L, kF, 'Finished ' + y), card(L, kU, 'Under expected', { tone: L.count(kU) ? 'bad' : 'good' }));
    if (tab === 'mydone') out.cards.push(card(L, L.add('done:lost:' + y, 'Lost in ' + y, function(){ return lostRows(S, y); }), 'Lost ' + y));
    out.finished = best;
  } else if (tab === 'aging') {
    var B = [['0–30 days', 0, 30], ['31–60 days', 31, 60], ['61–90 days', 61, 90], ['Over 90 days', 91, 1e6]];
    out.cards.push(card(L, L.add('aging:all', 'Owed to us — all open invoices', function(){ return owedRows(S, asOf); }), 'Owed to us'));
    B.forEach(function(b, i){ out.cards.push(card(L, L.add('aging:' + i, 'Owed to us — ' + b[0] + ' since the invoice date', function(){ return L.need('aging:all').filter(function(x){ var d = x.on ? daysBetween(x.on, asOf) : 0; return d >= b[1] && d <= b[2]; }); }), b[0], { tone: i >= 2 && L.count('aging:' + i) ? 'bad' : '' })); });
  } else if (tab === 'bills') {
    var kAll = L.add('bills:all', 'Bills to pay', function(){ return S.invs.filter(function(i){ return i && /^(sub|supplier)$/i.test(s(i.type)) && !/^(paid|denied|void|rejected|draft|cancell?ed)$/.test(low(i.status)) && (!S.all ? S.ids[s(i.pid)] : true) && (day(i.recvDate || i.date) || asOf) <= asOf; })
      .map(function(i){ return { a: s(i.vendor || i.sub || i.subName || i.client) || 'Bill', b: (jobName(i.pid) || 'no job') + ' · received ' + (day(i.recvDate || i.date) || '—') + ' · ' + (low(i.status) || 'open'), amt: r2((function(q){ return q && q.part ? q.left : num(i.amt != null ? i.amt : i.amount); })(W._gcPartPaid && W._gcPartPaid(i))) /* patch FIVENUM: what is left of a part-paid bill, as on Accounting */, pid: i.pid, due: day(i.dueDate || i.due) }; }); }), wk = addDays(today(), 7);
    out.cards.push(card(L, kAll, 'Bills to pay'), card(L, L.add('bills:week', 'Bills due in the next 7 days', function(){ return L.need(kAll).filter(function(x){ return x.due && x.due <= wk; }); }), 'Due this week'));
  } else if (tab === 'confirm') {
    var have = !!(W._gcOwnRules && typeof W._gcOwnRules.costs === 'function'), items = [];
    var get = have ? function(){ var J = openJobs(S, thisYear()), CM = W._gcOwnRules.costsMany ? W._gcOwnRules.costsMany(J.map(function(p){ return p.id; })) : null; J.forEach(function(p){ try { arr(CM ? CM[s(p.id)] : W._gcOwnRules.costs(p.id)).forEach(function(c){ items.push({ a: jobName(p.id), b: (s(c.vendor) || 'Cost') + ' · ' + (s(c.date) || '') + (c.memo ? ' · ' + s(c.memo) : ''), amt: r2(num(c.amount)), pid: p.id }); }); } catch (e) {} }); return items; } : items;
    out.cards.push(card(L, L.add('confirm', 'Costs to confirm (open the job to confirm)', get), 'Costs to confirm'));
    out.note = have ? 'Confirm each on its job page.' : 'Costs to confirm are not on this version of the CRM yet.';
  } else if (tab === 'cash') {
    var OW0 = null, t0 = today(), OW = function(){ return OW0 || (OW0 = owedRows(S, today())); };
    var bucket = function(lo, hi){ return function(){ return OW().filter(function(x){ if (!x.due) return false; var d = daysBetween(t0, x.due); return d >= lo && d <= hi; }); }; };
    out.cards.push(card(L, L.add('cash:over', 'Open invoices past their due date', function(){ return OW().filter(function(x){ return x.due && x.due < t0; }); }), 'Overdue now', { tone: 'warn' }));
    out.cards.push(card(L, L.add('cash:30', 'Due in the next 30 days', bucket(0, 30)), 'Next 30 days'));
    out.cards.push(card(L, L.add('cash:60', 'Due in 31–60 days', bucket(31, 60)), '31–60 days'));
    out.cards.push(card(L, L.add('cash:90', 'Due in 61–90 days', bucket(61, 90)), '61–90 days'));
    out.cards.push(card(L, L.add('cash:nodue', 'Open invoices with no due date', function(){ return OW().filter(function(x){ return !x.due; }); }), 'No due date'));
    var drawRows = function(){ var JM2 = S.money, draws = [];
    openJobs(S, thisYear()).forEach(function(p){
      try { var fcPT = W._gcPayTerms && W._gcPayTerms.forecast ? W._gcPayTerms.forecast(p) : null; if (fcPT) { if (fcPT.amt > 0.005) draws.push({ a: jobName(p.id), b: fcPT.text, amt: fcPT.amt, pid: p.id }); return; } } catch (ePT) {}   /* patch PAYTERMS: the job's schedule rows */
      var parts = s(p.drawSchedule).split('/').map(num).filter(function(x){ return x > 0; }); if (parts.length < 2) return;
      var m = JM2[p.id], left = r2(m.rev - m.billed); if (!(left > 0.005)) return;
      var billedN = arr(p.billedDraws).length, rest = parts.slice(billedN), amt = 0;
      rest.forEach(function(x){ amt += m.rev * x / 100; }); amt = r2(Math.min(amt, left));
      if (amt > 0.005) draws.push({ a: jobName(p.id), b: 'Draw schedule ' + s(p.drawSchedule) + ' · ' + rest.length + ' draw(s) not billed yet · no date in the CRM', amt: amt, pid: p.id });
    });
    return draws; };
    out.cards.push(card(L, L.add('cash:draws', 'Draws not billed yet (the job\'s draw schedule × its contract, no more than what is left to bill)', drawRows), 'Draws not billed yet'));
  } else if (tab === 'ins') {
    var CL = W._gcClaims, list = [];
    try { list = CL ? arr(CL.visible ? CL.visible() : CL.list()) : []; } catch (e) {}
    var calc = function(c){ try { return CL.core.calc(c); } catch (e) { return {}; } };
    var PH = (CL && CL.core && CL.core.PHASES) || [], ix = function(ph){ var i = PH.indexOf(ph); return i < 0 ? 0 : i; };
    var open = list.filter(function(c){ return c && c.deleted !== true && c.phase !== 'Closed' && (S.all || !!S.ids[s(c.projectId)]); });   /* DASHSCOPE */
    var cn = function(c){ return jobName(c.projectId) || s(c.insured || c.name || c.claimNumber) || 'Claim'; };
    out.cards.push(card(L, L.add('ins:wait', 'Claims waiting on the carrier (submitted, not approved)', function(){ return open.filter(function(c){ return ix(c.phase) === ix('Submitted to carrier') || c.phase === 'Supplement'; }).map(function(c){ var m = calc(c); return { a: cn(c), b: 'Phase: ' + s(c.phase), amt: r2(num(m.rcv)), pid: c.projectId }; }); }), 'Waiting on carrier'));
    var sp = []; open.forEach(function(c){ arr(c.supplements).forEach(function(x){ if (x && !/approved|closed|denied/i.test(s(x.status))) sp.push({ a: cn(c), b: 'Supplement ' + s(x.name || x.ref || x.id) + ' · ' + s(x.status || 'open'), amt: r2(num(x.total != null ? x.total : x.amount)), pid: c.projectId }); }); });
    out.cards.push(card(L, L.add('ins:supp', 'Supplements not approved yet', sp), 'Supplements pending'));
    out.cards.push(card(L, L.add('ins:dep', 'Recoverable depreciation still to collect', function(){ return open.map(function(c){ var m = calc(c); return { a: cn(c), b: 'Phase: ' + s(c.phase), amt: r2(num(m.depOutstanding)), pid: c.projectId }; }).filter(function(x){ return x.amt > 0.005; }); }), 'Depreciation to collect'));
    out.cards.push(card(L, L.add('ins:owes', 'Carrier still owes', function(){ return open.map(function(c){ var m = calc(c); return { a: cn(c), b: 'Phase: ' + s(c.phase), amt: r2(num(m.carrierOwes)), pid: c.projectId }; }).filter(function(x){ return x.amt > 0.005; }); }), 'Carrier still owes'));
    var withClaim = {}; list.forEach(function(c){ if (c && c.projectId && !c.auto /* patch CLAIMAUTO */) withClaim[s(c.projectId)] = 1; });
    out.cards.push(card(L, L.add('ins:noclaim', 'Insurance jobs with no claim record (no carrier numbers to track)', function(){ return S.jobs.filter(function(p){ return p.isInsurance === true && !withClaim[s(p.id)] && !/^(lost|cancell?ed)$/.test(status(p)); }).map(function(p){ return { a: jobName(p.id), b: 'Status ' + status(p), amt: r2(num(p.contract)), pid: p.id }; }); }), 'Insurance jobs, no claim'));
  } else if (tab === 'cos') {
    var M3 = DM(), cl = arr(crm().changeOrders).length ? arr(crm().changeOrders) : arr(crm().cos);
    cl = cl.filter(function(c){ return c && c.deleted !== true && !c._filed && S.ids[s(c.pid)]; });
    var billedCo = {}; S.client.forEach(function(i){ if (i.coId) billedCo[s(i.coId)] = 1; arr(i.coIds).forEach(function(x){ billedCo[s(x)] = 1; }); });
    var coRow = function(c, why){ return { a: jobName(c.pid), b: s(c.desc || c.title || c.name || ('Change order ' + s(c.id))) + ' · ' + why, amt: r2(M3 ? M3.coAmt(c) : num(c.amount)), pid: c.pid }; };
    out.cards.push(card(L, L.add('cos:unsigned', 'Change orders not signed / approved yet', cl.filter(function(c){ return W._gcCoUnsigned && W._gcCoUnsigned(c) || !/^(approved|signed|executed|denied|rejected|void|cancell?ed)$/.test(low(c.status)); }).map(function(c){ return coRow(c, W._gcCoUnsigned && W._gcCoUnsigned(c) ? 'approved, waiting for the customer’s signature' : low(c.status) || 'not signed'); /* patch SIGNFIRST */ })), 'Not signed yet'));
    out.cards.push(card(L, L.add('cos:unbilled', 'Approved change orders not billed yet', cl.filter(function(c){ return low(c.status) === 'approved' && !c.billedAt && !c.invoiceId && !c.invId && !billedCo[s(c.id)] && !(W._gcCoUnsigned && W._gcCoUnsigned(c)) && !(W._gcCoHasBill && W._gcCoHasBill(c)); /* patch SIGNFIRST: not signed yet = on the list above only; inside a draw or the final invoice = billed */ }).map(function(c){ return coRow(c, 'approved ' + (M3 ? M3.coOn(c) : '')); })), 'Approved, not billed'));
  } else if (tab === 'ret') {
    var A8 = W._gcA8 && W._gcA8.payApp, rr = [], heldBy = Object.create(null); S.client.forEach(function(i){ var k = s(i.pid); heldBy[k] = (heldBy[k] || 0) + num(i.retainage); });
    S.jobs.forEach(function(p){
      var held = 0; try { held = A8 && A8.held ? num(A8.held(p)) : 0; } catch (e) {}
      if (!(held > 0)) held = r2((heldBy[s(p.id)] || 0) - num(p.retainageBilled));
      if (held > 0.005) { var sub = /complete|closed|punch|substantial|final/i.test(status(p) + ' ' + low(p.jobStage)) || num(p.pct) >= 95; rr.push({ a: jobName(p.id), b: (p.isCommercial ? 'Commercial · ' : '') + (sub ? 'Due back now (substantial completion reached) — bill it' : 'Due back at substantial completion (' + (num(p.pct) || 0) + '% done)'), amt: r2(held), pid: p.id, due: sub }); }
    });
    out.cards.push(card(L, L.add('ret:held', 'Retainage held', rr), 'Retainage held'), card(L, L.add('ret:due', 'Retainage due back now', rr.filter(function(x){ return x.due; })), 'Due back now', { tone: 'warn' }));
  } else if (tab === 'leads') {
    var norm = function(v){ var x = low(v); if (!x) return 'Not set'; if (/lsa|local service/.test(x)) return 'Google LSA'; if (/referr/.test(x)) return 'Referral'; if (/website|grayco-cs\.com|web form/.test(x)) return 'Website'; if (/self.?gen/.test(x)) return 'Self-generated'; if (/companycam/.test(x)) return 'CompanyCam'; if (/^grayco$/.test(x)) return 'GrayCo'; if (/phone|call/.test(x)) return 'Phone call'; if (/google/.test(x)) return 'Google'; if (/facebook|meta|instagram/.test(x)) return 'Facebook'; return s(v).replace(/\s+/g, ' '); };
    var srcOf = function(p){ return norm(p.leadSourceTag || p.leadSource || p.source); };
    var leads = arr(crm().leads).filter(function(l){ return l && !l.deleted && (S.all || !!(W._gcDashOwnLead && W._gcDashOwnLead(l, S.me))) /* DASHSCOPE */ && s(day(l.createdAt || l.created || l.date)).slice(0, 4) === String(y); });
    var won = signedRows(S, y).filter(function(x){ return /^Contract/.test(x.b); }), JMx = {}; S.jobs.forEach(function(p){ JMx[s(p.id)] = p; });
    var coll = collectedRows(S, y);
    var mk = (S.all ? spentRowsAll(y) : []).filter(function(e){ return /market|advertis|lead gen|\blsa\b|local services/i.test(s(e.category) + ' ' + s(e.desc) + ' ' + s(e.vendor)); });
    var srcs = Object.create(null); var bump = function(k){ return srcs[k] = srcs[k] || { leads: [], won: [], coll: [], spend: [] }; };
    leads.forEach(function(l){ bump(norm(l.source || l.leadSource || l.leadSourceTag)).leads.push({ a: s(l.name || l.client || l.address) || 'Lead', b: 'Lead ' + day(l.createdAt || l.created || l.date), amt: 0 }); });
    won.forEach(function(x){ var p = JMx[s(x.pid)]; bump(p ? srcOf(p) : 'Not set').won.push(x); });
    coll.forEach(function(x){ var p = JMx[s(x.pid)]; bump(p ? srcOf(p) : 'Not set').coll.push(x); });
    mk.forEach(function(e){ var t = norm(s(e.vendor) + ' ' + s(e.desc)); var k = srcs[t] ? t : 'Marketing (not tied to a source)'; bump(k).spend.push({ a: s(e.vendor || e.desc) || 'Marketing', b: (costOn(e) || '') + ' · ' + s(e.category), amt: r2(costAmt(e)) }); });
    out.sources = Object.keys(srcs).sort().map(function(k){ var o = srcs[k];
      return { name: k, leads: { key: L.add('src:' + k + ':leads', k + ' — leads ' + y, o.leads), count: o.leads.length }, won: { key: L.add('src:' + k + ':won', k + ' — jobs won ' + y, o.won) }, coll: { key: L.add('src:' + k + ':coll', k + ' — collected ' + y, o.coll) }, spend: { key: L.add('src:' + k + ':spend', k + ' — marketing spend ' + y, o.spend) } }; });
    out.sources.forEach(function(x){ x.won.value = L.total(x.won.key); x.won.count = L.count(x.won.key); x.coll.value = L.total(x.coll.key); x.coll.count = L.count(x.coll.key); x.spend.value = L.total(x.spend.key); x.spend.count = L.count(x.spend.key); x.leads.value = x.leads.count; });
    out.note = mk.length ? '' : 'No marketing spend is recorded in the CRM for ' + y + ' (an expense with a marketing / advertising category).';
  } else if (tab === 'crew') {
    var J2 = openJobs(S, thisYear()), t1 = today(), t14 = addDays(t1, 13), by = Object.create(null);
    var add = function(k){ return by[k] = by[k] || { jobs: [], sched: [] }; };
    J2.forEach(function(p){ add(s(p.pm) || 'No PM').jobs.push({ a: jobName(p.id), b: status(p) + (num(p.pct) ? ' · ' + num(p.pct) + '% done' : ''), amt: r2(num(p.contract)), pid: p.id }); });
    var pmOf = {}; S.jobs.forEach(function(p){ pmOf[s(p.id)] = s(p.pm) || 'No PM'; });
    arr(crm().schedule).forEach(function(x){ var d = day(x && x.date); if (!d || d < t1 || d > t14) return; var pid = s(x.pid || x.projectId); if (pid ? !S.ids[pid] : !S.all) return;   /* DASHSCOPE */ add(pmOf[pid] || s(x.assignee || x.pm) || 'Not assigned').sched.push({ a: jobName(pid) || s(x.title) || 'Scheduled', b: d + ' · ' + s(x.title || x.task || ''), amt: 0, pid: pid }); });
    out.crew = Object.keys(by).sort().map(function(k){ return { name: k, jobs: { key: L.add('crew:' + k + ':jobs', k + ' — active jobs', by[k].jobs), count: by[k].jobs.length }, sched: { key: L.add('crew:' + k + ':sched', k + ' — booked ' + t1 + ' to ' + t14, by[k].sched), count: by[k].sched.length } }; });
  }
}
/* OWNANS (owner 12/9): the company's "Spent" is for OWNERS only — by role (role() 'owner'; an executive, the office, PMs and everyone
   else: no). Profit / Margin on those views are Collected − Spent, so they go with it. Per-job money in the job tables stays. */
function seeSpent(r){ r = r || role(); return r === 'owner' || (r === 'office' && !!(W._gcDashScope && W._gcDashScope.officeSeesSpent)); }   /* DASHSCOPE: + the office (officeSeesSpent) */
function spentGate(out, r){
  if (!out || out.denied || seeSpent(r) || !/^(year|myyear|yoy)$/.test(s(out.tab))) return out;
  out.cards = arr(out.cards).filter(function(c){ return !/^(Spent|Profit|Margin)\b/.test(s(c.label)); });
  if (out.table) out.table = out.table.filter(function(t){ return !/^(Spent|Profit)\b/.test(s(t.label)); });
  if (out.months) out.months.forEach(function(m){ m.s = { key: '', value: 0 }; });
  Object.keys(out.lists || {}).forEach(function(k){ if (/^(spent:|profit:|yy:spent:|yy:profit:|m:s:)/.test(k)) delete out.lists[k]; });
  out.noSpent = true;
  return out;
}
function spentRowsAll(y){ return costRows(true).filter(function(e){ return (costOn(e) || today()).slice(0, 4) === String(y); }); }

/* ── the page ── */
var ST = { tab: '', open: '' };
function css(){
  if (D.getElementById('gc-dashviews-css')) return;
  var st = D.createElement('style'); st.id = 'gc-dashviews-css';
  st.textContent = '#gc-dashviews:empty{display:none}#gc-dashviews{--dv-ink:#1f2937;--dv-mut:#6b7280;--dv-line:#e5e7eb;--dv-card:#fff;--dv-blue:#2563eb;--dv-amber:#b45309;--dv-good:#15803d;--dv-bad:#b91c1c;margin:0 0 14px;font:13px Inter,Arial,sans-serif;color:var(--dv-ink)}'
    + '#gc-dashviews .dv-tabs{display:flex;flex-wrap:wrap;gap:4px;align-items:center;border-bottom:2px solid var(--dv-line);margin-bottom:10px}'
    + '#gc-dashviews .dv-tab{border:0;background:none;padding:7px 12px;font:600 12px inherit;font-family:inherit;color:var(--dv-mut);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-2px}'
    + '#gc-dashviews .dv-tab.on{color:var(--dv-blue);border-bottom-color:var(--dv-blue)}'
    + '#gc-dashviews .dv-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}'
    + '#gc-dashviews .dv-n{display:block;width:100%;text-align:left;background:var(--dv-card);border:1px solid var(--dv-line);border-radius:8px;padding:9px 11px;cursor:pointer;font-family:inherit;color:inherit}'
    + '#gc-dashviews .dv-n.on{border-color:var(--dv-blue);box-shadow:0 0 0 1px var(--dv-blue)}'
    + '#gc-dashviews .dv-l{font-size:10px;font-weight:600;color:var(--dv-mut);text-transform:uppercase;letter-spacing:.02em}'
    + '#gc-dashviews .dv-v{font-size:17px;font-weight:700;margin-top:2px}#gc-dashviews .dv-c{font-size:10px;color:var(--dv-mut)}'
    + '#gc-dashviews .good .dv-v{color:var(--dv-good)}#gc-dashviews .bad .dv-v{color:var(--dv-bad)}#gc-dashviews .warn .dv-v{color:var(--dv-amber)}'
    + '#gc-dashviews table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--dv-line);border-radius:8px;margin-bottom:10px}'
    + '#gc-dashviews th,#gc-dashviews td{padding:6px 8px;border-bottom:1px solid var(--dv-line);text-align:left;font-size:12px}#gc-dashviews td.n,#gc-dashviews th.n{text-align:right;white-space:nowrap}'
    + '#gc-dashviews .dv-a{background:none;border:0;padding:0;color:var(--dv-blue);cursor:pointer;font:inherit;text-decoration:underline dotted}'
    + '#gc-dashviews tr.low td{background:#fef2f2}#gc-dashviews .dv-flag{color:var(--dv-bad);font-weight:700}'
    + '#gc-dashviews .dv-list{background:#fff;border:1px solid var(--dv-blue);border-radius:8px;padding:8px 10px;margin-bottom:10px}'
    + '#gc-dashviews .dv-lh{display:flex;justify-content:space-between;gap:8px;font-weight:700;margin-bottom:6px}#gc-dashviews .dv-x{border:1px solid var(--dv-line);background:#fff;border-radius:6px;cursor:pointer;font:600 11px inherit;font-family:inherit;padding:2px 8px}'
    + '#gc-dashviews .dv-r{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px solid var(--dv-line)}#gc-dashviews .dv-r small{color:var(--dv-mut);display:block}'
    + '#gc-dashviews .dv-chart{display:flex;align-items:flex-end;gap:6px;height:150px;padding:8px;background:#fff;border:1px solid var(--dv-line);border-radius:8px;margin-bottom:10px}'
    + '#gc-dashviews .dv-mo{flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end}#gc-dashviews .dv-bars{display:flex;align-items:flex-end;gap:2px;height:120px;width:100%;justify-content:center}'
    + '#gc-dashviews .dv-bar{width:30%;min-height:1px;border:0;padding:0;cursor:pointer;border-radius:2px 2px 0 0}#gc-dashviews .dv-bar.c{background:var(--dv-blue)}#gc-dashviews .dv-bar.s{background:var(--dv-amber)}#gc-dashviews .dv-bar.p{background:#93c5fd}'
    + '#gc-dashviews .dv-key{font-size:11px;color:var(--dv-mut);margin:-4px 0 10px}#gc-dashviews .dv-key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}'
    + '#gc-dashviews .dv-note{font-size:12px;color:var(--dv-mut);margin:0 0 10px}#gc-dashviews .dv-wrap{overflow-x:auto}'
    + '@media (max-width:640px){#gc-dashviews .dv-cards{grid-template-columns:1fr 1fr}#gc-dashviews .dv-v{font-size:15px}}';
  D.head.appendChild(st);
}
function loading(){ var M = W._gcDashMoney; try { return !!(M && M.ready && !M.ready()); } catch (e) { return false; } }
function cnt(c){ return c.bad ? '—' : String(c.count); }
function cell(c){ return c.value == null ? '—' : money(c.value); }
function fmt(c){ if (c.bad) return '—'; var M5 = W._gcDashMoney; if (c.fmt !== 'count' && M5 && M5.ready && !M5.ready()) return 'loading…';   /* patch FIVENUM: never $0.00 while the first pull is on its way */
  return c.fmt === 'pct' ? pct(c.value) : c.fmt === 'count' ? String(c.value) : money(c.value); }
function nBtn(key, text){ return '<button type="button" class="dv-a" data-dv-list="' + esc(key) + '">' + esc(text) + '</button>'; }
function listHtml(R){
  var l = R.lists[ST.open]; if (!l) return '';
  var tot = l.rows.reduce(function(t, r){ return t + num(r.amt); }, 0);
  return '<div class="dv-list" data-dv-open="' + esc(ST.open) + '"><div class="dv-lh"><span>' + esc(l.title) + ' · <span data-dv-count>' + l.rows.length + '</span> item' + (l.rows.length === 1 ? '' : 's') + ' · <span data-dv-total>' + money(tot) + '</span></span><button type="button" class="dv-x" data-dv-close>Close</button></div>'
    + (l.rows.length ? l.rows.map(function(r){ return '<div class="dv-r" data-dv-row><span>' + (r.pid && jobName(r.pid) ? '<button type="button" class="dv-a" data-dv-job="' + esc(r.pid) + '">' + esc(r.a) + '</button>' : esc(r.a)) + '<small>' + esc(r.b) + '</small></span><b data-dv-amt="' + num(r.amt) + '">' + money(r.amt) + '</b></div>'; }).join('') : '<div class="dv-note">Nothing here.</div>') + '</div>';
}
function body(R){
  var h = '';
  if (R.cards.length) h += '<div class="dv-cards">' + R.cards.map(function(c){ return '<button type="button" class="dv-n ' + esc(c.tone) + (ST.open === c.key ? ' on' : '') + '" data-dv-list="' + esc(c.key) + '" data-dv-card="' + esc(c.label) + '" data-dv-value="' + (c.value == null ? '' : c.value) + '" data-dv-n="' + c.count + '"><div class="dv-l">' + esc(c.label) + '</div><div class="dv-v">' + fmt(c) + '</div><div class="dv-c">' + (c.bad ? 'not there right now' : c.count + ' item' + (c.count === 1 ? '' : 's')) + '</div></button>'; }).join('') + '</div>';
  if (arr(R.miss).length) h += '<p class="dv-note" data-dv-miss>Not there right now: ' + esc(R.miss.join(', ')) + '. The other numbers are right.</p>';
  if (R.odd) h += '<p class="dv-note" data-dv-odd>' + R.odd + (R.odd === 1 ? ' record has' : ' records have') + ' an amount or a date that cannot be read, so these numbers may miss ' + (R.odd === 1 ? 'it' : 'them') + '. ' + nBtn('odd', 'See ' + (R.odd === 1 ? 'it' : 'them')) + '</p>';
  if (R.note) h += '<p class="dv-note">' + esc(R.note) + '</p>';
  if (loading() && (R.table || R.jobs)) return h + '<p class="dv-note">loading…</p>';   /* never a table of $0.00 while the first pull is on its way */
  h += listHtml(R);
  if (R.table) {
    h += '<div class="dv-wrap"><table><thead><tr><th></th>' + R.years.map(function(y){ return '<th class="n">' + y + '</th>'; }).join('') + '</tr></thead><tbody>' + R.table.map(function(r){ return '<tr><td>' + esc(r.label) + '</td>' + r.cells.map(function(c){ return '<td class="n">' + nBtn(c.key, cell(c)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    var mx = 1; R.months.forEach(function(m){ mx = Math.max(mx, m.c.value, m.s.value, m.p.value); });
    var bar = function(cls, c, t){ return '<button type="button" class="dv-bar ' + cls + '" data-dv-list="' + esc(c.key) + '" title="' + esc(t + ' ' + cell(c)) + '" style="height:' + Math.max(1, Math.round(Math.max(0, c.value) / mx * 120)) + 'px"></button>'; };
    h += '<div class="dv-chart" data-dv-chart>' + R.months.map(function(m){ return '<div class="dv-mo"><div class="dv-bars">' + bar('p', m.p, 'Collected ' + (R.year - 1)) + bar('c', m.c, 'Collected ' + R.year) + (R.noSpent ? '' : bar('s', m.s, 'Spent ' + R.year)) + '</div><small>' + 'JFMAMJJASOND'[m.m - 1] + '</small></div>'; }).join('') + '</div>'
      + '<div class="dv-key"><i style="background:#93c5fd"></i>Collected ' + (R.year - 1) + '<i style="background:var(--dv-blue)"></i>Collected ' + R.year + (R.noSpent ? '' : '<i style="background:var(--dv-amber)"></i>Spent ' + R.year) + ' · tap a bar for its list</div>';
  }
  if (R.jobs) {
    h += '<div class="dv-wrap"><table data-dv-jobs><thead><tr><th>Job</th><th class="n">Contract</th><th class="n">Billed</th><th class="n">Collected</th><th class="n">Spent</th><th class="n">Margin</th>' + (R.tab === 'active' ? '<th class="n">% done</th><th class="n">WIP gap</th>' : '<th>Next step</th>') + '</tr></thead><tbody>'
      + R.jobs.map(function(t){ return '<tr class="' + (t.low ? 'low' : '') + '" data-dv-pid="' + esc(t.p.id) + '"><td><button type="button" class="dv-a" data-dv-job="' + esc(t.p.id) + '">' + esc(jobName(t.p.id)) + '</button>' + (t.low ? ' <span class="dv-flag" title="Under ' + t.line.pct + '% (' + t.line.why + ')">▼ low</span>' : '') + '</td><td class="n">' + money(t.m.rev) + '</td><td class="n">' + nBtn(t.keys.billed, money(t.m.billed)) + '</td><td class="n">' + nBtn(t.keys.collected, money(t.m.collected)) + '</td><td class="n">' + nBtn(t.keys.spent, money(t.m.spent)) + '</td><td class="n">' + pct(t.margin) + '</td>'
        + (R.tab === 'active' ? '<td class="n">' + (num(t.p.pct) ? num(t.p.pct) + '%' : '—') + '</td><td class="n">' + money(t.gap) + '</td>' : '<td>' + esc(t.next) + '</td>') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  if (R.sources) h += '<div class="dv-wrap"><table><thead><tr><th>Source</th><th class="n">Leads</th><th class="n">Jobs won</th><th class="n">Collected</th><th class="n">Marketing spend</th></tr></thead><tbody>' + R.sources.map(function(x){ return '<tr><td>' + esc(x.name) + '</td><td class="n">' + nBtn(x.leads.key, cnt(x.leads)) + '</td><td class="n">' + nBtn(x.won.key, x.won.bad ? '—' : x.won.count + ' · ' + money(x.won.value)) + '</td><td class="n">' + nBtn(x.coll.key, cell(x.coll)) + '</td><td class="n">' + nBtn(x.spend.key, cell(x.spend)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  if (R.crew) h += '<div class="dv-wrap"><table><thead><tr><th>PM</th><th class="n">Active jobs</th><th class="n">Booked next 2 weeks</th></tr></thead><tbody>' + R.crew.map(function(x){ return '<tr><td>' + esc(x.name) + '</td><td class="n">' + nBtn(x.jobs.key, cnt(x.jobs)) + '</td><td class="n">' + nBtn(x.sched.key, cnt(x.sched)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  return h;
}
/* patch DASHYEAR: the one year picker, at the top right of the Dashboard */
function yearNow(){ var q = D.querySelector('#root main select[data-dv-year]'); return (q && +q.value) || thisYear(); }
function html(){
  var r = role(), T = tabs(r); if (!T.length) return '';
  if (!T.some(function(t){ return t[0] === ST.tab; })) { ST.tab = T[0][0]; ST.open = ''; }
  return row(T) + inner(r);
}
function row(T){ return '<div class="dv-tabs" role="tablist">' + T.map(function(t){ return '<button type="button" role="tab" class="dv-tab' + (t[0] === ST.tab ? ' on' : '') + '" data-dv-tab="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>'; }
function inner(r){
  try {
    var R = compute(ST.tab, yearNow(), r);
    if (W._gcFive && W._gcFive.shown()) R.cards = R.cards.filter(function(c){ return !/^(owed|aging:all|bills:week)$/.test(c.key); });   /* patch FIVENUM: shown once, in the five above */
    if (ST.open && !R.lists[ST.open]) ST.open = '';
    return body(R);
  } catch (e) { warn(e); return '<p class="dv-note" data-dv-miss>The numbers of this tab are not there right now. The other tabs work.</p>'; }
}
/* the place: a part of the Dashboard page itself (its ref calls at() each time the page is drawn) */
var NST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, BOX = null, TM = 0, COST = 0, SEEN = null, SAT = 0, LASTH = '', LOOKS = 0;
function later(f, ms){ return NST.call(W, f, ms); }
function box(){ if (!BOX || !BOX.isConnected) BOX = D.getElementById('gc-dashviews'); return BOX; }
function noMoney(){ try { return !!(W._gcSeesMoney && W._gcSeesMoney.no && W._gcSeesMoney.no()); } catch (e) { return false; } }
function put(b, h){ if (b.__h !== h) { b.innerHTML = h; b.__h = h; } b.setAttribute('data-dv-tab', ST.tab); b.setAttribute('data-dv-role', role()); }
function keyNow(){ return refs().concat([ST.tab, ST.open, yearNow(), W._gcCo ? W._gcCo.filter() : '', role(), phone(), loading(), today(), !!(W._gcFive && W._gcFive.shown())]); }
function still(k){ return same(k, SEEN) && Date.now() - SAT < life(COST); }   /* the same lists, looked at a moment ago */
function draw(force){
  var b = box(); if (!b) return;
  try {
    if (noMoney() || !tabs().length) { if (b.__h) { b.innerHTML = ''; b.__h = ''; } if (!role()) look(); return; }
    css();
    var key = keyNow();
    if (!force && still(key)) { if (b.__h !== LASTH) put(b, LASTH); return; }
    var t0 = Date.now(), h = html(); COST = Date.now() - t0; put(b, h); LASTH = h; SEEN = keyNow(); SAT = Date.now();
    if (loading()) look(); else LOOKS = 0;
  } catch (e) { warn(e); }
}
function look(){ if (LOOKS > 40) return; LOOKS++; soon(1000); }   /* the first pull or the person's record is still on its way: looked at again (this page only, no cloud) */
function soon(ms){ if (TM) return; TM = later(function(){ TM = 0; five(); later(function(){ draw(false); }, 0); }, ms); }
function five(){ try { if (W._gcFive) W._gcFive.paint(); } catch (e) {} }   /* patch FIVENUM: the five numbers above look again with the tabs */
function at(el){
  if (!el) return; BOX = el;
  try {
    if (!el.__h && !noMoney()) {
      var T = tabs();
      if (T.length && SEEN && (COST < 60 || still(keyNow()))) draw(false);
      else if (T.length) { css(); if (!T.some(function(t){ return t[0] === ST.tab; })) { ST.tab = T[0][0]; ST.open = ''; } put(el, row(T) + '<p class="dv-note">loading…</p>'); if (TM) { clearTimeout(TM); TM = 0; } soon(0); return; }   /* the tab row stands at once, its numbers a moment later */
    }
  } catch (e) { warn(e); }
  soon(el.__h ? 60 + Math.min(4000, COST * 4) : 0);
}
function paint(force){ five(); draw(force); }
function openJob(pid){
  var p = arr(crm().projects).filter(function(x){ return x && s(x.id) === s(pid); })[0]; if (!p) return;
  try { if (W._setView) W._setView('projects'); } catch (e) {}
  setTimeout(function(){ try { if (typeof W._openJobDetail === 'function') W._openJobDetail(p); } catch (e) {} }, 250);
}
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#gc-dashviews [data-dv-tab], #gc-dashviews [data-dv-list], #gc-dashviews [data-dv-close], #gc-dashviews [data-dv-job]') : null; if (!t) return;
  ev.preventDefault();
  if (t.hasAttribute('data-dv-tab')) { ST.tab = t.getAttribute('data-dv-tab'); ST.open = ''; if (COST > 60) { Array.prototype.forEach.call(D.querySelectorAll('#gc-dashviews .dv-tab'), function(x){ x.classList.toggle('on', x === t); }); later(function(){ draw(true); }, 20); return; } }
  else if (t.hasAttribute('data-dv-close')) ST.open = '';
  else if (t.hasAttribute('data-dv-job')) { openJob(t.getAttribute('data-dv-job')); return; }
  else { var k = t.getAttribute('data-dv-list'); ST.open = ST.open === k ? '' : k; }
  paint(true);
}, true);
D.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.matches || !t.matches('#root main select[data-dv-year]')) return; ST.open = ''; later(function(){ draw(true); }, 0); }, true);   /* patch DASHYEAR */
setInterval(function(){ if (!D.hidden) paint(false); }, 1500);
W.addEventListener('resize', function(){ paint(false); });
W._gcDashViews = { role: role, tabs: tabs, compute: compute, paint: paint, at: at, year: yearNow, state: function(){ var y = {}; y[ST.tab] = yearNow(); return { tab: ST.tab, years: y, open: ST.open }; } };
if (box()) at(BOX);   /* the page stood before this script was in */
W._gcSeeSpent = function(){ try { return seeSpent(); } catch (e) { return false; } };   /* OWNANS: the company "Spent" — Owners only */
})();
</script>
