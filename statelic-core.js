/* statelic-core.js — patch STATELIC (owner 12/11: "when making estimate in CRM make sure we have the correct license number for the
   correct state we are doing work in and the auto 3.5% contractor tax for MS jobs"; clarified: "the template in CRM will have all 3" —
   every paper keeps the TN, AR and MS licenses, the job's state FIRST and emphasized).

   ONE file for the CRM page (index.html loads /statelic-core.js → window.GCStateLic) and the servers
   (netlify/functions/_lib/statetax.js requires it). Pure: no network, no storage, no clock except what is passed.

   1. WORK STATE of a job / lead / estimate (stateOfJob): its own state field (only a real US state), else the job-site address
      ("…, Southaven, MS 38671" / ", MS" / "Mississippi 38671"), else the ZIP alone (386–397 MS, 370–385 TN, 716–729 AR …),
      else a few Mid-South city names. Never a silent default: an unknown state comes back as '' (the CRM asks).
   2. LICENSES by company and state — the table (gc_kv "gc_state_licenses", admin-edited): { v, companies: { construction: [rows],
      mitigation: [], environmental: [] }, msTaxMode }. A row: { state, number, cls (printed after the number, e.g. BCB), board, expires }.
      GrayCo Construction starts with its three known licenses; Mitigation / Environmental start EMPTY (never invented).
   3. THE LICENSE LINE for a job (lineFor): "Mississippi License #27769 · TN #85034 BCB · AR #0486990627" — the job's state first
      (bold in HTML), then every other license on file. No license for the job's state, or an unknown state → the usual line with
      every license, and a STAFF-ONLY warning (never printed). rewrite(html, job) swaps the CRM's printed license runs for it.
   4. MS CONTRACTOR TAX (msTax): a Mississippi job carries 3.5% (settings.msContractorTax) in every line but man-hours. The setting
      msTaxMode: 'all' (default: every MS job) or 'over75k' (only contracts over $75,000 — the owner decides). A TN / AR job: none. */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GCStateLic = factory();
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';

var NAMES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
var BY_NAME = {}; Object.keys(NAMES).forEach(function(k){ BY_NAME[NAMES[k].toLowerCase()] = k; });
/* ZIP prefixes (first three digits) → state, for the states GrayCo works near and their neighbours */
var ZIP3 = [[350, 369, 'AL'], [370, 385, 'TN'], [386, 397, 'MS'], [716, 729, 'AR'], [400, 427, 'KY'], [630, 658, 'MO'], [300, 319, 'GA'], [398, 399, 'GA'],
  [700, 714, 'LA'], [750, 799, 'TX'], [885, 885, 'TX'], [320, 349, 'FL'], [730, 749, 'OK'], [600, 629, 'IL'], [460, 479, 'IN'], [430, 459, 'OH'],
  [270, 289, 'NC'], [290, 299, 'SC'], [220, 246, 'VA']];
/* last resort: Mid-South city names (longest first, so "West Memphis" wins over "Memphis") */
var CITIES = [['west memphis', 'AR'], ['olive branch', 'MS'], ['horn lake', 'MS'], ['southaven', 'MS'], ['hernando', 'MS'], ['tunica', 'MS'],
  ['senatobia', 'MS'], ['tupelo', 'MS'], ['oxford', 'MS'], ['jonesboro', 'AR'], ['marion', 'AR'], ['blytheville', 'AR'], ['little rock', 'AR'],
  ['germantown', 'TN'], ['collierville', 'TN'], ['bartlett', 'TN'], ['cordova', 'TN'], ['millington', 'TN'], ['lakeland', 'TN'], ['arlington', 'TN'],
  ['memphis', 'TN']];

var KV_KEY = 'gc_state_licenses';
var COMPANIES = ['construction', 'mitigation', 'environmental'];
var MS_DEFAULT_PCT = 3.5, THRESHOLD = 75000;
var DEFAULT_TABLE = { v: 1, msTaxMode: 'all', companies: {
  construction: [
    { state: 'TN', number: '85034', cls: 'BCB', board: 'TN Board for Licensing Contractors', expires: '' },
    { state: 'AR', number: '0486990627', cls: '', board: 'AR Contractors Licensing Board', expires: '' },
    { state: 'MS', number: '27769', cls: '', board: 'MS State Board of Contractors', expires: '' }],
  mitigation: [], environmental: [] } };

function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }

/* ── 1. the work state ─────────────────────────────────────────────────────────────────────────── */
function code(v){
  var t = s(v); if (!t) return '';
  if (/^[A-Za-z]{2}\.?$/.test(t)) { var c = t.slice(0, 2).toUpperCase(); return NAMES[c] ? c : ''; }
  if (/^miss\.?$/i.test(t)) return 'MS'; if (/^tenn\.?$/i.test(t)) return 'TN'; if (/^ark\.?$/i.test(t)) return 'AR';
  return BY_NAME[t.toLowerCase().replace(/\s+/g, ' ')] || '';
}
function zipState(z){ var m = /^(\d{3})\d{2}$/.exec(s(z).slice(0, 5)); if (!m) return ''; var p = +m[1]; for (var i = 0; i < ZIP3.length; i++) if (p >= ZIP3[i][0] && p <= ZIP3[i][1]) return ZIP3[i][2]; return ''; }
var NAME_RX = new RegExp('\\b(' + Object.keys(BY_NAME).sort(function(a, b){ return b.length - a.length; }).map(function(n){ return n.replace(/ /g, '\\s+'); }).join('|') + ')\\b', 'ig');
/* { state, source: 'address' | 'zip' | 'city' | '' , zip } from one address string. Two-letter codes count only in CAPITALS
   ("Ms. Smith" / "Ar" are not states); a state name only next to a comma, a ZIP or the end ("Mississippi Blvd, Memphis" is TN). */
function fromAddress(addr){
  var a = s(addr).replace(/\s+/g, ' '), m, last = null, rx;
  if (!a) return { state: '', source: '', zip: '' };
  var zipM = null; rx = /(?:^|[^\d-])(\d{5})(?:-\d{4})?(?![\d-])/g; while ((m = rx.exec(a))) { if (m.index > 0 || a.replace(/[^\d]/g, '').length <= 9) zipM = m; }
  var zip = zipM ? zipM[1] : '';
  rx = /(?:^|[\s,])([A-Z]{2})\.?,?\s+(\d{5})(?:-\d{4})?\b/g; while ((m = rx.exec(a))) if (NAMES[m[1]]) last = m;
  if (last) return { state: last[1], source: 'address', zip: last[2] };
  rx = /,\s*([A-Z]{2})\.?(?=\s*(?:,|$|\d|USA|United States))/g; while ((m = rx.exec(a))) if (NAMES[m[1]]) last = m;
  if (last) return { state: last[1], source: 'address', zip: zip };
  if ((m = /\s([A-Z]{2})\.?\s*$/.exec(a)) && NAMES[m[1]]) return { state: m[1], source: 'address', zip: zip };
  NAME_RX.lastIndex = 0; while ((m = NAME_RX.exec(a))) { var after = a.slice(m.index + m[0].length), before = a.slice(0, m.index);
    if (/^\s*(?:,|\d{5}|$|USA\b|United States\b)/.test(after) || /,\s*$/.test(before)) last = m; }
  if (last) return { state: BY_NAME[last[1].toLowerCase().replace(/\s+/g, ' ')], source: 'address', zip: zip };
  var z = zipState(zip); if (z) return { state: z, source: 'zip', zip: zip };
  var low = a.toLowerCase();
  for (var i = 0; i < CITIES.length; i++) if (new RegExp('(^|[^a-z])' + CITIES[i][0].replace(/ /g, '\\s+') + '([^a-z]|$)').test(low)) return { state: CITIES[i][1], source: 'city', zip: zip };
  return { state: '', source: '', zip: zip };
}
/* the job-site address of a job / lead / estimate, as one string */
function addrOf(j){
  if (!j) return ''; if (typeof j === 'string') return s(j);
  var st = s(j.address || j.jobAddress || j.siteAddress || j.projectAddress || j.propertyAddress || j.location || j.addr || j.projAddress);
  var low = st.toLowerCase();
  [j.city, j.addrState || j.siteState || (code(j.state) ? j.state : ''), j.zip || j.zipCode || j.postalCode].map(s).forEach(function(v){ if (v && low.indexOf(v.toLowerCase()) < 0) { st += (st ? ', ' : '') + v; low = st.toLowerCase(); } });
  return st;
}
/* { state, name, source, zip, known } — source: 'field' (the job's own state field) | 'address' | 'zip' | 'city' | '' (unknown) */
function stateOfJob(j){
  if (!j) return { state: '', name: '', source: '', zip: '', known: false };
  if (typeof j === 'string') { var r0 = fromAddress(j); return { state: r0.state, name: NAMES[r0.state] || '', source: r0.source, zip: r0.zip, known: !!r0.state }; }
  var f = code(j.siteState) || code(j.addrState) || code(j.jobState) || code(j.projectState) || code(j.state) || code(j.stateCode);
  var r = fromAddress(addrOf(j));
  if (f) return { state: f, name: NAMES[f], source: 'field', zip: r.zip, known: true };
  if (!r.state && s(j.zip || j.zipCode)) { var z = zipState(j.zip || j.zipCode); if (z) r = { state: z, source: 'zip', zip: s(j.zip || j.zipCode) }; }
  return { state: r.state, name: NAMES[r.state] || '', source: r.source, zip: r.zip, known: !!r.state };
}

/* ── 2. the license table ──────────────────────────────────────────────────────────────────────── */
function cleanRow(r){ r = r || {}; return { state: code(r.state), number: s(r.number).replace(/^#\s*/, ''), cls: s(r.cls || r.classification), board: s(r.board), expires: /^\d{4}-\d{2}-\d{2}$/.test(s(r.expires)) ? s(r.expires) : '' }; }
/* a saved table merged over the defaults: a company the admin saved keeps exactly its saved rows (an empty list stays empty) */
function normTable(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  var out = clone(DEFAULT_TABLE);
  if (v && typeof v === 'object') {
    var c = v.companies && typeof v.companies === 'object' ? v.companies : {};
    Object.keys(c).forEach(function(k){ if (!/^[a-z][a-z0-9_-]{0,30}$/.test(k) || !Array.isArray(c[k])) return; out.companies[k] = c[k].map(cleanRow).filter(function(r){ return r.state && r.number; }); });
    if (v.msTaxMode === 'over75k' || v.msTaxMode === 'all') out.msTaxMode = v.msTaxMode;
    if (v.updatedAt) out.updatedAt = s(v.updatedAt); if (v.by) out.by = s(v.by);
  }
  return out;
}
function rowsFor(company, table){ var t = table && table.companies ? table : normTable(table); return (t.companies[company || 'construction'] || []).slice(); }
function licenseFor(state, company, table){ state = code(state); if (!state) return null; return rowsFor(company, table).filter(function(r){ return r.state === state; })[0] || null; }
function token(r){ return r.state + ' #' + r.number + (r.cls ? ' ' + r.cls : ''); }
function primary(r){ return NAMES[r.state] + ' License #' + r.number + (r.cls ? ' ' + r.cls : ''); }

/* ── 3. the license line ───────────────────────────────────────────────────────────────────────── */
/* opts: { table, company, today (YYYY-MM-DD) }. job may be a job / lead / estimate object, an address, or a state code ('MS'). */
function lineFor(job, opts){
  opts = opts || {};
  var company = s(opts.company) || 'construction', rows = rowsFor(company, opts.table);
  var det = typeof job === 'string' && code(job) ? { state: code(job), name: NAMES[code(job)], source: 'field', known: true } : stateOfJob(job);
  var row = det.state ? rows.filter(function(r){ return r.state === det.state; })[0] || null : null;
  var others = rows.filter(function(r){ return r !== row; });
  var out = { state: det.state, stateName: det.name || '', source: det.source || '', known: !!det.known, company: company, row: row, hasLicense: !!row,
    primary: row ? primary(row) : '', rest: others.map(token).join(' · '), text: '', html: '', warning: '', level: '' };
  if (row) {
    out.text = out.primary + (out.rest ? ' · ' + out.rest : '');
    out.html = '<span data-gc-statelic="' + esc(det.state) + '"><b style="font-weight:800;color:#0f2440">' + esc(out.primary) + '</b>' + (out.rest ? ' · ' + esc(out.rest) : '') + '</span>';
    var today = s(opts.today); if (row.expires && today && row.expires < today) { out.warning = NAMES[det.state] + ' license #' + row.number + ' expired on ' + row.expires + ' — renew before bidding'; out.level = 'expired'; }
  } else {
    out.text = rows.map(token).join(' · ');
    out.html = out.text ? '<span data-gc-statelic="' + esc(det.state || '?') + '">' + esc(out.text) + '</span>' : '';
    if (!det.state) { out.warning = 'Job state unknown — pick the state the work is in before bidding'; out.level = 'unknown'; }
    else { out.warning = 'No license on file for ' + (det.name || det.state) + (company !== 'construction' ? ' (' + company + ')' : '') + ' — check before bidding'; out.level = 'nolicense'; }
  }
  return out;
}
/* the license runs the CRM prints today: two or more "ST (License) #number (BCB)" separated by · / • / | / , */
var TOK = '(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\\s*(?:License\\s*)?(?:No\\.?\\s*|#\\s*)[0-9A-Z][0-9A-Z-]*(?:\\s*\\(?BC-?B\\)?)?';
var SEP = '\\s*(?:\u00B7|&middot;|&#183;|&#xB7;|\u2022|&bull;|\\||,)\\s*';
var RUN_RX = new RegExp(TOK + '(?:' + SEP + TOK + ')+', 'g');
var KEEP_RX = /<span data-gc-statelic="[^"]*">[\s\S]*?<\/span>(?:<\/span>)?/g;
/* the job's line in place of every company license run (only runs that hold one of this company's numbers). html: true → bold markup. */
function rewrite(str, job, opts){
  opts = opts || {}; if (typeof str !== 'string' || !str) return str;
  var L = opts.line || lineFor(job, opts);
  if (!L.hasLicense) return str;   /* unknown state / no license: the paper keeps the line it has (all licenses) */
  var nums = rowsFor(L.company, opts.table).map(function(r){ return r.number; }).filter(Boolean);
  var keep = [], t = str.replace(KEEP_RX, function(m){ keep.push(m); return '\u0002' + (keep.length - 1) + '\u0002'; });
  t = t.replace(RUN_RX, function(run){ return nums.some(function(n){ return run.indexOf(n) >= 0; }) ? (opts.html === false ? L.text : L.html) : run; });
  return t.replace(/\u0002(\d+)\u0002/g, function(m, i){ return keep[+i]; });
}

/* ── 4. the Mississippi contractor tax ─────────────────────────────────────────────────────────── */
/* opts: { mode ('all' | 'over75k'), table (its msTaxMode), pct (settings.msContractorTax), amount (contract / estimate before the tax) } */
function msTax(job, opts){
  opts = opts || {};
  var det = typeof job === 'string' && code(job) ? { state: code(job), known: true, source: 'field' } : stateOfJob(job);
  var mode = opts.mode || (opts.table && opts.table.msTaxMode) || 'all'; if (mode !== 'over75k') mode = 'all';
  var pct = num(opts.pct) > 0 ? num(opts.pct) : MS_DEFAULT_PCT;
  var out = { state: det.state, known: !!det.known, source: det.source || '', mode: mode, threshold: THRESHOLD, msPct: 0, pct: pct, applies: false, reason: '' };
  if (det.state !== 'MS') { out.reason = det.state ? NAMES[det.state] + ' job — no Mississippi contractor tax' : 'job state unknown — pick the state'; return out; }
  var amt = opts.amount == null || opts.amount === '' ? null : num(opts.amount);
  if (mode === 'over75k' && amt != null && amt > 0 && amt <= THRESHOLD) { out.reason = 'Mississippi job under $75,000 — the setting applies the tax only over $75,000'; return out; }
  out.applies = true; out.msPct = pct;
  out.reason = mode === 'all' ? 'Mississippi job — ' + pct + '% contractor tax on every line but man-hours'
    : (amt == null || !(amt > 0) ? 'Mississippi job — amount not known yet, the tax stays on until it is $75,000 or less' : 'Mississippi contract over $75,000 — ' + pct + '% contractor tax');
  return out;
}
/* the tax included in a total that already carries it in its lines (proposal / contract line) */
function includedIn(total, pct){ var r = (num(pct) || MS_DEFAULT_PCT) / 100; return Math.round(num(total) * r / (1 + r) * 100) / 100; }
/* estimate settings for a job: jobState = the job's state ('' when unknown), msTaxWaived when the setting leaves the tax off */
function settingsFor(st, job, opts){
  st = Object.assign({}, st || {}); opts = opts || {};
  var det = stateOfJob(job), ov = code(opts.override);
  var state = ov || det.state;
  st.jobState = state || '';
  var t = msTax(state || '', { mode: opts.mode, table: opts.table, pct: st.msContractorTax, amount: opts.amount });
  st.msTaxWaived = state === 'MS' && !t.applies;
  if (!state) st.jobStateUnknown = true; else delete st.jobStateUnknown;
  return st;
}
/* an override that disagrees with the job's address → the warning text */
function mismatch(job, override){ var ov = code(override), det = stateOfJob(job); return ov && det.state && ov !== det.state ? '\u26A0 Job address is in ' + det.state + ' (' + det.name + ')' : ''; }

return { NAMES: NAMES, KV_KEY: KV_KEY, COMPANIES: COMPANIES, THRESHOLD: THRESHOLD, MS_DEFAULT_PCT: MS_DEFAULT_PCT, DEFAULT_TABLE: DEFAULT_TABLE,
  code: code, zipState: zipState, fromAddress: fromAddress, addrOf: addrOf, stateOfJob: stateOfJob,
  normTable: normTable, cleanRow: cleanRow, rowsFor: rowsFor, licenseFor: licenseFor, token: token, primary: primary,
  lineFor: lineFor, rewrite: rewrite, msTax: msTax, includedIn: includedIn, settingsFor: settingsFor, mismatch: mismatch, RUN_RX: RUN_RX };
});
