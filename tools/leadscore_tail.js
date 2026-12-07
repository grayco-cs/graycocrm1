/* __GC_PATCH_LEADSCORE__ — 📊 LEAD SCOREBOARD (owner 12/7: "Lead scoreboard — shows which lead sources actually turn into signed
   jobs and how fast each PM follows up. You can see where to spend marketing money and who needs a nudge.")
   Who: an admin / owner (sources + people); the marketing role (the people list's Marketing role, or the Marketing Manager profile)
   sees the sources part only; everyone else (a PM, an estimator, the office …) cannot open it. By role, never by a name.
   Where: Leads → the views row "📊 Lead scoreboard" (admins), and 📣 Marketing → its home, 📊 Dashboard and 📈 My leads (admins + marketing).
   What: the numbers of window.__gcLeadScore (netlify/functions/_lib/leadscore.js, the block above) over the leads that arrived in
   the last 30 / 90 / 365 days or the custom dates — 🏠 residential, 🏗 commercial bids or all; sort by any column (click its
   heading); the best / worst of a column are marked; click any number → the leads behind it (the same count) under the table.
   Fast: computed from what this computer already has (no cloud read, except the Marketing Manager's one server answer, which has
   no names), only when it is opened or the range changes, and remembered until the data changes. Nothing is written anywhere.
   API: window._gcLeadScore = { open(o), close(), gate(), result(), list(tbl, key, metric), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_LEADSCORE__) return; W.__GC_PATCH_LEADSCORE__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null || !isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
function money2(n){ return n == null || !isFinite(n) ? '—' : '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function pct(n){ return n == null || !isFinite(n) ? '—' : n + '%'; }
function lsGet(k){ try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
function crm(){ return W._crm || {}; }
function core(){ return W.__gcLeadScore; }

/* ── who may open it (role, never a name) ── */
function myEmail(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function meUser(){ var e = myEmail(), g = lsGet('grayco_user'); return arr(crm().users).filter(function(u){ return (e && low(u.email) === e) || (!e && g && s(u.name) === g); })[0] || null; }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function viewAs(){ try { return s(W._gcRP && W._gcRP.viewAs && W._gcRP.viewAs()); } catch (e) { return ''; } }
function mmProfile(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function gate(){
  var va = viewAs(), u = meUser(), role = s(u && [u.role, u.title, u.profile].join(' '));
  var admin = realAdmin() && !va, mm = !admin && mmProfile();
  var marketing = !admin && (mm || (va ? /market/i.test(va) : /market/i.test(role)));
  return { admin: admin, marketing: marketing, mm: mm, ok: admin || marketing, people: admin };
}

/* ── state ── */
var UI = { days: +lsGet('gc_lsc_days') || 90, from: '', to: '', seg: /^(res|com|all)$/.test(lsGet('gc_lsc_seg')) ? lsGet('gc_lsc_seg') : 'res',
  sortS: { col: 'leads', dir: -1 }, sortP: { col: 'assigned', dir: -1 }, list: null, busy: false, err: '', res: null, ms: 0 };
var CACHE = { key: '', refs: null, res: null }, SRV = {};
var T0 = Date.now();
function rangeArgs(){ return UI.from && UI.to ? { from: UI.from, to: UI.to } : { days: UI.days }; }
function localData(){
  var c = crm(), X = W._gcMktExt, MK = X && X.MK, spend = [], fix = {};
  try { if (MK) { spend = MK.all('spend'); MK.all('srcfix').forEach(function(r){ if (r && r.key && r.channel) fix[r.key] = r.channel; }); } } catch (e) {}
  var leads = arr(c.leads); if (!leads.length) leads = arr(W.__gcLeadsLive);
  var LW = W._gcLeadWatchCore;
  return { leads: leads, projects: arr(c.projects), estimates: arr(W._gcEstimatesState), invs: arr(c.invoices), users: arr(c.users), expenses: arr(c.expenses), spend: spend, srcfix: fix,
    normSource: X && X.M && X.M.normSource, isBid: typeof W._gcIsBidLead === 'function' ? W._gcIsBidLead : null,
    contractOf: typeof W._gcContractWithCOs === 'function' ? function(p){ return W._gcContractWithCOs(p.id); } : null,
    needsContact: LW && typeof LW.needsContact === 'function' ? function(l){ return LW.needsContact(l); } : null };
}
function sameRefs(a, b){ if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
/* compute (or reuse): the answer is remembered until a list it reads changes (another array) or the range / view changes */
function compute(){
  var g = gate(); if (!g.ok) return Promise.reject(new Error('not allowed'));
  var a = rangeArgs(), key = JSON.stringify([a, UI.seg, g.people ? 'all' : 'src', new Date().toDateString()]);
  if (g.mm) {
    var k2 = key; if (SRV[k2]) return Promise.resolve(SRV[k2]);
    if (!W._gcMMData || !W._gcMMData.call) return Promise.reject(new Error('the marketing connection is not loaded'));
    return W._gcMMData.call(Object.assign({ op: 'mm_leadscore', segment: UI.seg }, a)).then(function(j){ if (!j || !j.ok) throw new Error((j && j.error) || 'the server did not answer'); SRV[k2] = j; return j; });
  }
  var d = localData(), refs = [d.leads, d.projects, d.estimates, d.invs, d.users, d.expenses, d.leads.length, d.projects.length, d.spend.length, JSON.stringify(d.srcfix).length];
  if (CACHE.res && CACHE.key === key && sameRefs(CACHE.refs, refs)) return Promise.resolve(CACHE.res);
  var t0 = Date.now();
  var res = core().compute(Object.assign(d, a, { segment: UI.seg, sourcesOnly: !g.people }));
  UI.ms = Date.now() - t0;
  CACHE = { key: key, refs: refs, res: res };
  return Promise.resolve(res);
}
function refresh(){
  var box = body(); if (!box) return;
  UI.busy = true; UI.err = ''; paint();
  var wait = UI.pull || Promise.resolve(); UI.pull = null;   /* the ad spend first (once, on open), then the numbers */
  wait.then(function(){ ST.call(W, function(){   /* the "Working…" line paints first */
    if (!D.getElementById('gc-lsc-ov')) { UI.busy = false; return; }
    var p; try { p = compute(); } catch (e) { p = Promise.reject(e); }
    p.then(function(r){ UI.res = r; UI.busy = false; paint(); }, function(e){ UI.busy = false; UI.err = s(e && e.message || e); paint(); });
  }, 30); });
}

/* ── drawing ── */
var SRC_COLS = [['source', 'Source', 0], ['leads', 'Leads', 'leads'], ['appts', 'Appointments', 'appts'], ['ests', 'Estimates sent', 'ests'], ['signed', 'Signed jobs', 'signed'], ['closeRate', 'Close rate', 'decided'],
  ['revenue', 'Signed revenue', 'signed'], ['avgJob', 'Avg job size', 'signed'], ['spend', 'Spend', 'spend'], ['cpl', 'Cost / lead', 'leads'], ['cps', 'Cost / signed job', 'signed'], ['roas', 'Return (revenue ÷ spend)', 'signed']];
var PPL_COLS = [['name', 'PM / estimator', 0], ['assigned', 'Leads assigned', 'assigned'], ['medianH', 'Median first contact', 'contacted'], ['avgH', 'Average first contact', 'contacted'], ['pct1h', 'Contacted ≤ 1 h', 'in1h'],
  ['pctSameDay', 'Contacted same day', 'sameDay'], ['notYet', 'Not contacted yet', 'notYet'], ['overdue', 'Follow-ups overdue now', 'overdue'], ['ests', 'Estimates sent', 'ests'], ['closeRate', 'Close rate', 'decided'], ['revenue', 'Signed revenue', 'signed'], ['nudge', '', 0]];
var HOW = {
  leads: 'Leads that arrived in the period (Memphis days) — the Marketing Dashboard\'s marketing leads: no tests, duplicates, deleted / merged / cleaned-up leads, imported copies, or Google LSA leads marked bad or not marked yet. A job typed in with no lead in front of it counts as a lead.',
  appts: 'An appointment on the lead, or it got to Site Visit or further (an estimate sent or signed counts too: each step includes the next).',
  ests: 'An estimate / proposal sent: the date on the lead or its job, an estimate marked sent / approved for it, the stage Estimate Sent / Negotiating — or signed.',
  signed: 'The lead became a job that is approved / active / completed, or it is marked won (the Dashboard\'s "won").',
  closeRate: 'Signed ÷ decided (signed + lost) of the period\'s leads. The clean-up\'s closes (stale, duplicate, spam) are not losses; open leads are not in it.',
  revenue: 'The contract value of the signed jobs (contract + approved change orders; what was invoiced when there is no contract amount).',
  spend: 'The source\'s 💵 Ad spend lines, the Google Ads / Meta pulls and advertising charges in Expenses. A month partly inside the period counts for its days inside it.',
  contact: 'From the lead log: the first call / text / e-mail / visit logged on the lead after it was assigned (or after it arrived, when it has no assignment time), ✅ Contacted, or a booked appointment. Bid invitations are not counted.',
  overdue: 'Open leads assigned to the person whose follow-up date is before today (the PM Home rule) — every open lead, not only the period\'s.'
};
function q(t){ return '<details class="lsc-q"><summary aria-label="Where this number comes from">?</summary><div>' + esc(t) + '</div></details>'; }
function hrs(h){ var C = core(); return C ? C.hrs(h) : String(h); }
function cellVal(tbl, c, x, R){
  var v = x[c];
  if (tbl === 'ppl') {
    if (c === 'medianH' || c === 'avgH') return v == null ? (x.contactable ? 'none yet' : '—') : hrs(v);
    if (c === 'pct1h' || c === 'pctSameDay' || c === 'closeRate') return pct(v);
    if (c === 'revenue') return money(v);
    return v == null ? '—' : String(v);
  }
  if (c === 'closeRate') return pct(v);
  if (c === 'revenue' || c === 'avgJob' || c === 'cps') return R.money ? money(v) : (c === 'cps' ? money(v) : 'hidden');
  if (c === 'spend') return x.spend ? money(v) : (UI.seg === 'com' ? '—' : 'no spend data');
  if (c === 'cpl') return money2(v);
  if (c === 'roas') return v == null ? '—' : v + '×';
  return v == null ? '—' : String(v);
}
function cmp(col, dir){ return function(a, b){ var x = a[col], y = b[col]; if (typeof x === 'string' || typeof y === 'string') return dir * (s(x) < s(y) ? -1 : s(x) > s(y) ? 1 : 0);
  var nx = x == null, ny = y == null; if (nx || ny) return nx - ny; return dir * (x - y); }; }
function table(tbl, R){
  var isP = tbl === 'ppl', cols = isP ? PPL_COLS : SRC_COLS, so = isP ? UI.sortP : UI.sortS;
  var rows = (isP ? R.people.rows : R.sources.rows).slice().sort(cmp(so.col, so.dir));
  var tot = isP ? null : R.sources.total, best = isP ? {} : R.sources.best, worst = isP ? {} : R.sources.worst;
  var h = '<div class="lsc-scroll"><table class="lsc-t" data-lsc-tbl="' + tbl + '"><thead><tr>' + cols.map(function(c){
    if (!c[1]) return '<th></th>';
    var on = so.col === c[0];
    return '<th><button type="button" data-lsc-sort="' + tbl + '|' + c[0] + '" class="' + (on ? 'on' : '') + '" aria-sort="' + (on ? (so.dir > 0 ? 'ascending' : 'descending') : 'none') + '" title="Sort by ' + esc(c[1]) + '">' + esc(c[1]) + (on ? (so.dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>'; }).join('') + '</tr></thead><tbody>';
  function tr(x, isTot){
    return '<tr data-lsc-row="' + esc(x.key) + '"' + (isTot ? ' class="lsc-tot"' : x.nudge ? ' class="lsc-nudge"' : '') + '>' + cols.map(function(c){
      var col = c[0];
      if (col === 'source' || col === 'name') return '<td class="lsc-name"><b>' + esc(x[col]) + '</b>' + (isP && x.role ? '<div class="lsc-mut">' + esc(x.role) + '</div>' : '') + '</td>';
      if (col === 'nudge') return '<td>' + (x.nudge ? '<button type="button" class="lsc-chip" data-lsc-l="ppl|' + esc(x.key) + '|' + (x.overdue ? 'overdue' : x.ids.slow.length ? 'slow' : 'notYet') + '" title="' + esc(x.nudge) + '">👋 needs a nudge</button><div class="lsc-mut">' + esc(x.nudge) + '</div>' : '') + '</td>';
      var txt = cellVal(tbl, col, x, R), m = c[2], cls = !isTot && best[col] === x.key ? ' lsc-best' : !isTot && worst[col] === x.key ? ' lsc-worst' : '', mark = cls === ' lsc-best' ? ' title="Best in this column"' : cls === ' lsc-worst' ? ' title="Worst in this column"' : '';
      var n = m === 'spend' ? (x.spend ? 1 : 0) : m ? (x.ids[m] || []).length : 0;
      var inner = n && txt !== 'hidden' ? '<button type="button" class="lsc-n" data-lsc-l="' + tbl + '|' + esc(x.key) + '|' + m + '">' + esc(txt) + '</button>' : esc(txt);
      return '<td class="lsc-c' + cls + '"' + mark + '>' + inner + (cls === ' lsc-best' ? ' <span class="lsc-tag">best</span>' : cls === ' lsc-worst' ? ' <span class="lsc-tag w">worst</span>' : '') + '</td>'; }).join('') + '</tr>';
  }
  h += rows.map(function(x){ return tr(x, false); }).join('') + (tot ? tr(tot, true) : '') + '</tbody></table></div>';
  if (!rows.length) h += '<div class="lsc-mut" style="padding:8px 0">No leads in this period.</div>';
  return h;
}
function listHtml(R){
  var L = UI.list; if (!L) return '';
  var C = core(), g = gate(), items, title;
  if (L.m === 'spend') {
    var lines = R.spend.lines.filter(function(x){ return x.channel === L.key; });
    return '<div class="lsc-list" data-lsc-listbox="spend"><div class="lsc-lh"><b>' + esc(L.key) + ' — spend lines in the period (' + lines.length + ')</b><button type="button" data-lsc-lx>✕</button></div><table class="lsc-t"><tr><th>Month</th><th>Line</th><th>Counted in the period</th><th>From</th></tr>' +
      lines.map(function(x){ return '<tr><td>' + esc(x.month) + '</td><td>' + money(x.amount) + '</td><td>' + money(x.counted) + (x.part < 1 ? ' <span class="lsc-mut">(' + Math.round(x.part * 100) + '% of the month)</span>' : '') + '</td><td>' + esc(x.origin === 'expenses' ? 'Expenses' : /api/.test(x.origin) ? 'the ad account' : 'Ad spend') + '</td></tr>'; }).join('') + '</table></div>';
  }
  items = C.listOf(R, L.tbl, L.key, L.m);
  var rows = (L.tbl === 'ppl' ? R.people.rows : R.sources.rows.concat([R.sources.total])).filter(function(x){ return x.key === L.key; })[0];
  var ML = { leads: 'leads', appts: 'with an appointment', ests: 'estimates sent', signed: 'signed jobs', decided: 'decided (signed + lost)', assigned: 'leads assigned', contacted: 'contacted', in1h: 'contacted within 1 hour', sameDay: 'contacted the same day', notYet: 'not contacted yet', overdue: 'follow-ups overdue now', slow: 'slow first contact (over 1.5× the team median)' };
  title = esc(rows ? (rows.source || rows.name) : L.key) + ' · ' + esc(ML[L.m] || L.m);
  var red = R.redacted, showWho = g.people && !red;
  return '<div class="lsc-list" data-lsc-listbox="' + esc(L.tbl + '|' + L.key + '|' + L.m) + '" data-n="' + items.length + '"><div class="lsc-lh"><b>' + title + ' (' + items.length + ')</b><button type="button" data-lsc-lx aria-label="Close the list">✕</button></div>' +
    (items.length ? '<div class="lsc-scroll"><table class="lsc-t"><tr><th>Arrived</th>' + (red ? '<th>Lead / job</th>' : '<th>Lead / job</th>') + '<th>Source</th>' + (showWho ? '<th>Assigned</th><th>First contact</th>' : '') + '<th>Now</th><th>Signed value</th>' + (red ? '' : '<th></th>') + '</tr>' +
      items.map(function(it){ return '<tr data-lsc-item="' + esc(it.id || '') + '"><td>' + esc(it.date) + '</td><td>' + (red ? (it.kind === 'job' ? 'a job (no lead)' : 'a lead') : esc(it.label) + (it.kind === 'job' ? ' <span class="lsc-mut">(job typed in, no lead)</span>' : '')) + '</td><td>' + esc(it.source) + '</td>' +
        (showWho ? '<td>' + esc(it.who) + '</td><td>' + esc(it.firstContact || '—') + '</td>' : '') + '<td>' + esc(it.stage) + '</td><td>' + (it.value ? money(it.value) : '—') + '</td>' +
        (red ? '' : '<td>' + (it.kind === 'lead' && g.admin ? '<button type="button" class="lsc-b" data-lsc-go="' + esc(it.id) + '">Open</button>' : '') + '</td>') + '</tr>'; }).join('') + '</table></div>' : '<div class="lsc-mut">None.</div>') + '</div>';
}
function contentHtml(){
  var g = gate();
  if (UI.err) return '<div class="lsc-warn">The scoreboard could not be worked out: ' + esc(UI.err) + '</div>';
  var R = UI.res; if (!R) return '<div class="lsc-mut">Working… (the ad spend, then the numbers)</div>';
  var segL = { res: '🏠 residential leads', com: '🏗 commercial bids', all: 'all leads and bids' }[R.segment];
  var h = '<div class="lsc-sum">' + esc(segL) + ' that arrived <b>' + esc(R.from) + '</b> – <b>' + esc(R.to) + '</b> (' + R.days + ' days), followed to today: <b>' + R.sources.total.leads + '</b> leads, <b>' + R.sources.total.signed + '</b> signed' +
    (R.money ? ', <b>' + money(R.sources.total.revenue) + '</b> signed revenue' : '') + '.' + (UI.busy ? ' <i>Updating…</i>' : '') + '</div>';
  if (R.segment !== 'res') h += '<div class="lsc-note">Commercial bids close far less often than residential leads — read their close rate on its own (🏠 Residential / 🏗 Commercial bids above).</div>';
  if (!R.spend.any && R.segment !== 'com') h += '<div class="lsc-note">No ad spend in this period — spend, cost per lead / signed job and return show “no spend data” / “—” until it is entered in 📣 Marketing → 📊 Dashboard → 💵 Ad spend, or the ad accounts are connected.</div>';
  h += '<h3>By source ' + q(HOW.leads + ' ' + HOW.closeRate + ' ' + HOW.spend + ' “❓ Unknown source” = no source on the lead or its job; “🏷 Source to confirm” = its GrayCo / own-lead source is disputed (🏷 Lead source to confirm).') + '</h3>' + table('src', R);
  if (UI.list && UI.list.tbl === 'src') h += listHtml(R);
  if (R.people && g.people) {
    h += '<h3>By PM / estimator ' + q(HOW.contact + ' ' + HOW.overdue + ' Rows: everyone on the people list whose role is Project Manager / Estimator / Assistant PM / Sales, plus anyone a lead is assigned to. 👋 needs a nudge = follow-ups overdue, first contact over 1.5× the team median, or most of their leads not contacted yet.') + '</h3>' +
      '<div class="lsc-mut">Team median first contact: <b>' + esc(R.people.teamMedianH == null ? '—' : hrs(R.people.teamMedianH)) + '</b></div>' + table('ppl', R);
    if (UI.list && UI.list.tbl === 'ppl') h += listHtml(R);
  }
  return h;
}
function body(){ return D.querySelector('#gc-lsc-ov [data-lsc-body]'); }
function paint(){
  var ov = D.getElementById('gc-lsc-ov'); if (!ov) return;
  var b = body(), bar = ov.querySelector('[data-lsc-bar]');
  if (bar) bar.innerHTML = barHtml();
  if (b) { var html = contentHtml(); if (b.__h !== html) { b.__h = html; b.innerHTML = html; } }
}
function barHtml(){
  var cust = !!(UI.from && UI.to);
  return '<span class="lsc-grp" role="group" aria-label="Period">' + [30, 90, 365].map(function(n){ var on = !cust && UI.days === n; return '<button type="button" data-lsc-days="' + n + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + n + ' days</button>'; }).join('') +
    '<button type="button" data-lsc-days="custom" class="' + (cust || UI.custOpen ? 'on' : '') + '" aria-pressed="' + cust + '">Custom</button></span>' +
    (cust || UI.custOpen ? ' <label>From <input type="date" data-lsc-from value="' + esc(UI.from || (UI.res && UI.res.from) || '') + '"></label> <label>To <input type="date" data-lsc-to value="' + esc(UI.to || (UI.res && UI.res.to) || '') + '"></label> <button type="button" class="lsc-b" data-lsc-apply>Apply</button>' : '') +
    ' <span class="lsc-grp" role="group" aria-label="Which leads">' + [['res', '🏠 Residential'], ['com', '🏗 Commercial bids'], ['all', 'All']].map(function(x){ var on = UI.seg === x[0]; return '<button type="button" data-lsc-seg="' + x[0] + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + x[1] + '</button>'; }).join('') + '</span>';
}
function css(){
  if (D.getElementById('gc-lsc-css')) return;
  var st = D.createElement('style'); st.id = 'gc-lsc-css';
  st.textContent = '#gc-lsc-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(15,23,42,.5);display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto;font:14px Inter,Arial,sans-serif;color:#0f172a}' +
    '#gc-lsc-ov .lsc-box{background:#fff;border-radius:14px;width:min(1280px,100%);padding:14px 16px;box-sizing:border-box;box-shadow:0 12px 40px rgba(15,23,42,.25)}' +
    '#gc-lsc-ov .lsc-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#gc-lsc-ov .lsc-hd b{font-size:18px}#gc-lsc-ov .lsc-hd .sp{flex:1}' +
    '#gc-lsc-ov button{font:inherit;cursor:pointer}#gc-lsc-ov .lsc-b,#gc-lsc-ov [data-lsc-x]{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 12px;color:#0f172a}' +
    '#gc-lsc-ov [data-lsc-bar]{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}#gc-lsc-ov .lsc-grp{display:inline-flex;border:1px solid #cbd5e1;border-radius:9px;overflow:hidden}' +
    '#gc-lsc-ov .lsc-grp button{border:0;border-right:1px solid #e2e8f0;background:#fff;padding:7px 11px;color:#0f172a;font-weight:600}#gc-lsc-ov .lsc-grp button:last-child{border-right:0}#gc-lsc-ov .lsc-grp button.on{background:#0f766e;color:#fff}' +
    '#gc-lsc-ov h3{margin:14px 0 6px;font-size:15.5px}#gc-lsc-ov .lsc-scroll{overflow-x:auto;max-width:100%}#gc-lsc-ov .lsc-t{border-collapse:collapse;width:100%;font-size:13.5px}' +
    '#gc-lsc-ov .lsc-t th{background:#f1f5f9;text-align:right;padding:0;border-bottom:1px solid #e2e8f0;white-space:nowrap}#gc-lsc-ov .lsc-t th:first-child{text-align:left}#gc-lsc-ov .lsc-t th button{border:0;background:none;padding:7px 8px;font-weight:700;color:#334155;width:100%;text-align:inherit}#gc-lsc-ov .lsc-t th button.on{color:#0f766e}' +
    '#gc-lsc-ov .lsc-t td{padding:6px 8px;border-bottom:1px solid #eef2f7;text-align:right;vertical-align:top}#gc-lsc-ov .lsc-t td.lsc-name,#gc-lsc-ov .lsc-list td{text-align:left}#gc-lsc-ov .lsc-tot td{border-top:2px solid #cbd5e1;font-weight:700}' +
    '#gc-lsc-ov .lsc-n{border:0;background:none;padding:0;color:#0f766e;text-decoration:underline;font-weight:700}#gc-lsc-ov .lsc-best{background:#dcfce7}#gc-lsc-ov .lsc-worst{background:#fef3c7}' +
    '#gc-lsc-ov .lsc-tag{font-size:10.5px;font-weight:800;color:#166534;text-transform:uppercase}#gc-lsc-ov .lsc-tag.w{color:#92400e}#gc-lsc-ov .lsc-nudge td{background:#fffbeb}' +
    '#gc-lsc-ov .lsc-chip{border:1px solid #f59e0b;background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;white-space:nowrap}' +
    '#gc-lsc-ov .lsc-mut{color:#64748b;font-size:12px}#gc-lsc-ov .lsc-sum{margin:4px 0}#gc-lsc-ov .lsc-note{background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:6px 10px;margin:6px 0;font-size:13px}' +
    '#gc-lsc-ov .lsc-warn{background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px}#gc-lsc-ov .lsc-list{border:2px solid #99f6e4;border-radius:10px;padding:8px 10px;margin:10px 0}#gc-lsc-ov .lsc-lh{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}#gc-lsc-ov .lsc-lh button{border:0;background:none;font-size:18px}' +
    '#gc-lsc-ov .lsc-q{display:inline-block;position:relative;vertical-align:middle;font-weight:400}#gc-lsc-ov .lsc-q>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#e2e8f0;color:#0f172a;font-size:11px;font-weight:700}' +
    '#gc-lsc-ov .lsc-q>summary::-webkit-details-marker{display:none}#gc-lsc-ov .lsc-q[open]>div{position:absolute;z-index:3;left:0;top:22px;width:min(360px,80vw);background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;box-shadow:0 8px 24px rgba(15,23,42,.18);font-size:12.5px;line-height:1.45}' +
    '#gc-lsc-ov input[type=date]{border:1px solid #cbd5e1;border-radius:7px;padding:5px 6px;font:inherit}' +
    '.gclu-views #gc-lsc-btn{white-space:nowrap}@media (max-width:640px){#gc-lsc-ov{padding:6px}#gc-lsc-ov .lsc-box{padding:10px}}';
  (D.head || D.documentElement).appendChild(st);
}
function open(o){
  o = o || {};
  var g = gate(); if (!g.ok) return false;
  if (o.days) { UI.days = +o.days; UI.from = UI.to = ''; } if (o.from && o.to) { UI.from = o.from; UI.to = o.to; } if (o.segment) UI.seg = o.segment;
  css(); close();
  var ov = D.createElement('div'); ov.id = 'gc-lsc-ov'; ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="lsc-box" role="dialog" aria-label="Lead scoreboard"><div class="lsc-hd"><b>📊 Lead scoreboard</b><span class="lsc-mut">' + (g.people ? 'Which sources turn into signed jobs, and how fast each PM follows up.' : 'Which sources turn into signed jobs (the sources part — the PM rows are for the owners).') + '</span><span class="sp"></span><button type="button" data-lsc-x>✕ Close</button></div>' +
    '<div data-lsc-bar></div><div data-lsc-body></div></div>';
  D.body.appendChild(ov);
  UI.list = null; UI.res = null;
  /* the marketing document: this computer's copy, brought up to date once on open (never on a timer) */
  UI.pull = null;
  try { var MK0 = W._gcMktExt && W._gcMktExt.MK; if (!g.mm && MK0 && MK0.on && !MK0.__lsc) { MK0.__lsc = true; MK0.on(function(){ if (D.getElementById('gc-lsc-ov') && !UI.busy) refresh(); }); } } catch (e) {}   /* the ad spend changed (it arrived, or someone added a line): worked out again while it is open */
  try { var MK = W._gcMktExt && W._gcMktExt.MK; if (!g.mm && MK && MK.pull && (!MK.lastPull || Date.now() - MK.lastPull > 600000)) UI.pull = Promise.race([Promise.resolve(MK.pull(true)).catch(function(){ return false; }), new Promise(function(r){ ST.call(W, function(){ r(false); }, 5000); })]); } catch (e) {}
  refresh();
  return true;
}
function close(){ var o = D.getElementById('gc-lsc-ov'); if (o) o.remove(); }
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && D.getElementById('gc-lsc-ov')) close(); }, true);
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-lsc-open],#gc-lsc-btn,#gc-lsc-ov [data-lsc-x],#gc-lsc-ov [data-lsc-days],#gc-lsc-ov [data-lsc-seg],#gc-lsc-ov [data-lsc-apply],#gc-lsc-ov [data-lsc-sort],#gc-lsc-ov [data-lsc-l],#gc-lsc-ov [data-lsc-lx],#gc-lsc-ov [data-lsc-go]') : null;
  if (!t) { if (e.target && e.target.id === 'gc-lsc-ov') close(); return; }
  e.preventDefault(); e.stopPropagation();
  if (t.id === 'gc-lsc-btn' || t.hasAttribute('data-lsc-open')) { open(); return; }
  if (t.hasAttribute('data-lsc-x')) { close(); return; }
  if (t.hasAttribute('data-lsc-days')) { var v = t.getAttribute('data-lsc-days'); if (v === 'custom') { UI.custOpen = true; paint(); return; } UI.days = +v; UI.from = UI.to = ''; UI.custOpen = false; UI.list = null; lsSet('gc_lsc_days', String(UI.days)); refresh(); return; }
  if (t.hasAttribute('data-lsc-seg')) { UI.seg = t.getAttribute('data-lsc-seg'); UI.list = null; lsSet('gc_lsc_seg', UI.seg); refresh(); return; }
  if (t.hasAttribute('data-lsc-apply')) { var ov = D.getElementById('gc-lsc-ov'), f = s(ov.querySelector('[data-lsc-from]').value), to = s(ov.querySelector('[data-lsc-to]').value); if (/^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(to)) { UI.from = f; UI.to = to; UI.list = null; refresh(); } return; }
  if (t.hasAttribute('data-lsc-sort')) { var p = t.getAttribute('data-lsc-sort').split('|'), so = p[0] === 'ppl' ? UI.sortP : UI.sortS; if (so.col === p[1]) so.dir = -so.dir; else { so.col = p[1]; so.dir = /^(source|name|medianH|avgH|cpl|cps|notYet|overdue)$/.test(p[1]) ? 1 : -1; } paint(); return; }
  if (t.hasAttribute('data-lsc-l')) { var a = t.getAttribute('data-lsc-l').split('|'); UI.list = { tbl: a[0], key: a.slice(1, -1).join('|'), m: a[a.length - 1] }; paint(); var lb = D.querySelector('#gc-lsc-ov [data-lsc-listbox]'); if (lb && lb.scrollIntoView) try { lb.scrollIntoView({ block: 'nearest' }); } catch (x) {} return; }
  if (t.hasAttribute('data-lsc-lx')) { UI.list = null; paint(); return; }
  if (t.hasAttribute('data-lsc-go')) { var id = t.getAttribute('data-lsc-go'); close(); try { if (typeof W._setView === 'function') W._setView('leads'); } catch (x) {} try { if (typeof W._gcOpenLead === 'function') W._gcOpenLead(id); } catch (x) {} return; }
}, true);

/* ── the doors: Leads → the views row (admins); 📣 Marketing → Dashboard / My leads (admins + marketing) ── */
function paintBtn(){
  try {
    var hub = D.getElementById('gc-leads-hub'), views = hub && hub.getClientRects().length ? hub.querySelector('.gclu-views') : null, btn = D.getElementById('gc-lsc-btn');
    if (!views || !gate().admin) { if (btn) btn.remove(); return; }
    if (btn && btn.parentElement === views) return; if (btn) btn.remove();
    btn = D.createElement('button'); btn.type = 'button'; btn.id = 'gc-lsc-btn'; btn.setAttribute('data-gc-keep', '1'); btn.textContent = '📊 Lead scoreboard'; btn.title = 'Which lead sources turn into signed jobs, and how fast each PM follows up';
    views.appendChild(btn);
  } catch (e) {}
}
var CARD = '<div class="gmt-card" data-lsc-card style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="gmt-btn" data-lsc-open="1">📊 Lead scoreboard</button><span class="gmt-muted">Which sources turn into signed jobs — leads, appointments, estimates, signed, close rate, revenue and cost per signed job, by source.</span></div>';
function wrapViews(){
  var X = W._gcMktExt, V = X && X.VIEWS; if (!V) return;
  ['dashboard', 'myleads', 'home'].forEach(function(k){
    var f = V[k]; if (typeof f !== 'function' || f.__lsc) return;
    if (k === 'dashboard' && !f.__gmm && Date.now() - T0 < 20000) return;   /* after patch MKTMATH has put its Dashboard in (it re-checks __gmm for its first 8 s) */
    var w = function(){ var h = f.apply(this, arguments); try { if (gate().ok && typeof h === 'string' && h.indexOf('data-lsc-card') < 0) h = CARD + h; } catch (e) {} return h; };
    w.__lsc = true; w.__gmm = f.__gmm; w.__orig = f.__orig || f; V[k] = w;
  });
}
function tick(){ try { wrapViews(); } catch (e) {} if (!D.hidden) paintBtn(); }
W.addEventListener('gc:leads-changed', function(){ ST.call(W, paintBtn, 60); });
SI.call(W, tick, 1500);   /* this page only: the button and the Marketing card (nothing is read from the cloud) */
W._gcLeadScore = { open: open, close: close, gate: gate, tick: tick, result: function(){ return UI.res; },
  list: function(tbl, key, metric){ var C = core(); return UI.res && C ? C.listOf(UI.res, tbl, key, metric) : []; },
  state: function(){ return { open: !!D.getElementById('gc-lsc-ov'), busy: UI.busy, err: UI.err, days: UI.days, from: UI.from, to: UI.to, seg: UI.seg, ms: UI.ms, list: UI.list, sortS: UI.sortS, sortP: UI.sortP, cached: !!CACHE.res }; } };
try { console.log('[GC] 📊 Lead scoreboard (patch LEADSCORE): window._gcLeadScore'); } catch (e) {}
})(window);
