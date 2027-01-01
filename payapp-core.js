/* ============================================================================
   GrayCo — PAY APPLICATIONS: the rules (patch PAYAPPINV, owner 12/28).   /payapp-core.js
   "some commercial jobs we have to do application for payments, those are technically the invoices for those jobs, be able to accept those
   as our invoices" · "only commercial jobs will have the pay app option, don't even show that button for insurance or residential jobs,
   those are mainly for Davis-Bacon and public jobs".

   One rule for the page (window._gcPayAppCore) and the server (require('./payapp-core.js')): offer(job, ctx) → { show, first, why }.
     show  = pay applications are offered on this job at all (a commercial job)
     first = a public or Davis-Bacon job: the pay application is the first way to bill
   ctx = { customer, bids, papers, lead, ins } (all optional; what the caller knows about the job).
   Also here: reading the figures of a pay application out of its words, the check of its sums, and the pay app's record on the job.
   Nothing in this file reads or writes anything.
   ========================================================================== */
(function(root, factory){ var m = factory(root); if (typeof module === 'object' && module.exports) module.exports = m; else root._gcPayAppCore = m; })(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || s(v) === '') return null; var t = s(v), neg = /^\(.*\)$/.test(t) || /^[-\u2212]/.test(t), x = parseFloat(t.replace(/[^0-9.]/g, '')); return isFinite(x) ? (neg ? -x : x) : null; }
function n0(v){ var x = num(v); return x == null ? 0 : x; }
function r2(v){ return Math.round((n0(v) + (n0(v) < 0 ? -1e-9 : 1e-9)) * 100) / 100; }
function usd(v){ var x = r2(v); return (x < 0 ? '\u2212' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
var NODE = typeof module === 'object' && !!module.exports;
function DAVIS(){ return NODE ? require('./davisbacon-core.js') : root.GCDavis; }
function INS(){ return NODE ? require('./netlify/functions/_lib/insrule.js') : root._gcInsRule; }

/* ── 1. on which jobs ──────────────────────────────────────────────────────── */
function typeOf(p){ return s(p && (p.type || p.jobType || p.projectType)); }
var RX_INS = /\b(fire|water|flood|mold|smoke|storm|hail|wind|tree)\b.*\b(damage|loss|mitigation|restoration)\b|mitigation|remediation|\brestoration\b|insur|\bclaims?\b|\btpa\b/i;
var RX_COM = /\bcommercial\b|\btenant\b|\bti\b|\bindustrial\b|\bwarehouse\b|\bgovernment\b|\bmunicipal\b|\bpublic works?\b|\bschool\b/i;
var RX_RES = /residential|whole.?home|homeowner|\bhouse\b|\bhome\b|single.?family|duplex/i;
function insurance(p, ctx){
  var R = INS(), v = false; ctx = ctx || {};
  if (ctx.ins === true || p.isInsurance === true || p.insuranceClaim === true) return true;
  try { v = !!R && R.ofJob(p, ctx.lead || null) === true; } catch (e) {}
  return v || low(p.companyId) === 'mitigation' || low(p.drawMode) === 'insurance' || RX_INS.test([p.type, p.jobType, p.projectType].map(s).join(' | '));
}
function isPublic(p, ctx){ try { var C = DAVIS(); return !!C && C.showFor(p, ctx || {}) === true; } catch (e) { return false; } }
function davisOn(p, ctx){ try { var C = DAVIS(); return !!C && C.isOn(p, ctx || {}).on === true; } catch (e) { return false; } }
function marked(p){ return p.isCommercial === true || p.commercial === true || /^(commercial|industrial)$/i.test(s(p.sector)) || /^commercial/i.test(s(p.jobType)) || /^commercial/i.test(s(p.projectType)); }
/* → { ok, why } */
function isCommercial(p, ctx){
  if (!p || typeof p !== 'object' || p.id == null) return { ok: false, why: 'no job' };
  if (insurance(p, ctx)) return { ok: false, why: 'an insurance job' };
  var t = typeOf(p);
  if (!t) return { ok: false, why: 'the job has no type yet' };
  if (RX_COM.test(t) && !/^residential/i.test(t)) return { ok: true, why: 'the job type is ' + t };
  if (RX_RES.test(t)) return { ok: false, why: 'a residential job' };
  if (/^residential/i.test(s(p.sector))) return { ok: false, why: 'a residential job' };   /* Kitchen, Bath, Roofing, Addition, New Construction …: what the job is marked as */
  if (marked(p)) return { ok: true, why: 'the job is marked commercial' };
  if (davisOn(p, ctx) || isPublic(p, ctx)) return { ok: true, why: 'a public job' };
  return { ok: false, why: 'the job is not marked commercial' };
}
function offer(p, ctx){ var c = isCommercial(p, ctx); return { show: c.ok, first: c.ok && isPublic(p, ctx), why: c.why }; }
/* the server's ctx for a job (data = the CRM's lists; bids = the bid records when they were read) */
function ctxOf(p, data, bids, jobs){
  data = data || {}; var o = {}, R = INS(), C = DAVIS();
  try { o.lead = R.leadOf(p, arr(data.leads)); } catch (e) {}
  try { o.customer = C.customerOf(p, arr(data.customers)); } catch (e) {}
  try { o.bids = C.bidsOf(p, { bids: arr(bids || data.bids), leads: arr(data.leads), jobs: arr(jobs) }); } catch (e) {}
  return o;
}
var REFUSE = 'Pay applications are only for commercial jobs. This job is not a commercial job, so bill it with an invoice.';

/* ── 2. how a job with a payment schedule bills: 'payapps' | 'schedule' | '' (as the job shows it) ── */
function billBy(p){ var v = low(p && p.billBy); return v === 'payapps' || v === 'schedule' ? v : ''; }
function appsOf(p){ return arr(p && p.payApps).filter(function(a){ return a.id && a.removed !== true && low(a.status) !== 'void'; }).sort(function(a, b){ return n0(a.n) - n0(b.n); }); }
function sentOf(p){ return appsOf(p).filter(function(a){ return low(a.status) !== 'draft'; }); }
/* a payment schedule that can make invoices */
function hasSchedule(p){ var d = p && p.drawPlan; return !!(d && typeof d === 'object' && ((Array.isArray(d.rows) && d.rows.length) || s(d.key))) || (!!s(p && p.drawSchedule) && !!s(p && p.drawMode)); }

/* ── 3. reading the figures out of the words of a pay application ──────────────
   Only an amount that stands behind its own label is taken; anything else stays empty for a person to type. */
var LAB = [
  ['earned', 'total\\s+earned,?\\s+less\\s+retainage|earned\\s+less\\s+retainage'],
  ['balance', 'balance\\s+to\\s+finish(?:,?\\s*\\(?\\s*(?:including|incl\\.?|plus)\\s+retainage\\)?)?'],
  ['previous', '(?:less\\s+)?previous\\s+certificates(?:\\s+for\\s+payments?)?|less\\s+previous\\s+(?:payments|applications|billings)|previous\\s+(?:payments|billings)'],
  ['contractToDate', '(?:contract\\s+sum|contract\\s+amount|contract)\\s+to\\s+date|revised\\s+contract(?:\\s+(?:sum|amount))?'],
  ['contract', 'original\\s+contract(?:\\s+(?:sum|amount|value|price))?|contract\\s+(?:sum|amount|price)'],
  ['changeOrders', 'net\\s+changes?\\s+by\\s+change\\s+orders?|approved\\s+change\\s+orders|change\\s+orders\\s+to\\s+date'],
  ['stop', 'change\\s+orders?\\s+summary|continuation\\s+sheet|amount\\s+certified|schedule\\s+of\\s+values|contractor.s\\s+certification|total\\s+changes|net\\s+changes|total\\s+approved'],
  ['completed', 'total\\s+completed\\s*(?:&|and|\\+)?\\s*(?:stored)?\\s*(?:materials?)?\\s*to\\s+date|completed\\s*(?:&|and)\\s*stored(?:\\s+to\\s+date)?|work\\s+completed\\s+to\\s+date'],
  ['totret', 'total\\s+(?:in\\s+)?retainage|total\\s+retention'],
  ['retainage', '(?:less\\s+)?(?:retainage|retention)(?:\\s+held)?'],
  ['due', 'current\\s+payment\\s+due|this\\s+payment\\s+due|payment\\s+due\\s+this\\s+(?:period|application)|amount\\s+due\\s+this\\s+(?:period|application)|current\\s+(?:amount\\s+)?due|net\\s+amount\\s+due']
];
var LAB_RX = LAB.map(function(x){ return '(' + x[1] + ')'; }).join('|');
/* an amount as paper prints it: $1,234.56 · 1,234.56 · 1,234 · $1234 · (1,234.56) — never a percent, a date, a line number */
var MON = '\\(?[-\\u2212]?\\s?\\$?\\s?[-\\u2212]?\\d{1,3}(?:,\\d{3})+(?:\\.\\d{2})?\\)?|\\(?[-\\u2212]?\\$\\s?\\d+(?:\\.\\d{2})?\\)?|\\(?[-\\u2212]?\\d+\\.\\d{2}\\)?';
function amounts(seg){
  var rx = new RegExp('(^|[^\\d.,/])(' + MON + ')(?![\\d,.]*\\d|\\s*%|/)', 'g'), out = [], m; seg = seg.replace(/\$\s*[-\u2013](?!\d|\s?\$?\d[\d,]*\.\d\d)/g, '$0.00');
  while ((m = rx.exec(seg))) { var t = m[2], v = num(t.replace(/\$/g, '').replace(/\s/g, '')); if (v == null) continue; if (/^\(/.test(t.trim()) && !/\)$/.test(t.trim())) v = Math.abs(v); out.push(r2(v)); }
  return out;
}
var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function ymd(v){
  var t = s(v), m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /(\d{1,2})[\/.](\d{1,2})[\/.](\d{4}|\d{2})(?!\d)/.exec(t))) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if ((m = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i.exec(t)) && MONTHS.indexOf(m[1].toLowerCase()) >= 0) { mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; d = +m[2]; y = +m[3]; }
  else return '';
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y > 2000 && y < 2100)) return '';
  return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
}
var DATE = '(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[\\/.]\\d{1,2}[\\/.]\\d{2,4}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})';
function parse(text, fileName){
  var t = String(text == null ? '' : text).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').slice(0, 60000), f = { n: '', periodFrom: '', periodTo: '', contract: null, changeOrders: null, contractToDate: null, completed: null, retainage: null, previous: null, due: null, balance: null, unread: [] }, m;
  m = /application\s*(?:no\.?|number|#)\s*[:.]?\s*#?\s*(\d{1,3})(?![\d\/.,-])/i.exec(t) || /pay(?:ment)?\s*app(?:lication)?s?\s*(?:no\.?|number|#)?\s*[:.]?\s*#?\s*(\d{1,3})(?![\d\/.,-])/i.exec(t) || /application\s+for\s+payment\s*(?:no\.?|number|#)?\s*[:.]?\s*#?\s*(\d{1,3})(?![\d\/.,-])/i.exec(t);
  if (!m) m = /pay(?:ment)?[\s_-]*app(?:lication)?[\s_#-]*(?:no\.?)?[\s_#-]*(\d{1,3})(?!\d)/i.exec(s(fileName));
  if (m && +m[1] > 0) f.n = String(+m[1]);
  m = new RegExp('period(?:\\s+from)?\\s*:?\\s*(' + DATE + ')\\s*(?:to|through|thru|-|\\u2013)\\s*(' + DATE + ')', 'i').exec(t); if (m) { f.periodFrom = ymd(m[1]); f.periodTo = ymd(m[2]); }
  if (!f.periodTo) { m = new RegExp('(?:period|billing|work)\\s*(?:to|ending|ended|through|thru)\\s*(?:date)?\\s*:?\\s*(' + DATE + ')', 'i').exec(t); if (m) f.periodTo = ymd(m[1]); }
  var rx = new RegExp(LAB_RX, 'gi'), hits = [], h, i;
  while ((h = rx.exec(t))) { for (i = 0; i < LAB.length; i++) if (h[i + 1] != null) { hits.push({ k: LAB[i][0], a: h.index, b: rx.lastIndex }); break; } if (h.index === rx.lastIndex) rx.lastIndex++; }
  var got = {};
  hits.forEach(function(x, j){
    if (x.k === 'stop' || got[x.k]) return;
    var end = Math.min(j + 1 < hits.length ? hits[j + 1].a : t.length, x.b + 260), seg = t.slice(x.b, end).replace(/\(\s*lines?\s[^)]*\)/ig, ' ').replace(/\bcolumns?\s+[a-z]\b/ig, ' '), am = amounts(seg);
    if (!am.length) return;
    if (x.k === 'retainage' && am.length > 1 && hits.some(function(y){ return y.k === 'totret'; })) return;
    got[x.k] = { v: am[0], many: am.length };
  });
  /* one label that got the first amount of a whole column of amounts: nobody can say which is which */
  var keys = Object.keys(got).filter(function(k){ return ['contract', 'completed', 'due', 'previous', 'retainage', 'totret'].indexOf(k) >= 0; }), labels = hits.filter(function(x){ return ['contract', 'completed', 'due', 'previous', 'totret', 'retainage'].indexOf(x.k) >= 0; }).length;
  if (keys.length < 2 && labels > 2) got = {};
  if (!got.totret && got.retainage && got.retainage.many > 1) delete got.retainage;   /* "a. on work … b. on stored …" with no total */
  ['contract', 'changeOrders', 'contractToDate', 'completed', 'previous', 'due', 'balance'].forEach(function(k){ if (got[k]) f[k] = got[k].v; });
  var ret = got.totret || got.retainage; if (ret) f.retainage = Math.abs(ret.v);
  if (f.previous != null) f.previous = Math.abs(f.previous);
  f.unread = ['n', 'periodTo', 'contract', 'changeOrders', 'completed', 'retainage', 'previous', 'due'].filter(function(k){ return f[k] == null || f[k] === ''; });
  f.read = 8 - f.unread.length;
  return f;
}

/* ── 4. does it add up? → { ok, need: [fields], bad: [plain sentences], notes: [plain sentences] } ── */
var NAMES = { n: 'the application number', completed: 'completed and stored to date', retainage: 'the retainage (0 when none)', previous: 'less previous certificates (0 on the first one)', due: 'the current payment due' };
function check(f, p, opt){
  f = f || {}; opt = opt || {}; var o = { ok: true, need: [], bad: [], notes: [] };
  Object.keys(NAMES).forEach(function(k){ if (num(f[k]) == null) o.need.push(NAMES[k]); });
  if (num(f.due) != null && !(num(f.due) > 0)) o.need.push('a current payment due above zero');
  if (!o.need.length) {
    var calc = r2(r2(f.completed) - r2(f.retainage) - r2(f.previous));
    if (Math.abs(calc - r2(f.due)) > 0.01) o.bad.push(usd(f.completed) + ' completed, less ' + usd(f.retainage) + ' retainage, less ' + usd(f.previous) + ' previous is ' + usd(calc) + '. The paper says ' + usd(f.due) + ' is due.');
    if (r2(f.retainage) > r2(f.completed)) o.bad.push('The retainage is more than the work completed.');
  }
  if (num(f.contract) != null) { var tot = r2(r2(f.contract) + n0(f.changeOrders)); if (num(f.completed) != null && r2(f.completed) > tot + 0.01) o.notes.push('Completed to date is more than the contract with its change orders (' + usd(tot) + ').'); }
  if (p) {
    var mine = sentOf(p).filter(function(a){ return s(a.id) !== s(opt.id) && n0(a.n) < n0(f.n); }), before = r2(mine.reduce(function(t, a){ return t + n0(a.due); }, 0));
    if (mine.length && num(f.previous) != null && Math.abs(before - r2(f.previous)) > 0.01) o.notes.push('The earlier pay applications in the CRM add up to ' + usd(before) + ', the paper says ' + usd(f.previous) + '.');
    if (!mine.length && n0(f.previous) > 0.01) o.notes.push('The paper counts ' + usd(f.previous) + ' from earlier applications that are not in the CRM.');
    var last = mine[mine.length - 1]; if (last && n0(p.retainageBilled) > 0.005 && num(f.retainage) != null && r2(f.retainage) < r2(last.retainage) - 0.01) o.notes.push(usd(p.retainageBilled) + ' of retainage was already billed on its own invoice. Make sure this application does not bill it again.');
  }
  o.ok = !o.need.length && !o.bad.length;
  return o;
}

/* ── 5. the record on the job ──────────────────────────────────────────────── */
/* which pay app of the job is this paper? { same } the same file · { number } the same number, another paper · {} new */
function find(p, f, file){
  var L = appsOf(p), ref = s(file && file.ref), hash = s(file && file.hash) || (/crm-files\/([0-9a-f]{64})/.exec(ref) || [])[1] || '';
  var same = L.filter(function(a){ return (ref && s(a.ref) === ref) || (hash && (s(a.hash) === hash || s(a.ref).indexOf(hash) >= 0)); })[0]; if (same) return { same: same };
  var n = num(f && f.n), hit = n == null ? null : L.filter(function(a){ return num(a.n) === n; })[0];
  return hit ? { number: hit } : {};
}
var FIELDS = ['periodFrom', 'periodTo', 'contract', 'changeOrders', 'completed', 'retainage', 'previous', 'due', 'ref', 'fileName', 'hash', 'fileType'];
/* the job's list with this pay app saved in it (old = the pay app it replaces; its earlier figures and paper are kept in versions) */
function put(list, app, by, at){
  var L = Array.isArray(list) ? list.slice() : [], i = L.findIndex ? L.findIndex(function(a){ return a && s(a.id) === s(app.id); }) : -1;
  if (i < 0) { L.push(app); return L; }
  var was = L[i], v = {}, changed = false; FIELDS.concat(['n', 'status']).forEach(function(k){ if (was[k] != null) v[k] = was[k]; if (FIELDS.indexOf(k) >= 0 && app[k] != null && s(app[k]) !== s(was[k])) changed = true; });
  var o = Object.assign({}, was, app); if (changed) o.versions = arr(was.versions).concat([Object.assign(v, { replacedAt: s(at), replacedBy: s(by) })]).slice(-30);
  L[i] = o; return L;
}
/* the GC page's own id of this pay app ('' = it is not on a GC page) */
function gcIdOf(a){ if (s(a && a.gcpId)) return s(a.gcpId); var m = /^appr_gcp_pa_(.+)$/.exec(s(a && a.approvalId)); return m ? m[1] : ''; }
/* retainage the customer still holds on this job's pay applications (the last one says it, less what was billed on its own invoice) */
function held(p){ var L = sentOf(p), l = L[L.length - 1]; return l ? Math.max(0, r2(n0(l.retainage) - n0(p && p.retainageBilled))) : 0; }

return { V: 1, s: s, arr: arr, num: num, n0: n0, r2: r2, usd: usd, ymd: ymd, typeOf: typeOf, insurance: insurance, isPublic: isPublic, isCommercial: isCommercial, offer: offer, ctxOf: ctxOf, REFUSE: REFUSE, billBy: billBy, appsOf: appsOf, sentOf: sentOf,
  hasSchedule: hasSchedule, parse: parse, amounts: amounts, check: check, find: find, put: put, gcIdOf: gcIdOf, held: held };
});
