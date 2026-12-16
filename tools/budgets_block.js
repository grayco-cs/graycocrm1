/*__GC_PATCH_BUDGETS__ (owner 12/16: "In admin I want budgets set for the year at the beginning of the year, like a % on marketing, a % on
  rent etc, all overhead costs … set them yearly and do a quarterly review … show me my current budget and where everything is being spent
  for marketing — with our manager, with ads, services etc … Budgets can be a tab, admin only, inside Accounting, and we can see it on a
  button in the admin buttons." · "second-ish week of January is the budget meeting for the year, the 15th or the Friday before if it's a
  weekend; it will be 8am, and the marketing manager comes in at 10am this date" (the 10 AM part: 2027 only) · "anything in the budget that
  is fixed, from insurance, rent etc, that is already noted as fixed cost in our previous year … auto put those in the budget numbers …
  I want the budget spelled out this year so when we have meetings on growth with the marketing manager we have a plan ourselves").

  WHO: admins only — the company sign-in's role (gc_staff role 'admin', window.__GC_AUTH__.isAdmin()), never a name; not while an admin
  uses 👁 View as. Everyone else: no tab, no button, nothing drawn. The record lives in gc_admin_kv "gc_budgets" (docs/admin-data.sql):
  the database answers and accepts it for admins only (the office's three cash rows do not include it), and this page's cash vault
  never sends a gc_admin_kv request from a non-admin computer.

  WHERE: Accounting → 💰 Budgets (patch K's tab bar and the desktop bar, same gate) · the admin's Home buttons (💰 Budgets) · ⚙ Admin →
  Admin settings → 💰 Budgets.

  WHAT:
   1. A YEAR: one line per overhead category (Marketing, Rent, Utilities, Insurance, Vehicles/Fuel, Office/Software, Payroll-overhead,
      Professional fees, Tools/Equipment, Other — add, rename, archive). Each line: % of revenue (collected, cash basis — Accounting's
      own P&L), % of gross profit (collected − job costs, the same P&L), or a fixed $ a year. Numbers are what the admin types; none are
      made up. The $ a line allows: per quarter (the quarter's actual collected revenue / gross profit × %, or the fixed $ ÷ 4), so far
      this year, and the year's plan (× the expected revenue / gross profit the admin types, when typed).
   2. ACTUAL SPEND: Accounting's own cost rows (expenses, bills, the register — window._gcSpendRows through patch K's P&L), counted
      toward a line only by the admin's mapping (an expense category or a vendor → a line; for Marketing also → manager / ads /
      services-agencies / other). Each cost counts once (vendor rules first). Remaining $, % used, green under · amber ≥ 85% · red over.
      A line with no mapping says "nothing mapped yet". Tap a line → the items behind it (date, vendor, what, $).
   3. FIXED COSTS: a cost is fixed when the record says recurring, or its category / vendor is on the admin's fixed list. Starting a
      year (and 📋 Copy last year) fills each fixed line with LAST year's fixed spend mapped to it ("auto from 2026 fixed costs", by
      vendor); none found → blank, "no 2026 fixed costs found — enter amount". ✏️ changes it (kept in the history).
   4. QUARTERLY REVIEW: from Apr 1 / Jul 1 / Oct 1 a "Quarterly budget review" card here + a To-Do line and a 🔔 bell line for admins
      until it is done (✏️ change for the rest of the year, or ✓ keep as is). Every change is a dated version (who, optional reason,
      from which quarter): the year shows the original plan and the revised one. Nothing is ever deleted (archive).
   5. THE BUDGET MEETING: each year Jan 15 (the Friday before when the 15th is a Saturday / Sunday), 8:00 AM, admins; 2027 only: the
      marketing manager (found by role) at 10:00 AM. An admin may add an extra session to a year. Put on each admin's personal
      schedule (and the marketing manager's for his part) — one entry per person per year, never on the company work schedule;
      To-Do / 🔔 reminder the day before and on the day. No texts, no e-mails.
   6. 📄 BUDGET PLAN: the year spelled out — fixed lines, % lines with their $, quarter by quarter, total overhead vs expected revenue /
      gross profit, the profit left, the marketing split (manager · ads · services). Printable.
  No timers that reach the cloud: the record is read when Budgets opens (and once for the To-Do when an admin's To-Do is drawn); written
  only when an admin saves. No pop-ups (no alert / confirm / prompt).
  API: window._gcBudgets = { canSee, open, mount, load, data, compute(y), plan(y), notices(), ensureMeetings(), core, state }
       window._gcBudgetsCore (pure). */
(function(W, D){
'use strict';
if (W.__GC_PATCH_BUDGETS__) return; W.__GC_PATCH_BUDGETS__ = true;
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
var KEY = 'gc_budgets';
var nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return nST.call(W, f, ms || 0); }

/* ═════════════════════════════ THE RULES (pure) ═════════════════════════════ */
var CORE = (function(){
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s%]/g, '')); return isFinite(n) ? n : 0; }
function has(v){ return v != null && s(v) !== '' && isFinite(num(v)); }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function nk(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function p2(n){ return ('0' + n).slice(-2); }
function ymd(d){ return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function addDays(day, n){ var t = new Date(day + 'T12:00:00'); t.setDate(t.getDate() + n); return ymd(t); }
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function nice(day){ var t = new Date(s(day) + 'T12:00:00'); if (!isFinite(t)) return s(day); return DOW[t.getDay()] + ', ' + MON[t.getMonth()] + ' ' + t.getDate(); }

/* the budget meeting: Jan 15; a Saturday / Sunday 15th → the Friday before */
function meetingDate(y){ var t = new Date(+y, 0, 15, 12); var d = t.getDay(); if (d === 6) t.setDate(14); else if (d === 0) t.setDate(13); return ymd(t); }
/* one-time sessions (owner 12/16: the marketing manager's 10 AM part is 2027 only) */
var ONE_TIME = { '2027': [{ id: 'mm2027', time: '10:00 AM', role: 'marketing', label: 'Marketing manager — growth plan' }] };
function meeting(y, extra){
  var sess = arr(ONE_TIME[String(y)]).concat(arr(extra).filter(function(x){ return !x.archived; }));
  return { year: +y, date: meetingDate(y), time: '8:00 AM', sessions: sess };
}
function meetingText(m){ var mm = m.sessions.filter(function(x){ return x.role === 'marketing'; })[0];
  return nice(m.date) + ' · ' + m.time + (mm ? ' (marketing manager ' + mm.time + ')' : '') +
    m.sessions.filter(function(x){ return x.role !== 'marketing'; }).map(function(x){ return ' · ' + s(x.label) + ' ' + s(x.time); }).join(''); }

function quarterOf(day){ return Math.floor((+s(day).slice(5, 7) - 1) / 3) + 1; }
function qRange(y, q){ var m0 = (q - 1) * 3; var end = new Date(+y, m0 + 3, 0, 12); return { from: y + '-' + p2(m0 + 1) + '-01', to: ymd(end) }; }

var DEF = [['mkt', 'Marketing', 'pct_gp', 1, 0], ['rent', 'Rent', 'fixed', 0, 1], ['util', 'Utilities', 'fixed', 0, 1], ['ins', 'Insurance', 'fixed', 0, 1],
  ['veh', 'Vehicles/Fuel', 'fixed', 0, 1], ['soft', 'Office/Software', 'fixed', 0, 1], ['payoh', 'Payroll-overhead', 'pct_rev', 0, 0],
  ['prof', 'Professional fees', 'fixed', 0, 1], ['tools', 'Tools/Equipment', 'fixed', 0, 0], ['other', 'Other', 'fixed', 0, 0]];
function defaultLines(){ return DEF.map(function(d){ return { id: d[0], name: d[1], basis: d[2], pct: null, amount: null, mkt: !!d[3], fixedType: !!d[4], archived: false }; }); }
var BASIS = { pct_rev: '% of revenue (collected)', pct_gp: '% of gross profit', fixed: 'Fixed $ / year' };
var BUCKETS = [['manager', 'Marketing manager'], ['ads', 'Ads (Google, Meta …)'], ['agency', 'Services / agencies'], ['other', 'Other']];

function clone(o){ return JSON.parse(JSON.stringify(o == null ? null : o)); }
function rules(map){ return arr(map).filter(function(r){ return !r.archived && s(r.line) && s(r.value); }); }
/* the one rule a cost row counts under (vendor rules before category rules; first in the list wins) */
function matchRow(row, map){
  var L = rules(map), who = nk(row.who), cat = nk(row.category);
  for (var i = 0; i < L.length; i++) if (L[i].by === 'vendor' && who && nk(L[i].value) && who.indexOf(nk(L[i].value)) >= 0) return L[i];
  for (var j = 0; j < L.length; j++) if (L[j].by !== 'vendor' && cat && nk(L[j].value) === cat) return L[j];
  return null;
}
function isFixedRow(row, fixedRules){
  var src = row.src || {};
  if (src.recurring === true || src.fixed === true || low(src.costType) === 'fixed') return true;
  var who = nk(row.who), cat = nk(row.category);
  return arr(fixedRules).some(function(f){ if (f.archived) return false; var v = nk(f.value); if (!v) return false; return f.by === 'vendor' ? who.indexOf(v) >= 0 : cat === v; });
}
/* fixed lines ← last year's fixed spend mapped to them (by vendor) */
function prefill(lines, lastRows, map, fixedRules, from){
  var sums = {};
  arr(lastRows).forEach(function(r){ if (!isFixedRow(r, fixedRules)) return; var m = matchRow(r, map); if (!m) return;
    var o = sums[m.line] || (sums[m.line] = { amount: 0, items: {} }); o.amount += num(r.amount); var k = s(r.who) || s(r.category) || '(no vendor)'; o.items[k] = r2((o.items[k] || 0) + num(r.amount)); });
  return arr(lines).map(function(l){
    l = clone(l); if (!l.fixedType || l.archived) return l;
    var o = sums[l.id];
    if (o && r2(o.amount) > 0) { l.basis = 'fixed'; l.amount = r2(o.amount); l.override = false; l.copied = false;
      l.auto = { from: +from, amount: r2(o.amount), items: Object.keys(o.items).map(function(k){ return { k: k, amount: o.items[k] }; }).sort(function(a, b){ return b.amount - a.amount; }) }; }
    else { l.auto = { from: +from, amount: 0, none: true }; if (!l.copied) { l.amount = null; l.basis = 'fixed'; } }
    return l;
  });
}
/* the lines in force for quarter q: the latest version that starts at or before q */
function eff(yr, q){ var v = arr(yr && yr.versions), out = null; v.forEach(function(x){ if ((+x.from || 1) <= q) out = x; }); return out ? arr(out.lines) : []; }
function current(yr){ var v = arr(yr && yr.versions); return v.length ? arr(v[v.length - 1].lines) : []; }
function allowQ(line, basisQ){
  if (!line || line.archived) return null;
  if (line.basis === 'fixed') return has(line.amount) ? r2(num(line.amount) / 4) : null;
  if (!has(line.pct)) return null;
  var b = line.basis === 'pct_gp' ? Math.max(0, num(basisQ.gp)) : Math.max(0, num(basisQ.rev));
  return r2(num(line.pct) / 100 * b);
}
function status(spent, budget){
  if (!(budget > 0)) return spent > 0 ? 'red' : '';
  var p = spent / budget * 100; return p > 100 ? 'red' : p >= 85 ? 'amber' : 'green';
}
/* the whole year: Q = [{rev, gp, rows, done}] for quarters 1..4 (rows = Accounting's cost rows of that quarter), curQ = quarters counted */
function compute(yr, data, Q, curQ){
  var map = (data && data.map) || [], lines = current(yr), out = {}, unm = { amount: 0, rows: [] };
  lines.forEach(function(l){ out[l.id] = { line: l, q: [0, 0, 0, 0], allowQ: [null, null, null, null], items: [], buckets: { manager: 0, ads: 0, agency: 0, other: 0 }, mapped: rules(map).some(function(r){ return r.line === l.id; }) }; });
  for (var q = 1; q <= 4; q++) {
    var E = {}; eff(yr, q).forEach(function(l){ E[l.id] = l; });
    var b = Q[q - 1] || { rev: 0, gp: 0, rows: [] };
    lines.forEach(function(l){ var a = allowQ(E[l.id] || l, b); if (l.basis !== 'fixed' && (E[l.id] || l).basis !== 'fixed' && !b.done) a = q <= curQ ? a : null; out[l.id].allowQ[q - 1] = a; });
    arr(b.rows).forEach(function(r){ var m = matchRow(r, map), o = m && out[m.line];
      if (!o || o.line.archived) { unm.amount += num(r.amount); unm.rows.push(r); return; }
      o.q[q - 1] = r2(o.q[q - 1] + num(r.amount)); o.items.push({ date: r.date, who: r.who, what: r.what, category: r.category, amount: r2(r.amount), bucket: m.bucket || 'other', q: q });
      var bk = o.line.mkt ? (m.bucket || 'other') : 'other'; o.buckets[bk] = r2(o.buckets[bk] + num(r.amount)); });
  }
  lines.forEach(function(l){ var o = out[l.id];
    o.spent = r2(o.q.reduce(function(a, x){ return a + x; }, 0));
    o.qtdSpent = curQ >= 1 && curQ <= 4 ? o.q[curQ - 1] : 0; o.qtdAllow = curQ >= 1 && curQ <= 4 ? o.allowQ[curQ - 1] : null;
    var fixedNow = l.basis === 'fixed';
    if (fixedNow) { var any = o.allowQ.some(function(x){ return x != null; }); o.budget = any ? r2(o.allowQ.reduce(function(a, x){ return a + (x || 0); }, 0)) : null; o.budgetLabel = 'Year budget'; }
    else { var sel = o.allowQ.slice(0, Math.max(0, Math.min(4, curQ))); o.budget = sel.some(function(x){ return x != null; }) ? r2(sel.reduce(function(a, x){ return a + (x || 0); }, 0)) : (has(l.pct) ? 0 : null); o.budgetLabel = 'Allowed so far'; }
    o.remaining = o.budget == null ? null : r2(o.budget - o.spent);
    o.pctUsed = o.budget > 0 ? Math.round(o.spent / o.budget * 1000) / 10 : null;
    o.status = o.mapped && o.budget != null ? status(o.spent, o.budget) : '';
    o.items.sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  });
  return { lines: lines, by: out, unmapped: { amount: r2(unm.amount), rows: unm.rows } };
}
/* the plan spelled out (quarter columns from the version in force each quarter × the expected revenue / gross profit ÷ 4) */
function plan(yr){
  var ex = (yr && yr.expected) || {}, rev = has(ex.revenue) ? num(ex.revenue) : null, gp = has(ex.gp) ? num(ex.gp) : null;
  var lines = current(yr).filter(function(l){ return !l.archived; }), rows = [];
  lines.forEach(function(l){
    var qs = [1, 2, 3, 4].map(function(q){ var e = eff(yr, q).filter(function(x){ return x.id === l.id; })[0] || l; if (e.archived) return 0;
      if (e.basis === 'fixed') return has(e.amount) ? r2(num(e.amount) / 4) : null;
      var b = e.basis === 'pct_gp' ? gp : rev; if (b == null || !has(e.pct)) return null; return r2(num(e.pct) / 100 * b / 4); });
    var known = qs.every(function(x){ return x != null; });
    rows.push({ id: l.id, name: l.name, basis: l.basis, pct: l.pct, fixed: l.basis === 'fixed', q: qs, year: known ? r2(qs.reduce(function(a, x){ return a + x; }, 0)) : null, line: l });
  });
  function tot(f){ var t = [0, 0, 0, 0, 0]; rows.filter(f).forEach(function(r){ r.q.forEach(function(x, i){ t[i] += x || 0; }); t[4] += r.year || 0; }); return t.map(r2); }
  var fixed = tot(function(r){ return r.fixed; }), vari = tot(function(r){ return !r.fixed; }), all = tot(function(){ return true; });
  var mk = rows.filter(function(r){ return r.line.mkt; }).map(function(r){ var sp = r.line.split || {}; var y = r.year;
    return { name: r.name, year: y, parts: BUCKETS.slice(0, 3).map(function(b){ return { k: b[0], l: b[1], pct: has(sp[b[0]]) ? num(sp[b[0]]) : null, amount: y != null && has(sp[b[0]]) ? r2(y * num(sp[b[0]]) / 100) : null }; }) }; });
  mk.forEach(function(m){ var used = m.parts.reduce(function(a, p){ return a + (p.pct || 0); }, 0); m.parts.push({ k: 'other', l: 'Other / not split', pct: r2(100 - used), amount: m.year != null ? r2(m.year * (100 - used) / 100) : null }); });
  return { rows: rows, fixed: fixed, variable: vari, total: all, revenue: rev, gp: gp, profitLeft: gp != null ? r2(gp - all[4]) : null, marketing: mk };
}
function diff(a, b){
  var A = {}, out = []; arr(a).forEach(function(l){ A[l.id] = l; });
  arr(b).forEach(function(l){ var o = A[l.id]; if (!o) { out.push('added ' + l.name); return; }
    if (o.name !== l.name) out.push(o.name + ' → renamed ' + l.name);
    if (!!o.archived !== !!l.archived) out.push(l.name + (l.archived ? ' archived' : ' restored'));
    var dv = function(x){ return x.basis === 'fixed' ? (has(x.amount) ? '$' + Math.round(num(x.amount)).toLocaleString('en-US') : '—') : (has(x.pct) ? num(x.pct) + '%' : '—') + ' ' + (x.basis === 'pct_gp' ? 'of gross profit' : 'of revenue'); };
    if (dv(o) !== dv(l)) out.push(l.name + ': ' + dv(o) + ' → ' + dv(l)); });
  return out;
}
return { s: s, low: low, num: num, has: has, r2: r2, arr: arr, nk: nk, ymd: ymd, addDays: addDays, nice: nice, meetingDate: meetingDate, meeting: meeting, meetingText: meetingText,
  ONE_TIME: ONE_TIME, quarterOf: quarterOf, qRange: qRange, defaultLines: defaultLines, BASIS: BASIS, BUCKETS: BUCKETS, matchRow: matchRow, isFixedRow: isFixedRow,
  prefill: prefill, eff: eff, current: current, allowQ: allowQ, status: status, compute: compute, plan: plan, diff: diff, clone: clone };
})();
W._gcBudgetsCore = CORE;
var C = CORE, s = C.s, low = C.low, num = C.num, has = C.has, r2 = C.r2, arr = C.arr;

/* ═════════════════════════════ who ═════════════════════════════ */
function canSee(){
  try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {}
  try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; }
}
function isMM(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function users(){ return arr((W._crm || {}).users).filter(function(u){ return !u._seed && !u.deleted && !u.tombstoned && u.active !== false; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var em = myEmail(), u = users().filter(function(x){ return em && low(x.email) === em; })[0]; var n = s(u && u.name); if (!n) { try { n = s(localStorage.getItem('grayco_user')); } catch (e) {} } return n || em || 'admin'; }
function roleText(u){ return low([u.role, u.profile, u.title, u.position].map(s).join(' ')); }
function admins(){ return users().filter(function(u){ return /\b(admin|owner)\b/.test(roleText(u)) || low(u.payType) === 'owner'; }); }
function marketers(){ return users().filter(function(u){ return /marketing/.test(roleText(u)) && !/\badmin\b/.test(roleText(u)); }); }

/* ═════════════════════════════ the record (gc_admin_kv) ═════════════════════════════ */
var S = { data: null, loaded: false, busy: null, err: '', year: 0, root: null, cache: {}, msg: '' };
function blank(){ return { v: 1, years: {}, map: [], fixed: [], log: [] }; }
function norm(d){ d = d && typeof d === 'object' ? d : blank(); if (!d.years || typeof d.years !== 'object') d.years = {}; d.map = arr(d.map); d.fixed = arr(d.fixed); d.log = arr(d.log); return d; }
function load(force){
  if (!canSee()) return Promise.resolve(null);
  if (S.busy) return S.busy;
  if (S.loaded && !force) return Promise.resolve(S.data);
  S.busy = W.fetch(SB + '/rest/v1/gc_admin_kv?select=value,updated_at&key=eq.' + KEY, { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
    .then(function(rows){ var v = Array.isArray(rows) && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } S.data = norm(v); S.loaded = true; S.err = ''; S.cache = {}; return S.data; },
      function(e){ S.err = 'The budgets did not load (' + s(e && e.message) + ') — try again.'; if (!S.data) S.data = norm(null); return S.data; })
    .then(function(d){ S.busy = null; try { if (W._gcBustTodoCache) W._gcBustTodoCache(); } catch (e) {} return d; });
  return S.busy;
}
function put(d){
  return W.fetch(SB + '/rest/v1/gc_admin_kv?on_conflict=key', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal,resolution=merge-duplicates' },
    body: JSON.stringify([{ key: KEY, value: d, updated_at: new Date().toISOString() }]) }).then(function(r){ return !!r.ok; }, function(){ return false; });
}
/* read fresh, change, write (another admin's change in between is kept); never deletes anything */
function save(mut, what){
  if (!canSee()) return Promise.resolve(false);
  return load(true).then(function(d){
    var x = norm(C.clone(d)); var r = mut(x); if (r === false) return false;
    x.log.push({ at: new Date().toISOString(), by: me(), what: s(what).slice(0, 300) }); x.updatedAt = new Date().toISOString();
    return put(x).then(function(ok){ if (ok) { S.data = x; S.cache = {}; S.msg = '✓ Saved'; } else S.msg = '⚠ Not saved — the cloud did not answer. Nothing changed; try again.'; paint(); return ok; });
  });
}
function yrRec(d, y){ var Y = d.years[String(y)]; if (!Y) Y = d.years[String(y)] = { versions: [], reviews: {}, expected: {}, extra: [] }; Y.versions = arr(Y.versions); Y.reviews = Y.reviews || {}; Y.expected = Y.expected || {}; Y.extra = arr(Y.extra); return Y; }
function yrGet(y){ var d = S.data || blank(), Y = d.years[String(y)]; return Y ? { versions: arr(Y.versions), reviews: Y.reviews || {}, expected: Y.expected || {}, extra: arr(Y.extra) } : { versions: [], reviews: {}, expected: {}, extra: [] }; }

/* ═════════════════════════════ the numbers (Accounting's own) ═════════════════════════════ */
/* the date: the computer's clock (tests may hand a fixed day through window._gcBudgetsClock() → 'YYYY-MM-DD') */
function nowD(){ try { var f = W._gcBudgetsClock; var v = typeof f === 'function' ? f() : null; if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T12:00:00'); } catch (e) {} return new Date(); }
function today(){ return C.ymd(nowD()); }
function thisYear(){ return nowD().getFullYear(); }
function pnl(R){
  try { if (typeof W._gcAcctPnL === 'function') return W._gcAcctPnL(R, { pm: '', basis: 'cash' }); } catch (e) {}
  try { if (typeof W._gcAcctModel === 'function') return W._gcAcctModel({ range: R, basis: 'cash', pm: '' }).pnl; } catch (e) {}
  return null;
}
function costRows(p){ if (!p || !p.rows) return []; return arr(p.rows.job).concat(arr(p.rows.oh), arr(p.rows.none)); }
function quarters(y){
  var t = today(), out = [];
  for (var q = 1; q <= 4; q++) { var R = C.qRange(y, q); if (R.from > t) { out.push({ rev: 0, gp: 0, rows: [], future: true }); continue; }
    var p = pnl(R); out.push({ rev: p ? num(p.revenue) : 0, gp: p ? num(p.gross) : 0, rows: costRows(p), done: R.to < t }); }
  return out;
}
function curQ(y){ var ty = thisYear(); return +y < ty ? 4 : +y > ty ? 0 : C.quarterOf(today()); }
function computeYear(y){ var Q = quarters(y); var c = C.compute(yrGet(y), S.data || blank(), Q, curQ(y)); c.Q = Q; c.rev = r2(Q.reduce(function(a, x){ return a + x.rev; }, 0)); c.gp = r2(Q.reduce(function(a, x){ return a + x.gp; }, 0)); return c; }
function lastYearRows(y){ return costRows(pnl({ from: (y - 1) + '-01-01', to: (y - 1) + '-12-31' })); }

/* ═════════════════════════════ the meeting on the personal schedules ═════════════════════════════ */
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '').slice(0, 30) || 'x'; }
function meetingEntries(y){
  var m = C.meeting(y, yrGet(y).extra), out = [], at = new Date().toISOString();
  var base = function(id, title, time, u, extra){ return Object.assign({ id: id, title: title, date: m.date, time: time, assignee: s(u.name), who: s(u.name), assigneeEmail: low(u.email), scope: 'personal', personal: true, private: true, internal: true,
    type: 'meeting', kind: 'budget_meeting', budgetYear: +y, createdBy: me(), createdAt: at, updatedAt: at, source: 'budgets' }, extra || {}); };
  admins().forEach(function(u){ out.push(base('BUDMTG-' + y + '-A-' + slug(u.email || u.name), '💰 Budget meeting ' + y + ' — yearly budget', m.time, u)); });
  m.sessions.forEach(function(x){
    var who = x.role === 'marketing' ? marketers() : admins();
    who.forEach(function(u){ out.push(base('BUDMTG-' + y + '-' + slug(x.id || x.time) + '-' + slug(u.email || u.name), '💰 Budget meeting ' + y + ' — ' + s(x.label || 'session'), s(x.time), u, { session: s(x.id) })); });
  });
  return out;
}
function tomb(id){ try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('schedule', id)); } catch (e) { return false; } }
/* idempotent: an entry with the same id (even one someone removed) is never added again */
function ensureMeetings(){
  if (!canSee() || typeof W._setSchedule !== 'function') return 0;
  if (!W.__gcPulledOkAt) return 0;   /* the cloud's schedule is not in yet: a write now would be replaced by it (the next open adds them) */
  var t = today(), ty = thisYear(), add = [];
  [ty, ty + 1].forEach(function(y){ if (C.meetingDate(y) >= t) add = add.concat(meetingEntries(y)); });
  var have = {}; arr((W._crm || {}).schedule).forEach(function(x){ have[s(x.id)] = 1; });
  add = add.filter(function(x){ return !have[x.id] && !tomb(x.id); });
  if (!add.length) return 0;
  var n = 0;
  try { W._setSchedule(function(prev){ var P = Array.isArray(prev) ? prev : [], H = {}; P.forEach(function(x){ if (x) H[s(x.id)] = 1; }); var a = add.filter(function(x){ return !H[x.id]; }); n = a.length; return a.length ? P.concat(a) : P; }); } catch (e) {}
  return add.length;
}

/* ═════════════════════════════ To-Do / 🔔 ═════════════════════════════ */
function notices(){
  var out = [], t = today(), ty = thisYear();
  if (canSee()) {
    if (!S.loaded && !S.busy) load();
    [ty, ty + 1].forEach(function(y){ var m = C.meeting(y, S.loaded ? yrGet(y).extra : []);
      if (t === C.addDays(m.date, -1) || t === m.date) out.push({ key: 'budget:meeting:' + y, title: '📅 Budget meeting ' + (t === m.date ? 'today' : 'tomorrow') + ' — ' + C.meetingText(m), sub: 'The ' + y + ' budget: Accounting → 💰 Budgets → 📄 Budget plan', prio: 'high' }); });
    if (S.loaded) {
      var Y = yrGet(ty), q = C.quarterOf(t);
      if (!Y.versions.length && t.slice(5, 7) === '01') out.push({ key: 'budget:setup:' + ty, title: '💰 Set the ' + ty + ' budget', sub: 'Budget meeting ' + C.meetingText(C.meeting(ty, Y.extra)), prio: 'med' });
      if (q >= 2 && Y.versions.length && !Y.reviews['Q' + q]) out.push({ key: 'budget:review:' + ty + ':Q' + q, title: '💰 Quarterly budget review — Q' + q + ' ' + ty, sub: 'Check the budget vs what was spent; change the %s for the rest of the year if needed', prio: 'med' });
    }
  } else if (isMM()) {
    [ty, ty + 1].forEach(function(y){ var m = C.meeting(y, []); m.sessions.filter(function(x){ return x.role === 'marketing'; }).forEach(function(x){
      if (t === C.addDays(m.date, -1) || t === m.date) out.push({ key: 'budget:mm:' + y, title: '📅 Budget meeting ' + (t === m.date ? 'today' : 'tomorrow') + ' — ' + C.nice(m.date) + ' · ' + x.time, sub: s(x.label), prio: 'high', mm: true }); }); });
  }
  return out;
}
W._gcTodoExt = Array.isArray(W._gcTodoExt) ? W._gcTodoExt : [];
W._gcTodoExt.push(function(){
  try { return notices().map(function(n){ return { key: n.key, thing: n.key.replace(/:/g, '|'), cat: 'money', prio: n.prio, vis: n.mm ? 'who' : 'company', who: n.mm ? [me()] : undefined, due: today(), title: n.title, sub: n.sub,
    act: { l: 'Open', f: function(){ open(); } } }; }); } catch (e) { return []; }
});
function hookBell(){
  if (W.__gcBudBell) return; var o = W._gcFieldAlerts; if (typeof o !== 'function') return; W.__gcBudBell = true;
  var w = function(){ var a = []; try { a = o() || []; } catch (e) { a = []; } try { notices().forEach(function(n){ a.unshift({ n: 1, label: n.title, act: 'budgets', color: '#d97706' }); }); } catch (e) {} return a; };
  if (o.__gcPayHooked) w.__gcPayHooked = true; W._gcFieldAlerts = w;
}
hookBell();
/* the marketing manager's own screen (📣 Marketing → ✅ My To-Do): his part of the meeting, the day before and on the day */
(function mmHook(n){
  var X = W._gcMktExt; if (!X || !X.VIEWS || !X.VIEWS.mytodo) { if (n < 120 && (n < 3 || isMM())) later(function(){ mmHook(n + 1); }, 1000); return; }
  if (X.VIEWS.mytodo.__gcBud) return; var f = X.VIEWS.mytodo;
  var g = function(){ var h = f.apply(this, arguments); try { var L = notices().filter(function(x){ return x.mm; }); if (L.length) h = '<div class="gmt-card" data-gcb-mm="1"><h2>📅 Budget meeting</h2>' + L.map(function(x){ return '<div class="gmt-ok"><b>' + esc(x.title) + '</b><br>' + esc(x.sub) + '</div>'; }).join('') + '</div>' + h; } catch (e) {} return h; };
  g.__gcBud = true; X.VIEWS.mytodo = g;
})(0);

/* ═════════════════════════════ THE SCREEN ═════════════════════════════ */
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(v){ if (v == null || v === '') return '—'; var x = Math.round(num(v)); return (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US'); }
var CSS = [
'#gbud-root{font-family:inherit;color:#0f172a;max-width:1100px}', '#gbud-root *{box-sizing:border-box}',
'.gbud-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}', '.gbud-head h2{margin:0;font-size:18px;font-weight:800;margin-right:4px}',
'.gbud-btn{background:#fff;color:#1e293b;border:1px solid #cbd5e1;border-radius:8px;padding:7px 11px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;min-height:34px}',
'.gbud-btn.p{background:#d4a017;border-color:#d4a017;color:#111}', '.gbud-btn.g{background:#15803d;border-color:#15803d;color:#fff}', '.gbud-btn.s{padding:3px 8px;min-height:26px;font-size:11.5px}',
'.gbud-in{border:1px solid #cbd5e1;border-radius:7px;padding:6px 8px;font-size:13px;font-family:inherit;min-height:32px;background:#fff;color:#0f172a;max-width:100%}',
'.gbud-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:10px}', '.gbud-card h3{margin:0 0 6px;font-size:14px;font-weight:800}',
'.gbud-card.warn{background:#fffbeb;border-color:#fcd34d}', '.gbud-card.info{background:#f0fdf4;border-color:#bbf7d0}', '.gbud-muted{color:#64748b;font-size:12px;line-height:1.5}',
'.gbud-meet{background:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:9px 12px;margin-bottom:10px;font-size:13px}',
'.gbud-lines{display:grid;gap:8px}', '.gbud-line{background:#fff;border:1px solid #e2e8f0;border-left:5px solid #cbd5e1;border-radius:10px;padding:10px 12px;cursor:pointer;text-align:left;font-family:inherit;color:inherit;width:100%}',
'.gbud-line.green{border-left-color:#16a34a}', '.gbud-line.amber{border-left-color:#d97706}', '.gbud-line.red{border-left-color:#dc2626;background:#fef2f2}',
'.gbud-lt{display:flex;gap:8px;align-items:center;flex-wrap:wrap}', '.gbud-lt b{font-size:14px}', '.gbud-chip{font-size:11px;font-weight:800;border-radius:6px;padding:1px 7px;white-space:nowrap}',
'.gbud-chip.green{background:#dcfce7;color:#166534}', '.gbud-chip.amber{background:#fef3c7;color:#92400e}', '.gbud-chip.red{background:#fee2e2;color:#991b1b}', '.gbud-chip.n{background:#f1f5f9;color:#475569}',
'.gbud-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px 12px;margin-top:8px}', '.gbud-stats div{font-size:11px;color:#64748b}', '.gbud-stats div b{display:block;font-size:14px;color:#0f172a}',
'.gbud-bar{height:6px;background:#f1f5f9;border-radius:4px;margin-top:8px;overflow:hidden}', '.gbud-bar i{display:block;height:100%;background:#16a34a}', '.gbud-bar i.amber{background:#d97706}', '.gbud-bar i.red{background:#dc2626}',
'.gbud-bk{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}', '.gbud-bk span{font-size:11.5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:2px 7px}',
'.gbud-ov{position:fixed;inset:0;z-index:100200;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:12px;overflow:auto;font-family:Inter,-apple-system,Arial,sans-serif}',
'.gbud-dlg{background:#fff;color:#0f172a;border-radius:12px;width:min(980px,100%);max-height:calc(100vh - 24px);display:flex;flex-direction:column;overflow:hidden}',
'.gbud-dh{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}', '.gbud-dh h2{margin:0;font-size:16px;flex:1;min-width:160px}',
'.gbud-db{overflow:auto;padding:12px 14px}', '.gbud-df{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-top:1px solid #e2e8f0}',
'.gbud-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #f1f5f9}', '.gbud-row.arch{opacity:.55}',
'.gbud-t{width:100%;border-collapse:collapse;font-size:12.5px}', '.gbud-t th{background:#f1f5f9;color:#475569;font-size:10.5px;text-transform:uppercase;text-align:left;padding:6px 8px;white-space:nowrap}',
'.gbud-t td{padding:6px 8px;border-top:1px solid #eef2f6;vertical-align:top;overflow-wrap:anywhere}', '.gbud-t td.n,.gbud-t th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
'.gbud-t tr.tot td{font-weight:800;background:#f8fafc;border-top:2px solid #cbd5e1}', '.gbud-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}',
'.gbud-auto{font-size:11px;color:#166534;background:#dcfce7;border-radius:5px;padding:1px 6px}', '.gbud-need{font-size:11px;color:#92400e;background:#fef3c7;border-radius:5px;padding:1px 6px}',
'.gbud-msg{font-size:12.5px;font-weight:700;margin:6px 0}',
'@media (max-width:640px){#gbud-root{font-size:13px}.gbud-head h2{font-size:16px;width:100%}.gbud-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.gbud-btn{flex:1 1 auto}.gbud-in{width:100%}.gbud-row>*{flex:1 1 130px}}',
'@media print{body.gbud-printing *{visibility:hidden!important}body.gbud-printing .gbud-ov.plan,body.gbud-printing .gbud-ov.plan *{visibility:visible!important}body.gbud-printing .gbud-ov.plan{position:absolute;inset:auto;left:0;top:0;background:#fff;padding:0;display:block}body.gbud-printing .gbud-dlg{max-height:none;width:100%;box-shadow:none}body.gbud-printing .gbud-noprint{display:none!important}body.gbud-printing .gbud-db{overflow:visible}}'
].join('\n');
function css(){ if (D.getElementById('gbud-css')) return; var el = D.createElement('style'); el.id = 'gbud-css'; el.textContent = CSS; D.head.appendChild(el); }

function pickYear(){ if (S.year) return S.year; var ty = thisYear(); return nowD().getMonth() === 11 ? ty + 1 : ty; }
function basisText(l){ if (l.basis === 'fixed') return has(l.amount) ? usd(l.amount) + ' / year (fixed)' : 'Fixed $ — enter amount'; return (has(l.pct) ? num(l.pct) + '%' : 'enter %') + ' of ' + (l.basis === 'pct_gp' ? 'gross profit' : 'revenue (collected)'); }
function autoTag(l){
  if (!l.auto || l.basis !== 'fixed') return '';
  if (l.auto.none && !has(l.amount)) return ' <span class="gbud-need">no ' + l.auto.from + ' fixed costs found — enter amount</span>';
  if (l.auto.none) return l.copied ? ' <span class="gbud-need">copied from the ' + l.auto.from + ' plan — no ' + l.auto.from + ' fixed costs found</span>' : '';
  if (l.override) return ' <span class="gbud-need">edited (auto from ' + l.auto.from + ' fixed costs was ' + usd(l.auto.amount) + ')</span>';
  return ' <span class="gbud-auto">auto from ' + l.auto.from + ' fixed costs</span>';
}

function mount(body){
  if (!body) return; css();
  if (!canSee()) { body.innerHTML = '<div class="gck-empty">Budgets are for the owners.</div>'; return; }
  var root = body.querySelector('#gbud-root'); if (!root) { body.innerHTML = '<div id="gbud-root"></div>'; root = body.querySelector('#gbud-root'); }
  S.root = root;
  if (!S.loaded) { root.innerHTML = '<div class="gbud-muted">Loading the budgets…</div>'; load().then(function(){ ensureMeetings(); paint(); }); return; }
  paint();
}
function paint(){
  var root = S.root; if (!root || !D.contains(root) || !canSee()) return;
  var y = pickYear(), Y = yrGet(y), ty = thisYear(), c = computeYear(y), q = curQ(y), m = C.meeting(y, Y.extra);
  var nm = C.meetingDate(ty) >= today() ? C.meeting(ty, yrGet(ty).extra) : C.meeting(ty + 1, yrGet(ty + 1).extra);
  var years = {}; [ty - 1, ty, ty + 1].forEach(function(x){ years[x] = 1; }); Object.keys((S.data || {}).years || {}).forEach(function(x){ years[x] = 1; });
  var h = '<div class="gbud-head"><h2>💰 Budgets</h2><select class="gbud-in" data-gcb="year" aria-label="Year">' + Object.keys(years).sort().map(function(x){ return '<option value="' + x + '"' + (+x === y ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>' +
    '<button type="button" class="gbud-btn p" data-gcb="plan">📄 Budget plan ' + y + '</button>' + (Y.versions.length ? '<button type="button" class="gbud-btn" data-gcb="edit">✏️ Edit plan</button>' : '') +
    '<button type="button" class="gbud-btn" data-gcb="map">🔗 What counts</button><button type="button" class="gbud-btn" data-gcb="fixed">📌 Fixed costs</button><button type="button" class="gbud-btn" data-gcb="hist">📜 History</button></div>';
  if (S.err) h += '<div class="gbud-msg" style="color:#b91c1c">' + esc(S.err) + '</div>';
  if (S.msg) { h += '<div class="gbud-msg" data-gcb-msg>' + esc(S.msg) + '</div>'; }
  h += '<div class="gbud-meet" data-gcb-meeting>📅 Next budget meeting: <b>' + esc(C.meetingText(nm)) + '</b>' + (nm.year !== y ? '' : '') + '</div>';
  if (!Y.versions.length) {
    var prev = yrGet(y - 1);
    h += '<div class="gbud-card warn" data-gcb-setup><h3>Set up the ' + y + ' budget</h3><div class="gbud-muted">For the budget meeting ' + esc(C.meetingText(m)) + '. Fixed lines (insurance, rent, software …) fill themselves from the ' + (y - 1) +
      ' fixed costs mapped to them; the %s are yours to type.</div><div class="gbud-head" style="margin:8px 0 0"><button type="button" class="gbud-btn p" data-gcb="start">Start ' + y + ' (fill fixed costs from ' + (y - 1) + ')</button>' +
      (prev.versions.length ? '<button type="button" class="gbud-btn" data-gcb="copy">📋 Copy last year\'s budget (' + (y - 1) + ')</button>' : '') + '</div></div>';
  }
  if (Y.versions.length && +y === ty && q >= 2 && !Y.reviews['Q' + q]) h += '<div class="gbud-card warn" data-gcb-review><h3>🔔 Quarterly budget review — Q' + q + ' ' + y + '</h3><div class="gbud-muted">Look at each line vs what was spent; change the %s for Q' + q + '–Q4 if needed. The earlier plan stays in the history.</div>' +
    '<div class="gbud-head" style="margin:8px 0 0"><button type="button" class="gbud-btn p" data-gcb="review">✏️ Change for Q' + q + '–Q4</button><button type="button" class="gbud-btn g" data-gcb="reviewok">✓ Reviewed — keep as is</button></div></div>';
  var ex = Y.expected || {};
  h += '<div class="gbud-card info"><div class="gbud-stats" style="margin:0"><div>Collected revenue ' + (q ? (q >= 4 && +y < ty ? y : 'so far ' + y) : y) + '<b data-gcb-rev>' + usd(c.rev) + '</b></div><div>Gross profit (collected − job costs)<b data-gcb-gp>' + usd(c.gp) + '</b></div>' +
    '<div>Expected revenue (your plan)<b>' + (has(ex.revenue) ? usd(ex.revenue) : '—') + '</b></div><div>Expected gross profit<b>' + (has(ex.gp) ? usd(ex.gp) : '—') + '</b></div></div>' +
    '<div class="gbud-muted" style="margin-top:6px">Cash basis, from Accounting\'s own records. ' + (q ? 'Quarter ' + q + ' is the current one.' : 'The year has not started — the % lines count from its first payment.') + '</div></div>';
  if (Y.versions.length) {
    h += '<div class="gbud-lines">' + c.lines.filter(function(l){ return !l.archived; }).map(function(l){ return lineCard(c.by[l.id], q); }).join('') + '</div>';
    if (c.unmapped.amount > 0) h += '<div class="gbud-card" style="margin-top:10px"><div class="gbud-muted">Costs in ' + y + ' not counted toward any line: <b>' + usd(c.unmapped.amount) + '</b> (' + c.unmapped.rows.length + ' items, job costs included). <button type="button" class="gbud-btn s" data-gcb="map">🔗 Map them</button></div></div>';
  }
  root.innerHTML = h;
}
function lineCard(o, q){
  var l = o.line, st = o.status, pct = o.pctUsed;
  var chip = !o.mapped ? '<span class="gbud-chip n">nothing mapped yet</span>' : o.budget == null ? '<span class="gbud-chip n">no budget set</span>' : st === 'red' ? '<span class="gbud-chip red">Over</span>' : st === 'amber' ? '<span class="gbud-chip amber">Near (' + pct + '%)</span>' : '<span class="gbud-chip green">Under</span>';
  var h = '<button type="button" class="gbud-line ' + (o.mapped ? st : '') + '" data-gcb-line="' + esc(l.id) + '" data-status="' + esc(o.mapped ? st : 'none') + '"><div class="gbud-lt"><b>' + esc(l.name) + '</b>' + chip + '<span class="gbud-muted">' + esc(basisText(l)) + '</span>' + autoTag(l) + '</div>';
  if (!o.mapped) return h + '<div class="gbud-muted" style="margin-top:6px">Nothing mapped yet — choose the expense categories or vendors that count here in 🔗 What counts.</div></button>';
  h += '<div class="gbud-stats"><div>' + esc(o.budgetLabel) + '<b data-v="budget">' + usd(o.budget) + '</b></div><div>Spent this year<b data-v="spent">' + usd(o.spent) + '</b></div><div>Remaining<b data-v="remaining" style="color:' + (o.remaining < 0 ? '#b91c1c' : '#0f172a') + '">' + usd(o.remaining) + '</b></div>' +
    '<div>% used<b data-v="pct">' + (pct == null ? '—' : pct + '%') + '</b></div>' + (q >= 1 && q <= 4 ? '<div>This quarter (Q' + q + ')<b data-v="qtd">' + usd(o.qtdSpent) + ' / ' + usd(o.qtdAllow) + '</b></div>' : '') + '</div>';
  if (o.budget > 0) h += '<div class="gbud-bar"><i class="' + st + '" style="width:' + Math.min(100, pct || 0) + '%"></i></div>';
  if (l.mkt) h += '<div class="gbud-bk" data-gcb-buckets>' + C.BUCKETS.map(function(b){ return '<span data-bk="' + b[0] + '">' + esc(b[1]) + ': <b>' + usd(o.buckets[b[0]]) + '</b></span>'; }).join('') + '</div>';
  return h + '</button>';
}

/* ── overlays ── */
function dlg(title, body, foot, cls){
  css(); var ov = D.createElement('div'); ov.className = 'gbud-ov' + (cls ? ' ' + cls : ''); ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="gbud-dlg" role="dialog" aria-label="' + esc(title) + '"><div class="gbud-dh"><h2>' + esc(title) + '</h2><button type="button" class="gbud-btn gbud-noprint" data-x="1">✕ Close</button></div><div class="gbud-db">' + body + '</div>' + (foot ? '<div class="gbud-df gbud-noprint">' + foot + '</div>' : '') + '</div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-x]'))) ov.remove(); });
  D.body.appendChild(ov); return ov;
}
function drill(id){
  var y = pickYear(), c = computeYear(y), o = c.by[id]; if (!o) return;
  var rows = o.items;
  dlg(o.line.name + ' — what was spent in ' + y, '<div class="gbud-muted" style="margin-bottom:8px">Staff only. Each item is a cost on file in Accounting, counted here by 🔗 What counts.</div>' + (rows.length ? '<div class="gbud-wrap"><table class="gbud-t" data-gcb-drill><thead><tr><th>Date</th><th>Vendor</th><th>What</th>' + (o.line.mkt ? '<th>Where</th>' : '') + '<th class="n">Amount</th></tr></thead><tbody>' +
    rows.map(function(r){ return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.who) + '</td><td>' + esc(r.what || r.category) + '</td>' + (o.line.mkt ? '<td>' + esc((C.BUCKETS.filter(function(b){ return b[0] === r.bucket; })[0] || ['', 'Other'])[1]) + '</td>' : '') + '<td class="n">' + usd(r.amount) + '</td></tr>'; }).join('') +
    '<tr class="tot"><td colspan="' + (o.line.mkt ? 4 : 3) + '">Total</td><td class="n">' + usd(o.spent) + '</td></tr></tbody></table></div>' : '<div class="gbud-muted">' + (o.mapped ? 'Nothing spent yet this year.' : 'Nothing mapped yet.') + '</div>'), '');
}
/* the plan editor (also the quarterly review); every save is a new dated version */
function editor(opt){
  opt = opt || {}; var y = pickYear(), Y = yrGet(y), lines = C.clone(C.current(Y)), q = curQ(y), from = opt.from || 1;
  var ex = C.clone(Y.expected || {});
  var foc = opt.focus || '';
  function rowH(l){
    var v = l.basis === 'fixed' ? l.amount : l.pct;
    return '<div class="gbud-row' + (l.archived ? ' arch' : '') + '" data-l="' + esc(l.id) + '"><input class="gbud-in" data-f="name" value="' + esc(l.name) + '" aria-label="Line name" style="flex:2 1 150px">' +
      '<select class="gbud-in" data-f="basis" aria-label="Basis">' + Object.keys(C.BASIS).map(function(k){ return '<option value="' + k + '"' + (l.basis === k ? ' selected' : '') + '>' + C.BASIS[k] + '</option>'; }).join('') + '</select>' +
      '<input class="gbud-in" data-f="val" inputmode="decimal" placeholder="' + (l.basis === 'fixed' ? '$ a year' : '%') + '" value="' + (has(v) ? esc(v) : '') + '" aria-label="' + esc(l.name) + ' amount" style="width:110px">' +
      '<label class="gbud-muted"><input type="checkbox" data-f="fixed"' + (l.fixedType ? ' checked' : '') + '> fixed cost</label>' + (l.mkt ? '<span class="gbud-muted">split %: manager <input class="gbud-in" data-f="sm" style="width:56px" value="' + esc((l.split || {}).manager == null ? '' : l.split.manager) + '"> ads <input class="gbud-in" data-f="sa" style="width:56px" value="' + esc((l.split || {}).ads == null ? '' : l.split.ads) + '"> services <input class="gbud-in" data-f="sg" style="width:56px" value="' + esc((l.split || {}).agency == null ? '' : l.split.agency) + '"></span>' : '') +
      autoTag(l) + '<button type="button" class="gbud-btn s" data-arch="' + esc(l.id) + '">' + (l.archived ? '↩ Restore' : '🗄 Archive') + '</button></div>';
  }
  function body(){ return '<div class="gbud-muted" style="margin-bottom:6px">' + (opt.kind === 'review' ? 'Quarterly review: what you change applies from Q' + from + ' on; Q1' + (from > 2 ? '–Q' + (from - 1) : '') + ' keep the plan they had.' : 'Type the %s and fixed amounts. Every save is kept as a dated version (the history shows the original plan and each change).') + '</div>' +
    '<div data-lines>' + lines.map(rowH).join('') + '</div><div class="gbud-head" style="margin-top:8px"><button type="button" class="gbud-btn s" data-add="1">＋ Add a line</button></div>' +
    '<div class="gbud-row"><span class="gbud-muted" style="flex:0 0 auto">Expected ' + y + ' (for the plan):</span><input class="gbud-in" data-x-f="revenue" inputmode="decimal" placeholder="revenue $" value="' + esc(has(ex.revenue) ? ex.revenue : '') + '" aria-label="Expected revenue"><input class="gbud-in" data-x-f="gp" inputmode="decimal" placeholder="gross profit $" value="' + esc(has(ex.gp) ? ex.gp : '') + '" aria-label="Expected gross profit"></div>'; }
  var foot = '<label class="gbud-muted">Applies from <select class="gbud-in" data-from>' + [1, 2, 3, 4].map(function(k){ return '<option value="' + k + '"' + (k === from ? ' selected' : '') + '>Q' + k + (k === 1 ? ' (whole year)' : ' on') + '</option>'; }).join('') + '</select></label>' +
    '<input class="gbud-in" data-why placeholder="Reason (optional)" aria-label="Reason" style="flex:1 1 180px"><button type="button" class="gbud-btn p" data-save="1">Save version</button><span class="gbud-msg" data-emsg></span>';
  var ov = dlg((opt.kind === 'review' ? 'Quarterly budget review — ' : 'Budget plan — ') + y, body(), foot);
  ov.setAttribute('data-gcb-editor', '1');
  function read(){
    Array.prototype.forEach.call(ov.querySelectorAll('[data-l]'), function(r){ var l = lines.filter(function(x){ return x.id === r.getAttribute('data-l'); })[0]; if (!l) return;
      var g = function(f){ var el = r.querySelector('[data-f="' + f + '"]'); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
      l.name = s(g('name')) || l.name; var nb = g('basis'), v = s(g('val'));
      l.basis = nb; if (nb === 'fixed') { var a = v === '' ? null : r2(v); if (l.auto && !l.auto.none && a !== l.auto.amount) l.override = true; if (l.auto && !l.auto.none && a === l.auto.amount) l.override = false; l.amount = a; } else l.pct = v === '' ? null : r2(v);
      l.fixedType = !!g('fixed');
      if (l.mkt) { var sp = l.split || (l.split = {}); [['sm', 'manager'], ['sa', 'ads'], ['sg', 'agency']].forEach(function(p){ var x = s(g(p[0])); sp[p[1]] = x === '' ? null : r2(x); }); } });
    Array.prototype.forEach.call(ov.querySelectorAll('[data-x-f]'), function(el){ var v = s(el.value); ex[el.getAttribute('data-x-f')] = v === '' ? null : r2(v); });
  }
  function redraw(){ ov.querySelector('.gbud-db').innerHTML = body(); }
  if (foc) later(function(){ var el = ov.querySelector('[data-l="' + foc + '"] [data-f="val"]'); if (el) try { el.focus(); } catch (e) {} }, 30);
  ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-add')) { read(); lines.push({ id: 'l' + Date.now().toString(36), name: 'New line', basis: 'fixed', pct: null, amount: null, mkt: false, fixedType: false, archived: false }); redraw(); return; }
    if (b.hasAttribute('data-arch')) { read(); var l = lines.filter(function(x){ return x.id === b.getAttribute('data-arch'); })[0]; if (l) l.archived = !l.archived; redraw(); return; }
    if (b.hasAttribute('data-save')) {
      read(); var fr = +ov.querySelector('[data-from]').value || 1, why = s(ov.querySelector('[data-why]').value);
      var bad = lines.filter(function(l){ return l.basis !== 'fixed' && has(l.pct) && (num(l.pct) < 0 || num(l.pct) > 100); })[0];
      if (bad) { ov.querySelector('[data-emsg]').textContent = bad.name + ': a % between 0 and 100.'; return; }
      b.disabled = true; ov.querySelector('[data-emsg]').textContent = 'Saving…';
      var kind = opt.kind === 'review' ? 'review' : (lines.some(function(l){ return l.override; }) && why === '' ? 'edit' : 'edit');
      save(function(d){ var R = yrRec(d, y); R.versions.push({ id: 'v' + Date.now().toString(36), at: new Date().toISOString(), by: me(), reason: why, from: fr, kind: kind, lines: lines });
        R.expected = ex; if (opt.kind === 'review' && opt.q) R.reviews['Q' + opt.q] = { at: new Date().toISOString(), by: me(), changed: true }; }, 'Budget ' + y + ': ' + (opt.kind === 'review' ? 'quarterly review' : 'plan changed') + (why ? ' — ' + why : ''))
        .then(function(ok){ if (ok) ov.remove(); else { b.disabled = false; ov.querySelector('[data-emsg]').textContent = '⚠ Not saved — try again.'; } });
    }
  });
  return ov;
}
function startYear(copy){
  var y = pickYear(), lastRows = lastYearRows(y);
  return save(function(d){
    var R = yrRec(d, y); if (R.versions.length) return false;
    var base = C.defaultLines(), prev = d.years[String(y - 1)];
    if (copy && prev && arr(prev.versions).length) base = C.clone(C.current(prev)).map(function(l){ l.copied = l.basis === 'fixed' && has(l.amount); delete l.auto; l.override = false; return l; });
    var lines = C.prefill(base, lastRows, d.map, d.fixed, y - 1);
    if (copy && prev && prev.expected) R.expected = C.clone(prev.expected);
    R.versions.push({ id: 'v' + Date.now().toString(36), at: new Date().toISOString(), by: me(), reason: copy ? 'Copied from ' + (y - 1) : 'Yearly setup', from: 1, kind: copy ? 'copy' : 'setup', lines: lines });
  }, copy ? 'Budget ' + y + ' started from ' + (y - 1) + '\'s budget' : 'Budget ' + y + ' started');
}
function refill(){
  var y = pickYear(), lastRows = lastYearRows(y);
  return save(function(d){ var R = yrRec(d, y); if (!R.versions.length) return false;
    var cur = C.clone(C.current(R)), keep = {}; cur.forEach(function(l){ if (l.override) keep[l.id] = l; });
    var lines = C.prefill(cur.map(function(l){ if (l.auto && l.auto.none) return l; return l; }), lastRows, d.map, d.fixed, y - 1).map(function(l){ return keep[l.id] ? Object.assign(l, { amount: keep[l.id].amount, override: true }) : l; });
    R.versions.push({ id: 'v' + Date.now().toString(36), at: new Date().toISOString(), by: me(), reason: 'Fixed lines re-filled from ' + (y - 1), from: 1, kind: 'refill', lines: lines }); }, 'Budget ' + y + ': fixed lines re-filled');
}
/* 🔗 what counts toward each line */
function mapper(){
  var y = pickYear(), d = S.data || blank(), lines = C.current(yrGet(y)).filter(function(l){ return !l.archived; }); if (!lines.length) lines = C.defaultLines();
  var M = C.clone(d.map), rows = costRows(pnl({ from: y + '-01-01', to: y + '-12-31' })).concat(lastYearRows(y));
  var cats = {}, vens = {}; rows.forEach(function(r){ if (s(r.category)) cats[s(r.category)] = (cats[s(r.category)] || 0) + num(r.amount); if (s(r.who)) vens[s(r.who)] = (vens[s(r.who)] || 0) + num(r.amount); });
  var SUG = [[/advertis|marketing|google ?ads|facebook|meta|instagram|angi|thumbtack|nextdoor|yelp|lsa/i, 'mkt', 'ads'], [/agency|seo|website|web design|marketing services/i, 'mkt', 'agency'], [/rent|lease/i, 'rent'], [/utilit|electric|water|gas co|internet|phone/i, 'util'],
    [/insur/i, 'ins'], [/fuel|gas\b|vehicle|truck|auto/i, 'veh'], [/software|office|subscription|supplies/i, 'soft'], [/accounting|legal|attorney|cpa|professional/i, 'prof'], [/tool|equipment/i, 'tools']];
  function suggest(name){ for (var i = 0; i < SUG.length; i++) if (SUG[i][0].test(name)) return SUG[i]; return null; }
  function lineOpts(v){ return lines.map(function(l){ return '<option value="' + esc(l.id) + '"' + (l.id === v ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join(''); }
  function rowH(r, i){ var ln = lines.filter(function(l){ return l.id === r.line; })[0];
    return '<div class="gbud-row' + (r.archived ? ' arch' : '') + '" data-i="' + i + '"><select class="gbud-in" data-f="line" aria-label="Budget line">' + lineOpts(r.line) + '</select><select class="gbud-in" data-f="by" aria-label="Match by"><option value="category"' + (r.by !== 'vendor' ? ' selected' : '') + '>Expense category is</option><option value="vendor"' + (r.by === 'vendor' ? ' selected' : '') + '>Vendor / payee contains</option></select>' +
      '<input class="gbud-in" data-f="value" list="gbud-dl" value="' + esc(r.value) + '" aria-label="Category or vendor" style="flex:2 1 160px">' + (ln && ln.mkt ? '<select class="gbud-in" data-f="bucket" aria-label="Where the money goes">' + C.BUCKETS.map(function(b){ return '<option value="' + b[0] + '"' + ((r.bucket || 'other') === b[0] ? ' selected' : '') + '>' + b[1] + '</option>'; }).join('') + '</select>' : '') +
      '<button type="button" class="gbud-btn s" data-arch="' + i + '">' + (r.archived ? '↩ Restore' : '🗄 Archive') + '</button></div>'; }
  function body(){
    var mapped = function(name, by){ return M.some(function(r){ return !r.archived && r.by === by && C.nk(r.value) === C.nk(name); }); };
    var top = Object.keys(cats).map(function(k){ return { by: 'category', v: k, a: cats[k] }; }).concat(Object.keys(vens).map(function(k){ return { by: 'vendor', v: k, a: vens[k] }; }))
      .filter(function(x){ return !mapped(x.v, x.by); }).sort(function(a, b){ return b.a - a.a; }).slice(0, 18);
    return '<div class="gbud-muted" style="margin-bottom:6px">Which costs count toward each line. A cost counts once: vendor rules first, then category. For Marketing, say where the money goes (manager, ads, services / agencies). Archived rules are kept.</div>' +
      '<datalist id="gbud-dl">' + Object.keys(cats).concat(Object.keys(vens)).map(function(k){ return '<option value="' + esc(k) + '">'; }).join('') + '</datalist>' +
      '<div data-rules>' + M.map(rowH).join('') + '</div><div class="gbud-head" style="margin-top:8px"><button type="button" class="gbud-btn s" data-add="1">＋ Add a rule</button></div>' +
      (top.length ? '<h3 style="font-size:13px;margin:10px 0 4px">On file in ' + (y - 1) + '–' + y + ', not counted yet</h3>' + top.map(function(x){ var g = suggest(x.v); return '<div class="gbud-row"><span style="flex:2 1 180px">' + (x.by === 'vendor' ? '🏷 ' : '📁 ') + esc(x.v) + ' <span class="gbud-muted">' + usd(x.a) + '</span></span><button type="button" class="gbud-btn s" data-sug="' + esc(x.by) + '|' + esc(x.v) + '|' + esc(g ? g[1] : '') + '|' + esc(g ? g[2] || '' : '') + '">＋ Map' + (g ? ' to ' + esc((lines.filter(function(l){ return l.id === g[1]; })[0] || {}).name || '') : '') + '</button></div>'; }).join('') : '');
  }
  var ov = dlg('🔗 What counts toward each line', body(), '<button type="button" class="gbud-btn p" data-save="1">Save</button><span class="gbud-msg" data-emsg></span>');
  ov.setAttribute('data-gcb-mapper', '1');
  function read(){ Array.prototype.forEach.call(ov.querySelectorAll('[data-i]'), function(el){ var r = M[+el.getAttribute('data-i')]; if (!r) return; ['line', 'by', 'value', 'bucket'].forEach(function(f){ var x = el.querySelector('[data-f="' + f + '"]'); if (x) r[f] = s(x.value); }); }); }
  function redraw(){ ov.querySelector('.gbud-db').innerHTML = body(); }
  ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-add')) { read(); M.push({ id: 'm' + Date.now().toString(36) + M.length, line: lines[0].id, by: 'category', value: '', bucket: 'other', at: new Date().toISOString(), by_: me() }); redraw(); return; }
    if (b.hasAttribute('data-sug')) { read(); var p = b.getAttribute('data-sug').split('|'); M.push({ id: 'm' + Date.now().toString(36) + M.length, line: p[2] || lines[0].id, by: p[0], value: p[1], bucket: p[3] || 'other', at: new Date().toISOString(), by_: me() }); redraw(); return; }
    if (b.hasAttribute('data-arch')) { read(); var r = M[+b.getAttribute('data-arch')]; if (r) { r.archived = !r.archived; r.archivedAt = r.archived ? new Date().toISOString() : ''; } redraw(); return; }
    if (b.hasAttribute('data-save')) { read(); b.disabled = true; ov.querySelector('[data-emsg]').textContent = 'Saving…';
      var keep = M.filter(function(r){ return s(r.value) || r.archived; });
      save(function(dd){ var ids = {}; keep.forEach(function(r){ ids[r.id] = 1; }); dd.map = keep.concat(dd.map.filter(function(r){ return !ids[r.id] && !M.some(function(x){ return x.id === r.id; }); })); }, 'Budget mapping changed (' + keep.filter(function(r){ return !r.archived; }).length + ' rules)')
        .then(function(ok){ if (ok) ov.remove(); else { b.disabled = false; ov.querySelector('[data-emsg]').textContent = '⚠ Not saved — try again.'; } }); }
  });
  return ov;
}
/* 📌 what counts as a fixed cost */
function fixer(){
  var y = pickYear(), F = C.clone((S.data || blank()).fixed);
  function body(){ return '<div class="gbud-muted" style="margin-bottom:6px">A cost is fixed when its record says it is recurring, or its expense category / vendor is on this list. Starting a year fills each fixed line with last year\'s fixed costs mapped to it.</div><div data-rules>' +
    F.map(function(r, i){ return '<div class="gbud-row' + (r.archived ? ' arch' : '') + '" data-i="' + i + '"><select class="gbud-in" data-f="by"><option value="category"' + (r.by !== 'vendor' ? ' selected' : '') + '>Expense category is</option><option value="vendor"' + (r.by === 'vendor' ? ' selected' : '') + '>Vendor / payee contains</option></select><input class="gbud-in" data-f="value" value="' + esc(r.value) + '" aria-label="Category or vendor" style="flex:2 1 160px"><button type="button" class="gbud-btn s" data-arch="' + i + '">' + (r.archived ? '↩ Restore' : '🗄 Archive') + '</button></div>'; }).join('') +
    '</div><div class="gbud-head" style="margin-top:8px"><button type="button" class="gbud-btn s" data-add="1">＋ Add</button>' + (yrGet(y).versions.length ? '<button type="button" class="gbud-btn s" data-refill="1">↻ Re-fill ' + y + '\'s fixed lines from ' + (y - 1) + '</button>' : '') + '</div>'; }
  var ov = dlg('📌 Fixed costs', body(), '<button type="button" class="gbud-btn p" data-save="1">Save</button><span class="gbud-msg" data-emsg></span>');
  function read(){ Array.prototype.forEach.call(ov.querySelectorAll('[data-i]'), function(el){ var r = F[+el.getAttribute('data-i')]; if (!r) return; r.by = el.querySelector('[data-f="by"]').value; r.value = s(el.querySelector('[data-f="value"]').value); }); }
  ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-add')) { read(); F.push({ id: 'f' + Date.now().toString(36) + F.length, by: 'category', value: '' }); ov.querySelector('.gbud-db').innerHTML = body(); return; }
    if (b.hasAttribute('data-arch')) { read(); var r = F[+b.getAttribute('data-arch')]; if (r) r.archived = !r.archived; ov.querySelector('.gbud-db').innerHTML = body(); return; }
    if (b.hasAttribute('data-refill')) { b.disabled = true; refill().then(function(){ ov.remove(); }); return; }
    if (b.hasAttribute('data-save')) { read(); b.disabled = true; var keep = F.filter(function(r){ return s(r.value) || r.archived; });
      save(function(dd){ dd.fixed = keep; }, 'Fixed-cost list changed').then(function(ok){ if (ok) ov.remove(); else { b.disabled = false; ov.querySelector('[data-emsg]').textContent = '⚠ Not saved — try again.'; } }); }
  });
}
/* 📜 the year's versions: original plan vs revised, who / when / why */
function history(){
  var y = pickYear(), Y = yrGet(y), V = Y.versions;
  var h = '';
  if (!V.length) h = '<div class="gbud-muted">No ' + y + ' budget yet.</div>';
  else {
    var o = V[0].lines, n = V[V.length - 1].lines, N = {}; n.forEach(function(l){ N[l.id] = l; });
    var dv = function(l){ return l ? (l.archived ? 'archived' : basisText(l)) : '—'; };
    h += '<h3 style="font-size:13px;margin:0 0 6px">Original plan vs revised</h3><div class="gbud-wrap"><table class="gbud-t" data-gcb-ovr><thead><tr><th>Line</th><th>Original (' + esc(C.nice(V[0].at.slice(0, 10))) + ')</th><th>Now</th></tr></thead><tbody>' +
      o.concat(n.filter(function(l){ return !o.some(function(x){ return x.id === l.id; }); })).map(function(l){ var a = o.filter(function(x){ return x.id === l.id; })[0]; return '<tr><td>' + esc((N[l.id] || l).name) + '</td><td>' + esc(dv(a)) + '</td><td>' + esc(dv(N[l.id])) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<h3 style="font-size:13px;margin:12px 0 6px">Versions (' + V.length + ')</h3>' + V.map(function(v, i){ var ch = i ? C.diff(V[i - 1].lines, v.lines) : ['first plan']; return '<div class="gbud-row" data-gcb-ver="' + i + '" style="display:block"><b>v' + (i + 1) + '</b> · ' + esc(new Date(v.at).toLocaleString('en-US')) + ' · ' + esc(v.by) + ' · ' + esc(v.kind) + ' · from Q' + (v.from || 1) + (v.reason ? ' · “' + esc(v.reason) + '”' : '') + '<div class="gbud-muted">' + esc(ch.join(' · ') || 'no change in the lines (expected revenue / split)') + '</div></div>'; }).join('');
  }
  var rv = Object.keys(Y.reviews || {}).sort(); if (rv.length) h += '<h3 style="font-size:13px;margin:12px 0 6px">Quarterly reviews</h3>' + rv.map(function(k){ var r = Y.reviews[k]; return '<div class="gbud-muted">' + esc(k) + ': ' + esc(r.by) + ', ' + esc(new Date(r.at).toLocaleDateString('en-US')) + (r.changed ? ' — changed' : ' — kept as is') + '</div>'; }).join('');
  var m = C.meeting(y, Y.extra);
  h += '<h3 style="font-size:13px;margin:12px 0 6px">Budget meeting ' + y + '</h3><div class="gbud-muted">' + esc(C.meetingText(m)) + '</div><div class="gbud-row"><input class="gbud-in" data-xs="label" placeholder="Extra session (e.g. Office manager)"><input class="gbud-in" data-xs="time" placeholder="Time, e.g. 11:00 AM" style="width:130px"><button type="button" class="gbud-btn s" data-xadd="1">＋ Add a session to ' + y + '</button></div>';
  var ov = dlg('📜 History — ' + y, h, '');
  ov.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-xadd]'); if (!b) return;
    var lb = s(ov.querySelector('[data-xs="label"]').value), tm = s(ov.querySelector('[data-xs="time"]').value); if (!lb || !tm) { b.textContent = 'Type a name and a time first'; return; }
    save(function(d){ yrRec(d, y).extra.push({ id: 'x' + Date.now().toString(36), time: tm, role: 'admin', label: lb, at: new Date().toISOString(), by: me() }); }, 'Budget meeting ' + y + ': session added — ' + lb).then(function(ok){ if (ok) { ensureMeetings(); ov.remove(); } }); });
}
/* 📄 the plan spelled out (printable) */
function planView(){
  var y = pickYear(), Y = yrGet(y), P = C.plan(Y), m = C.meeting(y, Y.extra);
  var row = function(r){ return '<tr data-gcb-prow="' + esc(r.id) + '"><td>' + esc(r.name) + autoTag(r.line) + '</td><td>' + esc(basisText(r.line)) + '</td>' + r.q.map(function(x){ return '<td class="n">' + usd(x) + '</td>'; }).join('') + '<td class="n" data-v="year">' + (r.year == null ? '<span class="gbud-need">needs ' + (r.fixed ? 'amount' : (r.line.basis === 'pct_gp' ? 'expected gross profit' : 'expected revenue') + (has(r.pct) ? '' : ' / %')) + '</span>' : usd(r.year)) + '</td></tr>'; };
  var tot = function(l, t, k){ return '<tr class="tot" data-gcb-ptot="' + k + '"><td colspan="2">' + l + '</td>' + t.slice(0, 4).map(function(x){ return '<td class="n">' + usd(x) + '</td>'; }).join('') + '<td class="n" data-v="year">' + usd(t[4]) + '</td></tr>'; };
  var head = '<thead><tr><th>Line</th><th>Budget</th><th class="n">Q1</th><th class="n">Q2</th><th class="n">Q3</th><th class="n">Q4</th><th class="n">Year</th></tr></thead>';
  var fx = P.rows.filter(function(r){ return r.fixed; }), vr = P.rows.filter(function(r){ return !r.fixed; });
  var h = '<div class="gbud-muted" style="margin-bottom:8px">GrayCo — staff only (owners). Budget meeting ' + esc(C.meetingText(m)) + '. Fixed lines as typed / filled from ' + (y - 1) + ' fixed costs; % lines × the expected ' + y + ' revenue / gross profit ÷ 4 a quarter (the plan in force each quarter).</div>';
  if (!Y.versions.length) h += '<div class="gbud-muted">No ' + y + ' budget yet — start it on the Budgets tab.</div>';
  else {
    h += '<div class="gbud-wrap"><table class="gbud-t" data-gcb-plan>' + head + '<tbody><tr><td colspan="7"><b>Fixed costs</b></td></tr>' + fx.map(row).join('') + tot('Fixed costs total', P.fixed, 'fixed') +
      '<tr><td colspan="7"><b>% lines (variable)</b></td></tr>' + vr.map(row).join('') + tot('% lines total', P.variable, 'variable') + tot('Total overhead budget', P.total, 'total') + '</tbody></table></div>';
    h += '<div class="gbud-stats" style="margin-top:10px"><div>Expected revenue<b data-gcb-px="rev">' + usd(P.revenue) + '</b></div><div>Expected gross profit<b data-gcb-px="gp">' + usd(P.gp) + '</b></div><div>Total overhead budget<b data-gcb-px="oh">' + usd(P.total[4]) + '</b></div><div>Profit left (gross profit − overhead)<b data-gcb-px="left">' + (P.profitLeft == null ? 'enter expected gross profit' : usd(P.profitLeft)) + '</b></div></div>';
    P.marketing.forEach(function(mk){ h += '<h3 style="font-size:13px;margin:12px 0 6px">' + esc(mk.name) + ' plan — where the money goes</h3><div class="gbud-wrap"><table class="gbud-t" data-gcb-mkplan><thead><tr><th>Part</th><th class="n">Split</th><th class="n">Year $</th></tr></thead><tbody>' +
      mk.parts.map(function(p){ return '<tr><td>' + esc(p.l) + '</td><td class="n">' + (p.pct == null ? '—' : p.pct + '%') + '</td><td class="n">' + usd(p.amount) + '</td></tr>'; }).join('') + '<tr class="tot"><td>Total</td><td class="n">100%</td><td class="n">' + usd(mk.year) + '</td></tr></tbody></table></div>'; });
  }
  var ov = dlg('📄 Budget plan ' + y, h, '<button type="button" class="gbud-btn p" data-print="1">🖨 Print / PDF</button>', 'plan');
  ov.setAttribute('data-gcb-planview', '1');
  ov.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-print]'); if (!b) return; D.body.classList.add('gbud-printing'); try { W.print(); } catch (x) {} later(function(){ D.body.classList.remove('gbud-printing'); }, 500); });
}
function csv(){
  var y = pickYear(), c = computeYear(y), out = [['Line', 'Budget', 'Budget $ (so far / year)', 'Spent ' + y, 'Remaining', '% used', 'Status']];
  c.lines.filter(function(l){ return !l.archived; }).forEach(function(l){ var o = c.by[l.id]; out.push([l.name, basisText(l), o.budget == null ? '' : o.budget, o.mapped ? o.spent : 'nothing mapped yet', o.remaining == null ? '' : o.remaining, o.pctUsed == null ? '' : o.pctUsed, o.status]); });
  return out;
}

D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var root = t.closest('#gbud-root'); if (!root) return;
  var b = t.closest('[data-gcb],[data-gcb-line]'); if (!b) return;
  if (!canSee()) return;
  var a = b.getAttribute('data-gcb'); S.msg = '';
  if (b.hasAttribute('data-gcb-line')) { drill(b.getAttribute('data-gcb-line')); return; }
  if (a === 'plan') planView(); else if (a === 'edit') editor(); else if (a === 'map') mapper(); else if (a === 'fixed') fixer(); else if (a === 'hist') history();
  else if (a === 'start') { b.disabled = true; startYear(false); } else if (a === 'copy') { b.disabled = true; startYear(true); }
  else if (a === 'review') { var q = curQ(pickYear()); editor({ kind: 'review', from: q, q: q }); }
  else if (a === 'reviewok') { var y = pickYear(), q2 = curQ(y); b.disabled = true; save(function(d){ yrRec(d, y).reviews['Q' + q2] = { at: new Date().toISOString(), by: me(), changed: false }; }, 'Budget ' + y + ': Q' + q2 + ' reviewed, kept as is'); }
}, true);
D.addEventListener('change', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-gcb') === 'year' && t.closest('#gbud-root')) { S.year = +t.value; S.msg = ''; paint(); } }, true);

/* open from anywhere (the admin's Home button, ⚙ Admin) */
function open(){
  if (!canSee()) return false;
  var go = function(){ try { if (typeof W._gcAcctSetTab === 'function' && D.getElementById('gck-root')) { W._gcAcctSetTab('k_bud'); return true; } } catch (e) {} return false; };
  if (go()) return true;
  try { if (typeof W._setView === 'function') W._setView('taxcenter'); } catch (e) {}
  (function tryN(n){ if (go() || n > 40) return; later(function(){ tryN(n + 1); }, 150); })(0);
  return true;
}
/* ⚙ Admin → Admin settings: a 💰 Budgets card (admins only — the office's cut list leaves it out) */
try { if (typeof W._gcAdmAddSection === 'function') W._gcAdmAddSection({ id: 'budgets', after: 'pay', ic: '💰', t: 'Budgets', d: 'Yearly overhead budgets, quarterly reviews, the budget plan', rows: [], count: function(){ return 'Accounting'; },
  render: function(box){ box.innerHTML = canSee() ? '<p style="font-size:13px;color:#475569">The yearly budget per overhead line, what is spent against it, the quarterly review and the 📄 budget plan live in Accounting → 💰 Budgets.</p><button type="button" class="gc-adm-btn" data-gcb-open="1">💰 Open Budgets</button>' : '<p>Budgets are for the owners.</p>';
    var bt = box.querySelector('[data-gcb-open]'); if (bt) bt.onclick = function(){ open(); }; } }); } catch (e) {}

W._gcBudgets = { canSee: canSee, open: open, mount: mount, load: load, data: function(){ return S.data; }, compute: computeYear, plan: function(y){ return C.plan(yrGet(y || pickYear())); }, notices: notices,
  ensureMeetings: ensureMeetings, meetingEntries: meetingEntries, csv: csv, core: CORE, state: function(){ return { loaded: S.loaded, year: pickYear(), err: S.err, msg: S.msg }; }, _setYear: function(y){ S.year = +y; paint(); } };
try { console.log('[GC] 💰 Budgets (patch BUDGETS): Accounting → 💰 Budgets, admins only — _gcBudgets.state()'); } catch (e) {}
})(window, document);
