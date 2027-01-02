/* ============================================================================
   GrayCo — COST CODES, the math (patch COSTCODES).  window._gcCostCodesCore
   Pure functions, no screen, no saving, no cloud, no timer. The page (tools/costcodes_tail.js) gathers the job's records and
   hands them in; the test (tools/tests/test_COSTCODES.mjs) runs the same functions on made-up records.
   · SEED: a standard CSI-style list (division + code + name only — no prices, no quantities).
   · report(job, data, list, settings) → per cost code: Budget (the sold estimate's line COST + approved change orders' cost
     budget), Committed (awarded sub contracts + material POs), Actual (the job's real spend — the same rule and the same rows
     as the job's "Spent": window._gcIsSpend + _gcSpendDedupe), Open commitment (committed − what was already billed against
     it), Remaining = Budget − Actual − Open commitment, % used = (Actual + Open commitment) ÷ Budget.
     Every cost without a code lands in "Unassigned" — nothing is dropped.
   · Early warning per code: RED over 100 % of budget (or a cost on a code with no budget), AMBER at the admin's threshold
     (default 90 %) or when % spent runs ahead of the job's % complete by more than the admin's margin (default 10 points).
   · Where a cost's code comes from, in order: what a person picked here (job.ccMap) · a code already on the record
     (costCode) · QuickBooks' own class / account when it starts with a code on the list (read only — nothing is written to
     QuickBooks) · the sub contract / PO it was billed against · otherwise Unassigned.
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function norm(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }

/* ── the standard list: CSI MasterFormat-style divisions, codes and names only ── */
var SEED = [
  ['01 00 00', 'General Requirements'], ['01 31 00', 'Project Management & Coordination'], ['01 41 00', 'Permits & Regulatory Requirements'],
  ['01 50 00', 'Temporary Facilities & Controls'], ['01 54 00', 'Construction Aids (Lifts, Scaffolding)'], ['01 56 00', 'Temporary Barriers & Enclosures'],
  ['01 71 00', 'Survey & Layout'], ['01 74 00', 'Cleaning & Waste Management'], ['01 74 19', 'Dumpsters & Debris Haul-off'],
  ['02 00 00', 'Existing Conditions'], ['02 41 00', 'Demolition'], ['02 82 00', 'Asbestos Remediation'], ['02 83 00', 'Lead Remediation'], ['02 85 00', 'Mold Remediation'],
  ['03 00 00', 'Concrete'], ['03 30 00', 'Cast-in-Place Concrete'], ['03 35 00', 'Concrete Finishing'],
  ['04 00 00', 'Masonry'], ['04 20 00', 'Unit Masonry'],
  ['05 00 00', 'Metals'], ['05 12 00', 'Structural Steel Framing'], ['05 40 00', 'Cold-Formed Metal Framing'], ['05 50 00', 'Metal Fabrications'],
  ['06 00 00', 'Wood, Plastics & Composites'], ['06 10 00', 'Rough Carpentry'], ['06 20 00', 'Finish Carpentry'], ['06 41 00', 'Architectural Wood Casework'],
  ['07 00 00', 'Thermal & Moisture Protection'], ['07 21 00', 'Thermal Insulation'], ['07 25 00', 'Weather Barriers'], ['07 31 00', 'Shingles & Shakes'],
  ['07 50 00', 'Membrane Roofing'], ['07 62 00', 'Flashing & Sheet Metal'], ['07 84 00', 'Firestopping'], ['07 92 00', 'Joint Sealants'],
  ['08 00 00', 'Openings'], ['08 11 00', 'Metal Doors & Frames'], ['08 14 00', 'Wood Doors'], ['08 50 00', 'Windows'], ['08 71 00', 'Door Hardware'], ['08 80 00', 'Glazing'],
  ['09 00 00', 'Finishes'], ['09 22 16', 'Non-Structural Metal Framing'], ['09 29 00', 'Gypsum Board'], ['09 30 00', 'Tiling'], ['09 51 00', 'Acoustical Ceilings'],
  ['09 65 00', 'Resilient Flooring'], ['09 68 00', 'Carpeting'], ['09 64 00', 'Wood Flooring'], ['09 91 00', 'Painting'], ['09 96 00', 'High-Performance Coatings'],
  ['10 00 00', 'Specialties'], ['10 14 00', 'Signage'], ['10 21 00', 'Toilet Compartments'], ['10 28 00', 'Toilet & Bath Accessories'], ['10 44 00', 'Fire Protection Specialties'],
  ['11 00 00', 'Equipment'], ['12 00 00', 'Furnishings'], ['12 21 00', 'Window Blinds'], ['12 36 00', 'Countertops'],
  ['13 00 00', 'Special Construction'], ['14 00 00', 'Conveying Equipment'],
  ['21 00 00', 'Fire Suppression'], ['22 00 00', 'Plumbing'], ['23 00 00', 'HVAC'], ['26 00 00', 'Electrical'], ['27 00 00', 'Communications'], ['28 00 00', 'Electronic Safety & Security'],
  ['31 00 00', 'Earthwork'], ['32 00 00', 'Exterior Improvements'], ['32 12 00', 'Paving'], ['32 90 00', 'Landscaping'], ['33 00 00', 'Utilities']
];
var DIVS = { '01': 'General Requirements', '02': 'Existing Conditions', '03': 'Concrete', '04': 'Masonry', '05': 'Metals', '06': 'Wood, Plastics & Composites',
  '07': 'Thermal & Moisture Protection', '08': 'Openings', '09': 'Finishes', '10': 'Specialties', '11': 'Equipment', '12': 'Furnishings', '13': 'Special Construction',
  '14': 'Conveying Equipment', '21': 'Fire Suppression', '22': 'Plumbing', '23': 'HVAC', '26': 'Electrical', '27': 'Communications', '28': 'Electronic Safety & Security',
  '31': 'Earthwork', '32': 'Exterior Improvements', '33': 'Utilities' };
var DEF = { warnPct: 90, aheadPts: 10 };
var UNASSIGNED = '';

/* "092900", "09-29-00", "09 29 00 Gypsum" → "09 29 00" ('' when it is not a code) */
function fmtCode(v){
  var t = s(v), m = /^(\d{2})[\s.\-_]?(\d{2})[\s.\-_]?(\d{2})(?:[\s.\-_]?(\d{2}))?(?!\d)/.exec(t);
  if (!m) return '';
  return m[1] + ' ' + m[2] + ' ' + m[3] + (m[4] ? '.' + m[4] : '');
}
function divOf(code){ return s(code).slice(0, 2); }
function seedDoc(){ return { v: 1, codes: SEED.map(function(x){ return { code: x[0], name: x[1] }; }), warnPct: DEF.warnPct, aheadPts: DEF.aheadPts, seeded: true }; }
/* a stored list → clean ({ codes sorted, no doubles, archived kept }) */
function cleanDoc(d){
  if (!d || typeof d !== 'object' || !Array.isArray(d.codes)) return seedDoc();
  var seen = {}, out = [];
  d.codes.forEach(function(c){
    if (!c || typeof c !== 'object') return;
    var code = fmtCode(c.code); if (!code || seen[code]) return; seen[code] = 1;
    var o = { code: code, name: s(c.name).slice(0, 80) || (DIVS[divOf(code)] || 'Cost code') };
    if (c.archived === true) { o.archived = true; if (c.archivedAt) o.archivedAt = s(c.archivedAt); if (c.archivedBy) o.archivedBy = s(c.archivedBy); }
    if (c.addedBy) o.addedBy = s(c.addedBy); if (c.addedAt) o.addedAt = s(c.addedAt);
    out.push(o);
  });
  out.sort(function(a, b){ return a.code < b.code ? -1 : a.code > b.code ? 1 : 0; });
  var w = num(d.warnPct), a = num(d.aheadPts);
  /* each person's default labor code (time clock), by lower-case name: { 'carl crew': '09 29 00' } */
  var people = {}; if (d.people && typeof d.people === 'object') Object.keys(d.people).slice(0, 1000).forEach(function(k){ var c = fmtCode(d.people[k]), n = low(k).slice(0, 80); if (c && n) people[n] = c; });
  return { v: 1, codes: out, warnPct: w >= 50 && w <= 150 ? w : DEF.warnPct, aheadPts: a >= 0 && a <= 100 ? a : DEF.aheadPts, people: people,
    updatedAt: s(d.updatedAt), by: s(d.by), seeded: d.seeded === true };
}
function byCode(doc){ var m = {}; arr(doc && doc.codes).forEach(function(c){ m[c.code] = c; }); return m; }
function label(doc, code){ if (!code) return 'Unassigned'; var c = byCode(doc)[code]; return code + ' ' + (c ? c.name : '(not on the list)'); }

/* trade words → a code (only used by "✨ Fill blanks from trade", a button a person presses) */
var TRADE = [
  [/drywall|sheetrock|gypsum|tape|mud|finish(ing)?\b|level [45]|skim/i, '09 29 00'],
  [/metal stud|track|light gauge|cfmf|partition framing|framing/i, '09 22 16'],
  [/insulat|batt|spray foam|sound attenuation/i, '07 21 00'],
  [/paint|primer|coating|stain/i, '09 91 00'],
  [/carpet/i, '09 68 00'], [/tile|grout|thinset/i, '09 30 00'], [/hardwood|wood floor/i, '09 64 00'],
  [/floor|vinyl|lvt|lvp|laminate|base ?board|rubber base/i, '09 65 00'],
  [/ceiling|acoustic|act\b|grid|t-?bar/i, '09 51 00'],
  [/hardware|hinge|closer|lockset/i, '08 71 00'], [/door|frame|jamb/i, '08 11 00'], [/window/i, '08 50 00'], [/glass|glazing|mirror/i, '08 80 00'],
  [/trim|casing|molding|cabinet|casework|millwork/i, '06 20 00'], [/rough carpentry|blocking|lumber|plywood|osb|wood framing/i, '06 10 00'],
  [/hvac|duct|air handler|furnace|condenser|rtu|diffuser/i, '23 00 00'], [/electr|wire|conduit|outlet|breaker|lighting|fixture/i, '26 00 00'],
  [/plumb|pipe|faucet|valve|drain|water heater/i, '22 00 00'], [/sprinkler|fire suppression/i, '21 00 00'],
  [/concrete|slab|rebar|footing/i, '03 30 00'], [/masonry|cmu|brick|block/i, '04 20 00'],
  [/demo|tear ?out|removal/i, '02 41 00'], [/asbestos/i, '02 82 00'], [/lead abatement|lead paint/i, '02 83 00'], [/mold/i, '02 85 00'],
  [/dumpster|haul|debris|waste/i, '01 74 19'], [/clean/i, '01 74 00'], [/lift|scaffold|scissor|boom|rental|equipment/i, '01 54 00'],
  [/permit/i, '01 41 00'], [/roof|shingle/i, '07 31 00'], [/seal(ant)?|caulk/i, '07 92 00'], [/firestop|fire ?caulk/i, '07 84 00'],
  [/sign(age)?\b/i, '10 14 00'], [/toilet partition|compartment/i, '10 21 00'], [/accessor|grab bar/i, '10 28 00'], [/countertop/i, '12 36 00'], [/blind/i, '12 21 00']
];
function suggest(text, doc){
  var t = s(text), live = byCode(doc);
  for (var i = 0; i < TRADE.length; i++) if (TRADE[i][0].test(t)) { var c = live[TRADE[i][1]]; if (c && !c.archived) return c.code; }
  return '';
}

/* ── the job's records ── */
var CO_OK = /approved|signed|accepted|executed/i;
var SUB_ON = /award|in ?progress|complete|contract|active|signed|working|scheduled|mobiliz/i;
var DEAD = /lost|cancel|dead|declin|deleted|void|archiv/i;
function estSigned(e){ return !!e && (low(e.contractStatus) === 'signed' || e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted)$/i.test(s(e.status))); }
function estWon(e){ return !!e && (e.winning === true || low(e.status) === 'won'); }
function estTime(e){ return s(e && (e.contractSignedAt || e.signedAt || e.updatedAt || e.savedAt || e.date || e.createdAt)); }
/* the estimate the budget comes from: the person's pick (job.ccBudgetEstId) · the signed one (job.estSigned / contractSetFrom /
   a signed estimate, newest) · the winning one · none (the page asks the PM to pick — never a guess) */
function soldEstimate(job, ests){
  ests = arr(ests).filter(function(e){ return e._isDraft !== true && e.deleted !== true && !DEAD.test(low(e.status)); });
  var by = function(id){ id = s(id); return id ? ests.filter(function(e){ return s(e.id) === id; })[0] || null : null; };
  var pick = by(job && job.ccBudgetEstId); if (pick) return { est: pick, why: 'picked' };
  var m = by(job && job.estSigned && job.estSigned.estId) || by(job && job.contractSetFrom && job.contractSetFrom.estId);
  if (m) return { est: m, why: 'signed' };
  var sg = ests.filter(estSigned).sort(function(a, b){ return estTime(b) < estTime(a) ? -1 : 1; })[0]; if (sg) return { est: sg, why: 'signed' };
  var w = ests.filter(estWon).sort(function(a, b){ return estTime(b) < estTime(a) ? -1 : 1; })[0]; if (w) return { est: w, why: 'won' };
  return { est: null, why: 'none' };
}
/* an estimate's lines with a COST (qty × unit cost; the sell price is never the budget) */
function estLines(est, normalize){
  var L = [];
  try { if (typeof normalize === 'function') L = arr(normalize(est)); } catch (e) { L = []; }
  if (!L.length) L = arr(est && (est.lines || est.mats || est.materials || est.items || est.lineItems));
  return L.map(function(l, i){
    var qty = l.qty != null && s(l.qty) !== '' ? num(l.qty) : 1, unit = num(l.cost != null ? l.cost : (l.unitCost != null ? l.unitCost : l.uc));
    var cost = l.totalCost != null && s(l.totalCost) !== '' ? num(l.totalCost) : unit * qty;
    return { key: 'est:' + s(est.id) + ':' + (s(l.id) || 'i' + i), desc: s(l.desc || l.name || l.description) || '(no description)', cat: s(l.cat || l.category),
      type: s(l.type), cost: r2(cost), hasCost: unit !== 0 || (l.totalCost != null && s(l.totalCost) !== ''), costCode: fmtCode(l.costCode) };
  });
}
function vendorOf(e){ return s(e && (e.vendor || e.payee || e.sub || e.from || e.company || e.name)); }
var PAYROW = /labor|labour|payroll/i;
function weekOf(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); if (!m) return ''; var t = Date.UTC(+m[1], +m[2] - 1, +m[3]), w = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - w * 864e5).toISOString().slice(0, 10); }
function isLabor(e){ return /labor|labour|payroll|wage|crew|hourly/i.test([e.category, e.cat, e.type, e.desc].map(s).join(' ')); }
function rowKind(e){
  if (s(e.subInvId) || /^(sub|supplier)$/i.test(s(e.type)) || s(e.subId)) return 'Sub bill';
  if (isLabor(e)) return 'Labor';
  if (/receipt|card|purchase/i.test([e.type, e.source, e.payMethod, e.category].map(s).join(' '))) return 'Receipt';
  return /bill|invoice/i.test(s(e.type)) ? 'Bill' : 'Cost';
}
function subLive(r){ return !!r && !/^removed/i.test(s(r.status)) && !s(r.removedAt) && !/reject|declin/i.test(s(r.status)) && r.deleted !== true; }

/* the same "count each real cost once" rule as the job's Spent (index.html, "Canonical financial calculators": by id, by the
   source invoice, by job + amount + date + vendor + description). A copy, on purpose: window._gcSpendDedupe is retired in the page
   (calling it now starts a data sweep), so it is never called from here. */
function dedupe(rows){
  var seen = {}, seenSig = {}, out = [];
  arr(rows).forEach(function(e){
    var id = e.id || e._id, src = [e.subInvId, e.srcInvId, e._fromInvId, e.invId].filter(Boolean);
    var amt = Math.round((parseFloat(e.amt) || 0) * 100);
    var sig = [e.pid || '', amt, (e.date || '').slice(0, 10), String(e.vendor || e.from || '').toLowerCase().trim(), String(e.desc || '').toLowerCase().trim().slice(0, 40)].join('|');
    if (id && seen['id:' + id]) return;
    if (src.some(function(k){ return seen['src:' + k]; })) return;
    if (amt > 0 && seenSig[sig]) return;
    if (id) seen['id:' + id] = true;
    src.forEach(function(k){ seen['src:' + k] = true; });
    if (amt > 0) seenSig[sig] = true;
    out.push(e);
  });
  return out;
}
/* QuickBooks' own class / account → a code on the list (read only) */
function qbCode(e, live){
  var cand = [e.qbClass, e.klass, e.qbAccount, e.account, e.qbItem].map(s).filter(Boolean);
  for (var i = 0; i < cand.length; i++) { var c = fmtCode(cand[i]); if (c && live[c] && !live[c].archived) return c; }
  return '';
}

/* ── the report for one job ──
   data = { estimates, changeOrders, expenses, isSpend(e), normalize(est) } (the page passes the CRM's own rules) */
function report(job, data, doc, opt){
  job = job || {}; data = data || {}; doc = cleanDoc(doc); opt = opt || {};
  var pid = s(job.id), live = byCode(doc), map = (job.ccMap && typeof job.ccMap === 'object') ? job.ccMap : {}, cob = (job.ccCoCost && typeof job.ccCoCost === 'object') ? job.ccCoCost : {};
  function picked(key, fallback){ var v = map[key]; if (v === '-' ) return { code: '', src: 'person' }; v = fmtCode(v); if (v) return { code: v, src: 'person' }; return fallback || { code: '', src: '' }; }
  var B = {};   /* code → bucket */
  function bucket(code){ code = code || ''; if (!B[code]) B[code] = { code: code, budget: 0, committed: 0, open: 0, actual: 0, items: { budget: [], committed: [], actual: [] } }; return B[code]; }
  var notes = [];

  /* budget: the sold estimate */
  var se = soldEstimate(job, arr(data.estimates).filter(function(e){ return s(e.pid || e.projectId) === pid; }));
  var lines = se.est ? estLines(se.est, data.normalize) : [];
  var noCost = 0;
  lines.forEach(function(l){
    var p = picked(l.key, l.costCode ? { code: l.costCode, src: 'record' } : null);
    if (!l.hasCost) noCost++;
    var b = bucket(p.code); b.budget += l.cost; b.items.budget.push({ key: l.key, kind: 'Estimate line', desc: l.desc, cat: l.cat, amt: l.cost, code: p.code, src: p.src, noCost: !l.hasCost });
  });
  if (se.est && noCost) notes.push(noCost + ' estimate line' + (noCost === 1 ? ' has' : 's have') + ' no cost — enter it in the estimate');
  /* budget: approved change orders (their COST budget — typed here; the CO price is shown, never used as cost) */
  var cos = arr(data.changeOrders).filter(function(c){ return s(c.pid || c.projectId) === pid && c.deleted !== true && CO_OK.test(s(c.status)) && !(data.coWaits && data.coWaits(c)); });   /* patch SIGNFIRST: not before the customer signed it */
  var coMissing = 0;
  cos.forEach(function(c){
    var key = 'co:' + s(c.id), p = picked(key, fmtCode(c.costCode) ? { code: fmtCode(c.costCode), src: 'record' } : null);
    var has = cob[s(c.id)] != null && s(cob[s(c.id)]) !== '', cost = has ? num(cob[s(c.id)]) : (c.cost != null && s(c.cost) !== '' ? num(c.cost) : null);
    if (cost == null) coMissing++;
    var b = bucket(p.code); if (cost != null) b.budget += cost;
    b.items.budget.push({ key: key, coId: s(c.id), kind: 'Change order', desc: s(c.desc || c.description || c.title) || 'Change order', amt: cost == null ? null : r2(cost), price: r2(c.amt != null ? c.amt : c.amount), code: p.code, src: p.src, needCost: cost == null });
  });
  if (coMissing) notes.push(coMissing + ' approved change order' + (coMissing === 1 ? ' has' : 's have') + ' no cost budget yet — enter value');

  /* committed: awarded sub contracts on the job + material POs */
  var commits = [];
  arr(job.subs).filter(subLive).forEach(function(r, i){
    if (!SUB_ON.test(s(r.status)) && r.selected !== true) return;
    var amtRaw = r.contractAmt != null && s(r.contractAmt) !== '' ? r.contractAmt : r.bidAmt;
    var has = amtRaw != null && s(amtRaw) !== '' && num(amtRaw) !== 0;
    var key = 'sub:' + (s(r.id) || s(r.subId) || ('i' + i)), p = picked(key, fmtCode(r.costCode) ? { code: fmtCode(r.costCode), src: 'record' } : null);
    if (!p.code && opt.suggest) { var sg = suggest(r.trade, doc); if (sg) p = { code: sg, src: 'trade' }; }
    commits.push({ key: key, kind: 'Sub contract', desc: (s(r.name) || 'Sub') + (s(r.trade) ? ' — ' + s(r.trade) : ''), who: norm(r.name || r.company), subId: s(r.subId), amt: has ? r2(amtRaw) : null, code: p.code, src: p.src, billed: 0, needAmt: !has });
  });
  arr(data.expenses).forEach(function(e){
    if (s(e.pid) !== pid || low(e.type) !== 'mpo' || e.deleted === true || /denied|rejected|void|cancel/i.test(s(e.status))) return;
    var key = 'mpo:' + s(e.id), p = picked(key, fmtCode(e.costCode) ? { code: fmtCode(e.costCode), src: 'record' } : (qbCode(e, live) ? { code: qbCode(e, live), src: 'quickbooks' } : null));
    commits.push({ key: key, kind: 'Material PO', desc: (vendorOf(e) || 'Supplier') + (s(e.desc) ? ' — ' + s(e.desc) : ''), who: norm(vendorOf(e)), poId: s(e.id), amt: r2(e.amt != null ? e.amt : e.amount), code: p.code, src: p.src, billed: 0 });
  });

  /* actual: the job's spend — the same rows as the job's "Spent" */
  var rows = arr(data.expenses).filter(function(e){ if (s(e.pid) !== pid) return false; try { return typeof data.isSpend === 'function' ? !!data.isSpend(e) : !/^(payment|mpo|cardpayment)$/i.test(s(e.type)); } catch (x) { return false; } });
  rows = data.costs ? arr(data.costs).map(function(x){ return x.v; }) : dedupe(rows);   /* patch ONECOST: the job's own cost rows (sub and supplier bills too) */
  /* no double count: a week that has time-clock labor on this job leaves out the job's payroll / labor expense rows of that week
     (the time clock counts that labor); data.showPayroll (an admin's toggle) puts them back */
  var labIn = data.labor && typeof data.labor === 'object' ? data.labor : null, labWeeks = {}, payHidden = [];
  if (labIn) arr(labIn.segs).forEach(function(x){ var w = weekOf(x.date); if (w) labWeeks[w] = 1; });
  if (Object.keys(labWeeks).length) rows = rows.filter(function(e){
    if (!PAYROW.test([e.category, e.cat, e.type].map(s).join(' ')) || !labWeeks[weekOf(e.date)]) return true;
    payHidden.push({ id: s(e.id || e._id), date: s(e.date).slice(0, 10), amt: r2(e.amt != null ? e.amt : e.amount), desc: s(e.desc || e.category) });
    return data.showPayroll === true;
  });
  rows.forEach(function(e){
    var amt = num(e.amt != null ? e.amt : e.amount), who = norm(vendorOf(e));
    /* the commitment it was billed against: its PO id, then the sub by id, then the same vendor name */
    var cm = commits.filter(function(c){ return c.poId && (s(e.mpoId) === c.poId || s(e.poId) === c.poId); })[0]
      || commits.filter(function(c){ return c.subId && s(e.subId) && s(e.subId) === c.subId; })[0]
      || (who ? commits.filter(function(c){ return c.who && c.who === who; })[0] : null) || null;
    if (cm) cm.billed += amt;
    var key = 'exp:' + s(e.id || e._id), qb = qbCode(e, live);
    var p = picked(key, fmtCode(e.costCode) ? { code: fmtCode(e.costCode), src: 'record' } : qb ? { code: qb, src: 'quickbooks' } : (cm && cm.code ? { code: cm.code, src: 'commitment' } : null));
    var b = bucket(p.code); b.actual += amt;
    b.items.actual.push({ key: key, kind: rowKind(e), desc: (vendorOf(e) ? vendorOf(e) + ' — ' : '') + (s(e.desc || e.category) || 'cost'), date: s(e.date).slice(0, 10), amt: r2(amt), code: p.code, src: p.src, labor: isLabor(e) });
  });
  var cmMissing = 0;
  commits.forEach(function(c){
    if (c.needAmt) cmMissing++;
    var b = bucket(c.code), amt = c.amt == null ? 0 : c.amt, open = Math.max(0, amt - c.billed);
    b.committed += amt; b.open += open;
    b.items.committed.push({ key: c.key, kind: c.kind, desc: c.desc, amt: c.amt, billed: r2(c.billed), open: r2(open), code: c.code, src: c.src, needAmt: !!c.needAmt });
  });
  /* actual: time-clock labor — worked out on the server at each person's own pay rate (data.labor = that job's answer:
     $ and hours per code, hours per time segment; no rate, no $ per person ever reaches the page) */
  var lab = data.labor && typeof data.labor === 'object' ? data.labor : null, labSegs = [];
  if (lab) {
    var bc = lab.byCode && typeof lab.byCode === 'object' ? lab.byCode : {};
    Object.keys(bc).forEach(function(k){
      var code = fmtCode(k), x = bc[k] || {}, c = num(x.cost), hrs = num(x.hours), ot = num(x.ot); if (!c && !hrs) return;
      var b = bucket(code); b.actual += c;
      b.items.actual.push({ key: 'labor:' + (code || '-'), kind: 'Labor (time clock)', desc: (Math.round(hrs * 100) / 100) + ' h of crew time' + (ot ? ' (incl. ' + r2(ot).toFixed(2) + ' OT premium)' : ''), amt: r2(c), ot: r2(ot), code: code, src: 'time clock', labor: true, timeclock: true });
    });
    labSegs = arr(lab.segs).map(function(x){ return { key: s(x.key), person: s(x.person), date: s(x.date).slice(0, 10), hours: num(x.hours), code: fmtCode(x.code), src: s(x.src), costed: x.costed !== false, emergency: x.emergency === true, amt: x.cost != null ? r2(x.cost) : null, ot: x.ot ? r2(x.ot) : 0 }; }).filter(function(x){ return /^lab:/.test(x.key); });
    labSegs.forEach(function(x){ if (map[x.key] != null) { var p = picked(x.key); x.code = p.code; x.src = 'person'; } });   /* a pick on this screen shows at once; its $ moves when the server answers again */
    if (num(lab.notCostedHours) > 0) notes.push((Math.round(num(lab.notCostedHours) * 100) / 100) + ' h of time-clock work on this job are by people on salary / owner pay (or with no pay rate set) — not costed');
  }
  if (cmMissing) notes.push(cmMissing + ' awarded sub contract' + (cmMissing === 1 ? ' has' : 's have') + ' no contract amount — enter it on the job\'s Subs');

  /* per code: remaining, % used, flags */
  var warn = doc.warnPct, ahead = doc.aheadPts, pctDone = job.pct != null && s(job.pct) !== '' ? Math.max(0, Math.min(100, num(job.pct))) : null;
  var list = Object.keys(B).map(function(k){
    var b = B[k]; b.budget = r2(b.budget); b.committed = r2(b.committed); b.open = r2(b.open); b.actual = r2(b.actual);
    b.exposure = r2(b.actual + b.open); b.remaining = r2(b.budget - b.exposure);
    b.pctUsed = b.budget > 0 ? Math.round(b.exposure / b.budget * 1000) / 10 : null;
    b.pctSpent = b.budget > 0 ? Math.round(b.actual / b.budget * 1000) / 10 : null;
    b.name = k ? ((live[k] && live[k].name) || '(not on the list)') : 'Unassigned';
    b.flag = ''; b.why = '';
    if (k) {
      if (b.budget <= 0 && b.exposure > 0) { b.flag = 'red'; b.why = 'cost with no budget'; }
      else if (b.budget > 0 && b.exposure > b.budget) { b.flag = 'red'; b.why = 'over budget (' + b.pctUsed + '%)'; }
      else if (b.budget > 0 && b.pctUsed >= warn) { b.flag = 'amber'; b.why = b.pctUsed + '% of budget used (warning at ' + warn + '%)'; }
      else if (b.budget > 0 && pctDone != null && b.pctSpent > pctDone + ahead) { b.flag = 'amber'; b.why = b.pctSpent + '% spent, job ' + pctDone + '% complete'; }
    }
    return b;
  }).sort(function(a, b){ if (!a.code) return 1; if (!b.code) return -1; return a.code < b.code ? -1 : 1; });
  var tot = { budget: 0, committed: 0, open: 0, actual: 0 };
  list.forEach(function(b){ tot.budget += b.budget; tot.committed += b.committed; tot.open += b.open; tot.actual += b.actual; });
  Object.keys(tot).forEach(function(k){ tot[k] = r2(tot[k]); });
  tot.exposure = r2(tot.actual + tot.open); tot.remaining = r2(tot.budget - tot.exposure); tot.pctUsed = tot.budget > 0 ? Math.round(tot.exposure / tot.budget * 1000) / 10 : null;
  var reds = list.filter(function(b){ return b.flag === 'red'; }), ambers = list.filter(function(b){ return b.flag === 'amber'; });
  var jobFlag = reds.length ? 'red' : ambers.length ? 'amber' : '';
  if (!jobFlag && tot.budget > 0 && tot.exposure > tot.budget) jobFlag = 'red';
  var un = B[''] || null;
  return { pid: pid, name: s(job.name), pm: s(job.pm), pct: pctDone, est: se.est ? { id: s(se.est.id), name: s(se.est.name || se.est.title) || 'Estimate', why: se.why } : null,
    codes: list, total: tot, flag: jobFlag, reds: reds.length, ambers: ambers.length, notes: notes,
    unassigned: un ? { budget: un.budget, committed: un.committed, actual: un.actual, n: un.items.budget.length + un.items.committed.length + un.items.actual.length } : { budget: 0, committed: 0, actual: 0, n: 0 },
    labor: lab ? { cost: r2(lab.cost), hours: num(lab.hours), notCostedHours: num(lab.notCostedHours), otPremium: r2(lab.otPremium), segs: labSegs } : null,
    payrollHidden: { n: payHidden.length, shown: data.showPayroll === true, rows: payHidden },
    warnPct: warn, aheadPts: ahead };
}

/* ── CSV ── */
function cell(v){ var t = v == null ? '' : String(v); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? '"' + (/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""') + '"' : t; }
function m2(v){ return v == null ? '' : r2(v).toFixed(2); }
function csvJob(rep){
  var out = [['Job', rep.name], ['Budget from', rep.est ? rep.est.name + ' (' + rep.est.why + ') + approved change orders' : 'no sold estimate picked'], ['Job % complete', rep.pct == null ? '' : rep.pct], [],
    ['Cost code', 'Name', 'Budget', 'Committed', 'Open commitment', 'Actual', 'Remaining', '% used', 'Warning']];
  rep.codes.forEach(function(b){ out.push([b.code || 'Unassigned', b.name, m2(b.budget), m2(b.committed), m2(b.open), m2(b.actual), m2(b.remaining), b.pctUsed == null ? '' : b.pctUsed, b.why]); });
  var t = rep.total; out.push(['Total', '', m2(t.budget), m2(t.committed), m2(t.open), m2(t.actual), m2(t.remaining), t.pctUsed == null ? '' : t.pctUsed, rep.flag]);
  out.push([]); out.push(['Detail', 'Cost code', 'Kind', 'Description', 'Date', 'Amount', 'Code from']);
  rep.codes.forEach(function(b){ ['budget', 'committed', 'actual'].forEach(function(g){ b.items[g].forEach(function(it){ out.push([g, b.code || 'Unassigned', it.kind, it.desc, it.date || '', it.amt == null ? 'enter value' : m2(it.amt), it.src || '']); }); }); });
  return out.map(function(r){ return r.map(cell).join(','); }).join('\r\n');
}
function csvList(reps){
  var out = [['Job', 'PM', 'Warning', 'Red codes', 'Amber codes', 'Budget', 'Committed', 'Actual', 'Remaining', '% used', '% complete', 'Unassigned cost']];
  reps.forEach(function(r){ var t = r.total; out.push([r.name, r.pm, r.flag, r.reds, r.ambers, m2(t.budget), m2(t.committed), m2(t.actual), m2(t.remaining), t.pctUsed == null ? '' : t.pctUsed, r.pct == null ? '' : r.pct, m2(r.unassigned.actual)]); });
  return out.map(function(r){ return r.map(cell).join(','); }).join('\r\n');
}

var API = { SEED: SEED, DIVS: DIVS, DEF: DEF, fmtCode: fmtCode, divOf: divOf, seedDoc: seedDoc, cleanDoc: cleanDoc, byCode: byCode, label: label, suggest: suggest,
  weekOf: weekOf, soldEstimate: soldEstimate, dedupe: dedupe, estLines: estLines, report: report, csvJob: csvJob, csvList: csvList, CO_OK: CO_OK };
if (typeof module === 'object' && module.exports) module.exports = API;
if (root) root._gcCostCodesCore = API;
})(typeof window !== 'undefined' ? window : null);
