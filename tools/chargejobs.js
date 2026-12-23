/* __GC_PATCH_CHARGEJOBS__ — 📋 Charges not on a job: suggested jobs, the 100% rule, 🧾 Receipts to post, 📝 Lost receipt.   (patch CHARGEJOBS, tools/patch_CHARGEJOBS.py)
   Owner 12/20: "That charges with no receipt be able to match those to jobs and have suggestions for office what address po dates active
   who's the runner etc … But be sure before we match anything have to be 100%. 100% is job name address name po."
   Owner 12/20: "All PMs are required to download their receipts and post their receipts to the job so their pnl is correct."
   Owner 12/20: "They can also just post a expense if they lost a receipt etc and that'll help us match it to credit card and accounts."

   A. OFFICE (Accounting → 💳 Charges with no receipt, the same screen; Admin / Office / owner by ROLE, never by name, never while viewing as):
      • "📋 Charges not on a job (N)": every card / bank charge with no job and not overhead. Each shows up to 3 "Suggested jobs" with chips
        for what matched (✓) and what did not (✗): 📅 active on the charge date (start / signed → completed / end dates, or the schedule) ·
        👤 who ran it (the card holder = the job's PM, APM, superintendent, crew lead, runner, crew, or scheduled there that day) ·
        📍 the store in the job's town / zip (only when the charge or its receipt carries one) · # PO on the charge or its receipt ·
        the job name, the customer name or the job address written on the charge or its receipt · 🧾 its receipt is on that job.
      • THE 100% RULE: a charge is filed by itself ONLY when the job name, the job address, the customer name AND the PO number are all on the
        charge memo / its matched receipt, for exactly one job (case, punctuation, St/Street, PO prefixes don't matter). Anything less, or
        two jobs that fit, stays a suggestion. Auto-filed ones say "✅ 100% match (job, address, name, PO)". Auto-filing runs only when a money
        person opens the screen (no timer). "File to this job" = the office's own pick, after an in-page confirm sheet. "Undo" after either;
        an undone auto-file is never filed by itself again. Filing writes the same fields the 📥 Needs a job pick writes (pid, po, overhead,
        matchedBy, matchedAt, and the card-charge store) — the charge's job costs; nothing deleted (undo keeps the old filing in
        jobFiledArchive and every step in jobFiledLog: who, when, auto / office).
      • "👤 Receipts missing by PM": card holder, charges with no receipt, the oldest one's days, lost-receipt expenses posted.
   B. PMs: "🧾 Receipts to post (N)" on the phone home and 📋 My day; a count on the phone job screen's 🧾 receipt tile. The list: the charges on
      the PM's own card (card holder) with no receipt, oldest first, with days waiting. Tap → the receipt menu (📷 Take photo / 🖼 Choose photo /
      📄 Choose file / ✏️ Type it in / 📝 Lost receipt) on the charge's job; no job yet → the top suggestions, the PM picks (that pick is a
      hint for the office, never a filing). Each job's 📊 Job P&L says "⚠ N charges with no receipt".
   C. 📝 Lost receipt — post the expense (in the receipt menu and the PM list): amount (never filled in for them), date, store, what it was
      for, paid with (a company card / the bank account / cash / own money), the job, a note → a job expense like "Type it in" (source field)
      marked lostReceipt and "No receipt (lost) — …". The card matching treats it like a receipt (amount, tax / tip, ±3 days, store); once
      matched the charge leaves "Receipts to post" and "Charges with no receipt" and says "Matched to lost-receipt expense".
   In-app only: no texts, e-mails or pushes, no new timers that reach the cloud, nothing blocked or held. No alert / confirm / prompt.
   Pure parts: window._gcChargeJobs.four / sure / suggest (no I/O). */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_CHARGEJOBS__) return; W.__GC_PATCH_CHARGEJOBS__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : (typeof v === 'object' ? '' : String(v).trim()); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ var v = Math.round(num(n) * 100) / 100; return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymd(v){ var m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function todayYmd(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function daysAgo(v){ var x = Date.parse(ymd(v)), y = Date.parse(todayYmd()); return isFinite(x) ? Math.max(0, Math.round((y - x) / 864e5)) : 0; }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC CHARGEJOBS]', e && e.message || e); } catch (x) {} }
function amt(e){ return num(e.amt != null ? e.amt : e.amount); }

/* ── 1. normalizing (case, punctuation, street words, PO prefixes) ── */
var ABBR = { st: 'street', str: 'street', ave: 'avenue', av: 'avenue', rd: 'road', dr: 'drive', ln: 'lane', blvd: 'boulevard', ct: 'court', cir: 'circle', hwy: 'highway', pkwy: 'parkway', pl: 'place', trl: 'trail', cv: 'cove', sq: 'square', ter: 'terrace', n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', ste: 'suite', apt: 'apartment', mt: 'mount', ft: 'fort' };
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(function(w){ return ABBR[w] || w; }).join(' '); }
function phraseIn(ph, text){ return !!ph && (' ' + text + ' ').indexOf(' ' + ph + ' ') >= 0; }
function poNorm(v){ return s(v).toUpperCase().replace(/^P\.?\s*O\.?\s*(?:NUMBER|NUM|NO\.?|#)?\s*[:#.\-]?\s*/, '').replace(/^#\s*/, '').replace(/[^A-Z0-9]/g, ''); }
function jobPOs(p){ return [p.autoPO, p.po, p.poNumber].map(poNorm).filter(function(x){ return x.length >= 3; }); }
function jobPO(p){ return s(p.autoPO || p.po || p.poNumber); }
function custOf(p){ return s(p.client || p.customer || p.clientName || p.customerName); }
function streetOf(p){ var a = norm(s(p.address).split(',')[0]); return /\d/.test(a) && a.split(' ').length >= 2 ? a : ''; }
function cityOf(p){ var c = s(p.city) || s(s(p.address).split(',')[1]); return norm(c.replace(/\b[A-Z]{2}\b\s*\d{5}.*$/, '').replace(/\b\d{5}\b.*$/, '')); }
function zipOf(p){ var m = /\b(\d{5})(?:-\d{4})?\s*$/.exec(s(p.zip) || s(p.address)); return m ? m[1] : ''; }
var TXT = ['desc', 'memo', 'vendor', 'payee', 'po', 'ref', 'note', 'notes', 'jobName', 'jobAddress', 'address', 'customer', 'customerName', 'aiVendor', 'storeAddress', 'storeCity'];
function textOf(c, r){ var t = []; [c, r].forEach(function(x){ if (x) TXT.forEach(function(k){ if (s(x[k])) t.push(s(x[k])); }); }); return t.join(' \n '); }
function poCands(c, r){
  var out = [];
  [c, r].forEach(function(x){ if (!x) return; ['po', 'ref', 'poNumber'].forEach(function(k){ var v = poNorm(x[k]); if (v.length >= 3) out.push(v); }); });
  var t = textOf(c, r), re = /\bP\.?\s?O\.?\s*(?:NUMBER|NUM|NO\.?|#)?\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-]{2,})/gi, m;
  while ((m = re.exec(t))) out.push(poNorm(m[1]));
  t.split(/[\s,;()\/]+/).forEach(function(w){ if (/\d/.test(w)) { var v = poNorm(w); if (v.length >= 3) out.push(v); } });
  return out;
}
/* the four checks for one job: { name, address, customer, po } */
function four(c, r, p){
  var t = norm(textOf(c, r)), pos = poCands(c, r), jp = jobPOs(p);
  var nm = norm(p.name), cu = norm(custOf(p)), ad = streetOf(p);
  return { name: nm.length >= 4 && phraseIn(nm, t), address: !!ad && phraseIn(ad, t), customer: cu.length >= 3 && phraseIn(cu, t), po: jp.length > 0 && pos.some(function(x){ return jp.indexOf(x) >= 0; }) };
}
function liveJob(p){ return !!p && !p.deleted && p.archived !== true && !/^(lost|cancell?ed|dead|declined|archived|deleted)$/i.test(s(p.status)); }
/* the 100% rule: exactly one job with all four → { pid }, else { pid: '', n } */
function sure(c, r, jobs){
  var hits = arr(jobs).filter(liveJob).filter(function(p){ var f = four(c, r, p); return f.name && f.address && f.customer && f.po; });
  return hits.length === 1 ? { pid: s(hits[0].id), job: hits[0], n: 1 } : { pid: '', n: hits.length };
}

/* ── 2. evidence for suggestions ── */
function nk(v){ return low(v).replace(/[^a-z0-9@. ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function namesOf(v){ if (Array.isArray(v)) return v.map(function(x){ return typeof x === 'object' && x ? s(x.name || x.email) : s(x); }).filter(Boolean); return s(v).split(/\s*(?:,|;|&|\/|\band\b)\s*/).filter(Boolean); }
function samePerson(a, b){
  a = nk(a); b = nk(b); if (!a || !b) return false; if (a === b) return true;
  var ea = a.indexOf('@') > 0 ? a.split('@')[0] : '', eb = b.indexOf('@') > 0 ? b.split('@')[0] : '';
  if (ea && eb) return ea === eb;
  var A = (ea ? '' : a).split(' '), B = (eb ? '' : b).split(' ');
  if (A.length > 1 && B.length > 1) return A[0] === B[0] && A[A.length - 1] === B[B.length - 1];
  return false;
}
function crewOf(p){
  return [['PM', p.pm || p.projectManager], ['APM', p.apm], ['APM', p.assistantPm], ['Super', p.superintendent || p.super || p.superName], ['Crew lead', p.crewLead || p.foreman || p.lead], ['Runner', p.runner], ['Crew', p.crew], ['Crew', p.team]]
    .reduce(function(o, x){ namesOf(x[1]).forEach(function(n){ o.push({ role: x[0], name: n }); }); return o; }, []);
}
function onDate(e, d){ var a = ymd(e.date || e.start || e.startDate), b = ymd(e.endDate || e.end || e.endDateSch) || a; if (!a) return false; if (b < a) b = a; return a <= d && d <= b; }
function jobDates(p){ return { start: ymd(p.startDate || p.contractSignedAt || p.wonAt || p.soldAt || p.signedAt), end: ymd(p.completedAt || p.completionDate || p.completedDate || p.endDate || p.closedAt) }; }
var ST_RE = /\b([A-Z][A-Za-z .'-]{2,24}?)[ ,]+(TN|MS|AR|AL|KY|GA|MO|TX|LA|FL)\b(?:\s+(\d{5}))?/g;
function placesOf(c, r){
  var out = { towns: [], zips: [] }, t = [c, r].filter(Boolean).map(function(x){ return [x.vendor, x.payee, x.desc, x.memo, x.storeAddress, x.storeCity, x.storeZip].map(s).join(' \n '); }).join(' \n '), m;
  ST_RE.lastIndex = 0;
  while ((m = ST_RE.exec(t))) { var w = norm(m[1]).split(' ').filter(function(x){ return !/\d/.test(x) && !/^(store|depot|lowes|supply|inc|llc|the|home|hardware)$/.test(x); }); if (w.length) out.towns.push(w.slice(-2).join(' '), w.slice(-1)[0]); if (m[3]) out.zips.push(m[3]); }
  [c, r].forEach(function(x){ if (x && /^\d{5}$/.test(s(x.storeZip))) out.zips.push(s(x.storeZip)); });
  return out;
}
/* ctx: { holder, schedule } → [{ pid, job, score, chips: [{ k, ok, t }], four }] best first, top 3 */
function suggest(c, r, jobs, ctx){
  ctx = ctx || {};
  var d = ymd(c.date), holder = s(ctx.holder), sched = arr(ctx.schedule), pl = placesOf(c, r);
  return arr(jobs).filter(liveJob).map(function(p){
    var f = four(c, r, p), chips = [], sc = 0, pid = s(p.id);
    /* 📅 active on the charge date */
    var jd = jobDates(p), onSch = sched.filter(function(e){ return s(e.pid) === pid && onDate(e, d); });
    var act = !!d && (onSch.length > 0 || (!!jd.start && jd.start <= d && (!jd.end || d <= jd.end)));
    chips.push({ k: 'active', ok: act, t: act ? '📅 Active ' + d + (onSch.length ? ' (on the schedule)' : ' (' + jd.start + ' → ' + (jd.end || 'open') + ')') : '📅 ' + (jd.start ? 'Not active ' + (d || '') + ' (' + jd.start + ' → ' + (jd.end || 'open') + ')' : 'No start date') });
    if (act) sc += onSch.length ? 25 : 20;
    /* 👤 who ran it */
    var who = holder ? crewOf(p).filter(function(x){ return samePerson(x.name, holder); })[0] : null;
    if (!who && holder) { var se = onSch.filter(function(e){ return [e.assignee, e.who, e.crew, e.schedFor, e.person].concat(namesOf(e.assignees)).some(function(v){ return samePerson(v, holder); }); })[0]; if (se) who = { role: 'scheduled there', name: holder }; }
    chips.push({ k: 'runner', ok: !!who, t: who ? '👤 ' + who.name + ' (' + who.role + ') had the card' : holder ? '👤 ' + holder + ' is not on this job' : '👤 Card holder not known' });
    if (who) sc += 25;
    /* 📍 the store's town / zip */
    var jz = zipOf(p), jc = cityOf(p), zipHit = !!jz && pl.zips.indexOf(jz) >= 0, townHit = !!jc && pl.towns.indexOf(jc) >= 0;
    if (pl.zips.length || pl.towns.length) { chips.push({ k: 'near', ok: zipHit || townHit, t: zipHit ? '📍 Store in the job\'s zip ' + jz : townHit ? '📍 Store in ' + jc.replace(/\b\w/g, function(x){ return x.toUpperCase(); }) + ' — same city' : '📍 Store not in the job\'s city' }); if (zipHit) sc += 15; else if (townHit) sc += 10; }
    else chips.push({ k: 'near', ok: false, t: '📍 No store location on the charge' });
    /* # PO, name, address, customer on the charge / its receipt */
    chips.push({ k: 'po', ok: f.po, t: f.po ? '# PO ' + jobPO(p) + ' on the charge' : '# PO ' + (jobPO(p) || '—') + ' not on it' }); if (f.po) sc += 40;
    chips.push({ k: 'name', ok: f.name, t: f.name ? '🏷 Job name on it' : '🏷 Job name not on it' }); if (f.name) sc += 20;
    chips.push({ k: 'address', ok: f.address, t: f.address ? '🏠 Address on it' : '🏠 Address not on it' }); if (f.address) sc += 20;
    chips.push({ k: 'customer', ok: f.customer, t: f.customer ? '🙍 Customer name on it' : '🙍 Customer name not on it' }); if (f.customer) sc += 15;
    if (r && s(r.pid) === pid) { chips.push({ k: 'receipt', ok: true, t: '🧾 Its receipt is on this job' }); sc += 30; }
    if (s(c.pmPickedPid) === pid) { chips.push({ k: 'pmpick', ok: true, t: '🙋 ' + (s(c.pmPickedBy) || 'The card holder') + ' picked this job' }); sc += 15; }
    return { pid: pid, job: p, score: sc, chips: chips, four: f };
  }).filter(function(x){ return x.score > 0; }).sort(function(a, b){ return b.score - a.score || s(a.job.name).localeCompare(s(b.job.name)); }).slice(0, 3);
}

/* ── 3. the CRM's data ── */
function crm(){ return W._crm || {}; }
function me(){ try { var u = typeof W._gcMe === 'function' ? W._gcMe() : null; if (u) return u; } catch (e) {} return W._gcMeNow || crm().currentUser || crm().user || {}; }
function myName(){ var u = me() || {}; return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function roleOf(u){ try { if (typeof W._gcRoleOf === 'function') { var r = W._gcRoleOf(u); if (r) return s(r); } } catch (e) {} return s(u.role); }
function moneyPerson(){ var u = me() || {}; if (viewingAs()) return false; return /^(admin|office|owner)/i.test(roleOf(u)) || /office/i.test(s(u.profile)) || low(u.payType) === 'owner'; }
function staff(){ var u = me() || {}; var r = low(roleOf(u)); return !!(u.name || u.email) && !/client|customer|sub|vendor|portal|guest/.test(r); }
function exps(){ var l = []; try { l = typeof W.__GC_LIVE === 'function' ? W.__GC_LIVE('expenses', crm().expenses || []) : crm().expenses; } catch (e) { l = crm().expenses; } return arr(l); }
function jobs(){ return arr(crm().projects); }
function proj(id){ id = s(id); return id ? jobs().filter(function(p){ return s(p.id) === id; })[0] || null : null; }
function CM(){ return W._gcCardMatch || null; }
var CARDS = [];
function loadCards(){
  var P = W._gcPayback;
  try { var l = P && typeof P.cards === 'function' ? P.cards() : null; if (l && arr(l).length) { CARDS = arr(l); return Promise.resolve(CARDS); } } catch (e) {}
  var p1 = Promise.resolve(null);
  try { if (P && typeof P.load === 'function') p1 = Promise.resolve(P.load()).then(function(){ return P.cards(); }, function(){ return null; }); else if (typeof W._gcCards === 'function') p1 = Promise.resolve(W._gcCards()).then(null, function(){ return null; }); } catch (e) {}
  return p1.then(function(l){ if (arr(l).length) CARDS = arr(l); return CARDS; });
}
function holdMap(){ try { var m = JSON.parse(localStorage.getItem('gc_card_holders') || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } }
function cardFor(c){ var id = s(c.cardId), l4 = s(c.cardLast4 || c.last4) || (s(c.card).match(/(\d{4})\D*$/) || [])[1] || ''; return CARDS.filter(function(k){ return (id && s(k.id) === id) || (l4 && s(k.last4) === l4); })[0] || null; }
/* the card holder: on the charge, the 👤 Card holders list (card / last-4 → person), or 💳 Company cards */
function holderOf(c){
  if (s(c.cardHolder)) return s(c.cardHolder);
  var k = cardFor(c), m = holdMap(), keys = [s(c.cardId), k && s(k.id), k && s(k.last4), s(c.cardLast4 || c.last4)].filter(Boolean);
  for (var i = 0; i < keys.length; i++) { var v = m[keys[i]]; if (v) return s(typeof v === 'object' ? v.person || v.name : v); }
  return k ? s(k.holder || k.owner || k.person) : '';
}
function cardName(c){ if (low(c.source) === 'bank-statement') return '🏦 ' + (s(c.bankAcct) || 'Bank account'); var k = cardFor(c); return '💳 ' + (s(c.card) || (k ? (s(k.nickname || k.name) || s(k.type)) + (k.last4 ? ' ····' + k.last4 : '') : 'Company card')); }
function isMine(c){ var u = me() || {}, h = holderOf(c); return !!h && (samePerson(h, u.name) || samePerson(h, u.email)); }
var MC = { at: 0, v: null };
/* one look at every charge: { all, m (card match), rOf: charge id → receipt, noJob: [charge], filed: [charge], noReceipt } */
function model(fresh){
  if (!fresh && MC.v && Date.now() - MC.at < 1500) return MC.v;
  var all = exps(), C = CM(), m = C ? C.match(all, all) : { matched: [], noReceipt: [], noCharge: [] }, rOf = {};
  m.matched.forEach(function(x){ if (x.receipt) rOf[s(x.charge.id)] = x.receipt; });
  /* a lost-receipt expense (posted here, or texted in: lostReceipt / mailId) counts as a receipt for matching even when the card match did
     not take it (amount with tax / tip, ±3 days, store — the card match's own pairScore) */
  if (C && typeof C.pairScore === 'function') {
    var used = {}; m.matched.forEach(function(x){ if (x.receipt) used[s(x.receipt.id)] = 1; });
    var lost = all.filter(function(e){ return (e.lostReceipt === true || !!s(e.mailId)) && !used[s(e.id)] && e.deleted !== true && e.archived !== true && amt(e) > 0 && !C.isCharge(e); });
    if (lost.length) {
      var pairs = []; m.noReceipt.forEach(function(c){ lost.forEach(function(r){ var p = C.pairScore(c, r); if (p) pairs.push({ c: c, r: r, p: p }); }); });
      pairs.sort(function(a, b){ return b.p.score - a.p.score; });
      var cU = {}; pairs.forEach(function(x){ if (cU[s(x.c.id)] || used[s(x.r.id)]) return; cU[s(x.c.id)] = 1; used[s(x.r.id)] = 1; rOf[s(x.c.id)] = x.r; m.matched.push({ charge: x.c, receipt: x.r, kind: x.p.kind, days: x.p.days, vendor: x.p.vendor, score: x.p.score, by: 'lost' }); });
      m = { matched: m.matched, noReceipt: m.noReceipt.filter(function(c){ return !cU[s(c.id)]; }), noCharge: m.noCharge.filter(function(r){ return !used[s(r.id)]; }) };
    }
  }
  var charges = C ? all.filter(C.isCharge) : [];
  var v = { all: all, m: m, rOf: rOf, charges: charges,
    noJob: charges.filter(function(c){ return !s(c.pid) && c.overhead !== true; }).sort(function(a, b){ return ymd(b.date) < ymd(a.date) ? -1 : 1; }),
    filed: charges.filter(function(c){ return c.jobFiled && s(c.pid); }).sort(function(a, b){ return s(b.jobFiled.at) < s(a.jobFiled.at) ? -1 : 1; }),
    noReceipt: m.noReceipt };
  MC.v = v; MC.at = Date.now(); return v;
}
function sched(){ return arr(crm().schedule); }
function suggestFor(c, v){ v = v || model(); return suggest(c, v.rOf[s(c.id)] || null, jobs(), { holder: holderOf(c), schedule: sched() }); }

/* ── 4. filing (the 📥 Needs a job fields) · undo · archive, never delete ── */
function saveExps(fn){
  return Promise.resolve(W.idbGet ? W.idbGet('expenses') : null).then(null, function(){ return null; }).then(function(list){
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { list = null; } }
    if (!Array.isArray(list) || !list.length) list = exps().slice();
    list = fn(list);
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
    return Promise.resolve(W.idbSet ? W.idbSet('expenses', list) : null).then(null, function(){}).then(function(){
      try { if (typeof W._gcHerOwnNow === 'function') W._gcHerOwnNow(); if (W._setExpenses) W._setExpenses(list); } catch (e) {}   /* a person's own click (or the screen she opened): not held as a background job */
      try { if (W._crm) W._crm.expenses = list; } catch (e) {}
      try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
      later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
      MC.v = null;
      return list;
    });
  });
}
function editOne(id, fn){ return saveExps(function(list){ return list.map(function(e){ return e && s(e.id) === s(id) ? (fn(e) || e) : e; }); }); }
function syncCardStore(c, pid){
  try { if (W._gcCardChargeList && W.idbSet) W._gcCardChargeList().then(function(tx){ var hit = false; tx = arr(tx).map(function(x){ if (s(x.id) === s(c.ccRef) || s(x.expId) === s(c.id) || 'CARD:' + s(x.id) === s(c.id)) { hit = true; return Object.assign({}, x, { pid: pid || '', overhead: false }); } return x; }); if (hit) W.idbSet('gc_card_charges', tx); }, function(){}); } catch (e) {}
}
function fileTo(cid, pid, how){
  var p = proj(pid), c = exps().filter(function(e){ return s(e.id) === s(cid); })[0];
  if (!p || !c) return Promise.resolve(false);
  var t = nowIso(), by = how === 'auto' ? 'automatic (100% match)' : myName();
  return editOne(cid, function(e){
    var rec = { pid: s(pid), how: how, by: by, at: t, job: s(p.name), why: how === 'auto' ? '100% match (job, address, name, PO)' : 'picked by the office' };
    return Object.assign({}, e, { pid: s(pid), po: jobPO(p) || e.po, overhead: false, matchedBy: by, matchedAt: t, jobFiled: rec, jobFiledPrev: { pid: s(e.pid), po: s(e.po) }, jobFiledLog: arr(e.jobFiledLog).concat([{ act: 'file', pid: s(pid), how: how, by: by, at: t }]), updatedAt: t });
  }).then(function(){ syncCardStore(c, pid); return true; });
}
function undo(cid){
  var c = exps().filter(function(e){ return s(e.id) === s(cid); })[0]; if (!c || !c.jobFiled) return Promise.resolve(false);
  var t = nowIso(), by = myName();
  return editOne(cid, function(e){
    var prev = e.jobFiledPrev || {};
    return Object.assign({}, e, { pid: s(prev.pid), po: s(prev.po), jobFiled: null, jobFiledArchive: arr(e.jobFiledArchive).concat([Object.assign({}, e.jobFiled, { undoneBy: by, undoneAt: t })]), jobAutoOff: e.jobAutoOff === true || low(e.jobFiled && e.jobFiled.how) === 'auto', jobFiledLog: arr(e.jobFiledLog).concat([{ act: 'undo', pid: s(e.pid), how: s(e.jobFiled && e.jobFiled.how), by: by, at: t }]), matchedBy: by, matchedAt: t, updatedAt: t });
  }).then(function(){ syncCardStore(c, s((c.jobFiledPrev || {}).pid)); return true; });
}
/* every charge not on a job that meets the 100% rule for exactly one job → filed (only while a money person has the screen open) */
function autoFile(){
  if (!moneyPerson()) return Promise.resolve(0);
  var v = model(true), J = jobs(), todo = v.noJob.filter(function(c){ return c.jobAutoOff !== true; }).map(function(c){ return { c: c, k: sure(c, v.rOf[s(c.id)] || null, J) }; }).filter(function(x){ return x.k.pid; });
  return todo.reduce(function(pr, x){ return pr.then(function(n){ return fileTo(x.c.id, x.k.pid, 'auto').then(function(ok){ return n + (ok ? 1 : 0); }); }); }, Promise.resolve(0));
}

/* the expense scan's "Auto-filed by PO" (a PO alone) must not file a card / bank charge that has no job: the 100% rule above files those.
   Charges with no job are left out of that one scan pass only (they stay in the list, untouched). */
function guardScan(){
  var sc = W._gcScanExpenses; if (typeof sc !== 'function' || sc.__gcCJ) return;
  var w = function(){
    var C = W._crm, all = C && C.expenses, K = CM();
    if (!Array.isArray(all) || !K) return sc.apply(this, arguments);
    var hide = all.filter(function(e){ return e && K.isCharge(e) && !s(e.pid) && !s(e.jobId) && !e._posted && !e.approved && e.overhead !== true; });
    if (!hide.length) return sc.apply(this, arguments);
    var keep = all.filter(function(e){ return hide.indexOf(e) < 0; });
    C.expenses = keep;
    try { return sc.apply(this, arguments); }
    finally { if (C.expenses === keep) C.expenses = all; else { var cur = Array.isArray(C.expenses) ? C.expenses : [], ids = {}; cur.forEach(function(x){ if (x) ids[s(x.id)] = 1; }); C.expenses = cur.concat(hide.filter(function(h){ return !ids[s(h.id)]; })); } }
  };
  try { Object.keys(sc).forEach(function(k){ w[k] = sc[k]; }); } catch (e) {}
  w.__gcCJ = true; W._gcScanExpenses = w;
}
/* the same for the accounting scan's job finder (it asks _gcBillMatch.ok before it puts a PO / address hit on an expense): a card / bank
   charge with no job gets a job from it only when that job is the one the 100% rule picks */
function guardBill(){
  var B = W._gcBillMatch; if (!B || typeof B.ok !== 'function' || B.ok.__gcCJ) return;
  var o = B.ok, w = function(e, p){
    try { var K = CM(); if (e && p && K && K.isCharge(e) && !s(e.pid) && !s(e.jobId)) { var v = model(), base = v.all.filter(function(x){ return s(x.id) === s(e.id); })[0] || e; if (sure(base, v.rOf[s(e.id)] || null, jobs()).pid !== s(p.id)) return false; } } catch (x) { warn(x); }
    return o.apply(this, arguments);
  };
  try { Object.keys(o).forEach(function(k){ w[k] = o[k]; }); } catch (e) {}
  w.__gcCJ = true; B.ok = w;
}
guardScan(); guardBill(); W.__gcScanGuard = true;   /* patch SCANGUARD: from here on the expense scan may run */

/* ── 5. the office section inside 💳 Charges with no receipt ── */
var CSS = '.cj-sec{margin-top:18px;border-top:2px solid #e2e8f0;padding-top:4px}.cj-sec h4{margin:12px 0 4px;font:800 15px Inter,-apple-system,sans-serif}.cj-sub{color:#64748b;font-size:12.5px;margin:2px 0 8px}' +
  '.cj-ch{border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin:8px 0;background:#fff;min-width:0}.cj-top{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}.cj-top b{font-size:14px}.cj-m{color:#64748b;font-size:12.5px}.cj-amt{font-weight:800;margin-left:auto}' +
  '.cj-sg{border-top:1px dashed #e2e8f0;margin-top:8px;padding-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.cj-sg .cj-jn{font-weight:700;flex:1 1 220px;min-width:0;overflow-wrap:anywhere}.cj-chips{display:flex;flex-wrap:wrap;gap:4px;flex:1 1 100%}' +
  '.cj-c{display:inline-block;border-radius:999px;padding:2px 8px;font-size:12px;line-height:18px;overflow-wrap:anywhere;max-width:100%}.cj-c.ok{background:#dcfce7;color:#166534}.cj-c.no{background:#f1f5f9;color:#64748b}' +
  '.cj-b{min-height:38px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#0f172a;font:700 13px Inter,-apple-system,sans-serif;padding:6px 10px;cursor:pointer;max-width:100%}.cj-b.pri{background:#166534;border-color:#166534;color:#fff}' +
  '.cj-sure{color:#166534;font-weight:700;font-size:12.5px}.cj-none{color:#64748b;padding:8px 0}.cj-t{width:100%;border-collapse:collapse;font-size:13px}.cj-t td,.cj-t th{border-top:1px solid #e2e8f0;padding:6px 4px;text-align:left}.cj-t th{color:#64748b;font-weight:700;font-size:12px}' +
  '#gc-cj-confirm{position:fixed;left:0;right:0;bottom:0;z-index:2147483600;background:#fff;border-top:1px solid #cbd5e1;box-shadow:0 -8px 24px rgba(15,23,42,.18);padding:14px 16px;font:14px Inter,-apple-system,sans-serif;color:#0f172a;box-sizing:border-box}' +
  '#gc-cj-confirm .cj-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.cj-badge{display:inline-block;min-width:18px;padding:0 5px;border-radius:999px;background:#b45309;color:#fff;font:800 11px/18px Inter,sans-serif;text-align:center;margin-left:4px}' +
  '#gc-cj-pm,#gc-cj-lost{position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px;box-sizing:border-box;font:14px Inter,-apple-system,sans-serif;color:#0f172a}' +
  '.cj-card{background:#fff;border-radius:14px;width:min(640px,100%);padding:16px;box-sizing:border-box}.cj-card h3{margin:0;font:800 18px Inter,-apple-system,sans-serif}.cj-x{border:1px solid #cbd5e1;background:#fff;border-radius:9px;min-width:40px;min-height:40px;font-size:17px;cursor:pointer}' +
  '.cj-f label{display:block;font-size:12.5px;color:#475569;margin:10px 0 3px;font-weight:600}.cj-f input,.cj-f select,.cj-f textarea{width:100%;box-sizing:border-box;min-height:42px;border:1px solid #cbd5e1;border-radius:9px;padding:8px 10px;font:15px Inter,-apple-system,sans-serif;color:#0f172a;background:#fff}' +
  '.cj-pmcard{display:flex;align-items:center;gap:10px;border:1px solid #fcd34d;background:#fffbeb;color:#78350f;border-radius:12px;padding:10px 12px;margin:8px 0;cursor:pointer;font:700 14px Inter,-apple-system,sans-serif;width:100%;box-sizing:border-box;text-align:left}' +
  '.cj-pl{color:#b45309;font-weight:700}' +
  '@media (max-width:700px){#gc-cj-pm,#gc-cj-lost{padding:0}.cj-card{border-radius:0;min-height:100%}.cj-amt{margin-left:0}}';
function css(){ if (D.getElementById('gc-cj-css')) return; var st = D.createElement('style'); st.id = 'gc-cj-css'; st.textContent = CSS; D.head.appendChild(st); }
function chipsHtml(l){ return '<div class="cj-chips">' + l.map(function(x){ return '<span class="cj-c ' + (x.ok ? 'ok' : 'no') + '" data-cj-chip="' + x.k + '" data-ok="' + (x.ok ? 1 : 0) + '">' + (x.ok ? '✓ ' : '✗ ') + esc(x.t) + '</span>'; }).join('') + '</div>'; }
function chargeTop(c, showAmt){ return '<div class="cj-top"><b>' + esc(s(c.vendor || c.payee || c.desc).slice(0, 60)) + '</b><span class="cj-m">' + esc(ymd(c.date)) + ' · ' + esc(cardName(c)) + (holderOf(c) ? ' · ' + esc(holderOf(c)) : '') + '</span>' + (showAmt ? '<span class="cj-amt">' + money(amt(c)) + '</span>' : '') + '</div>' + (s(c.desc) && s(c.desc) !== s(c.vendor) ? '<div class="cj-m">' + esc(s(c.desc).slice(0, 140)) + '</div>' : ''); }
function byPM(v){
  var g = {};
  v.noReceipt.forEach(function(c){ var h = holderOf(c) || 'Card holder not known', k = nk(h); var x = g[k] || (g[k] = { who: h, n: 0, oldest: 0, lost: 0 }); x.n++; x.oldest = Math.max(x.oldest, daysAgo(c.date)); });
  v.all.filter(function(e){ return e.lostReceipt === true && e.deleted !== true && e.archived !== true; }).forEach(function(e){ var h = s(e.postedBy || e.by || e.enteredBy) || 'Not known', k = nk(h); var hitK = Object.keys(g).filter(function(q){ return samePerson(g[q].who, h); })[0] || k; var x = g[hitK] || (g[hitK] = { who: h, n: 0, oldest: 0, lost: 0 }); x.lost++; });
  return Object.keys(g).map(function(k){ return g[k]; }).sort(function(a, b){ return b.n - a.n || b.oldest - a.oldest; });
}
function sectionHtml(){
  var v = model(true);
  var h = '<div class="cj-sec" id="gc-cj-sec"><h4 data-cj-sec="nojob">📋 Charges not on a job (' + v.noJob.length + ')</h4><div class="cj-sub">Suggested jobs for each one, with what matched ✓ and what did not ✗. A charge is filed by itself only at a 100% match — the job name, the address, the customer name and the PO all on the charge or its receipt, for one job only.</div>';
  if (!v.noJob.length) h += '<div class="cj-none">Every charge is on a job or overhead ✓</div>';
  v.noJob.forEach(function(c){
    var sg = suggestFor(c, v);
    h += '<div class="cj-ch" data-cj-charge="' + esc(c.id) + '">' + chargeTop(c, true) + (c.jobAutoOff ? '<div class="cj-m">↩ An automatic filing was undone — it is not filed by itself again.</div>' : '');
    if (!sg.length) h += '<div class="cj-none">No suggestion — no job had any of the evidence. Pick it in 📥 Needs a job.</div>';
    sg.forEach(function(x, i){ h += '<div class="cj-sg" data-cj-sg="' + esc(x.pid) + '" data-rank="' + (i + 1) + '"><span class="cj-jn">' + (i + 1) + '. ' + esc(x.job.name) + '<span class="cj-m"> · ' + esc(jobPO(x.job) ? 'PO ' + jobPO(x.job) + ' · ' : '') + esc(s(x.job.address)) + (custOf(x.job) ? ' · ' + esc(custOf(x.job)) : '') + '</span></span><button type="button" class="cj-b" data-cj="file" data-id="' + esc(c.id) + '" data-pid="' + esc(x.pid) + '">File to this job</button>' + chipsHtml(x.chips) + '</div>'; });
    h += '</div>';
  });
  h += '<h4 data-cj-sec="filed">✓ Filed to a job (' + v.filed.length + ')</h4>';
  if (!v.filed.length) h += '<div class="cj-none">None yet.</div>';
  v.filed.slice(0, 60).forEach(function(c){ var f = c.jobFiled || {}, p = proj(c.pid); h += '<div class="cj-ch" data-cj-filed="' + esc(c.id) + '" data-how="' + esc(f.how) + '">' + chargeTop(c, true) + '<div class="cj-sg"><span class="cj-jn">→ ' + esc(p ? p.name : f.job) + '</span>' + (f.how === 'auto' ? '<span class="cj-sure">✅ 100% match (job, address, name, PO)</span>' : '<span class="cj-m">Filed by ' + esc(f.by) + '</span>') + '<span class="cj-m">' + esc(s(f.at).slice(0, 16).replace('T', ' ')) + '</span><button type="button" class="cj-b" data-cj="undo" data-id="' + esc(c.id) + '">Undo</button></div></div>'; });
  var g = byPM(v);
  h += '<h4 data-cj-sec="bypm">👤 Receipts missing by PM</h4><div class="cj-sub">Charges on each person\'s card with no receipt, the oldest one, and the lost-receipt expenses they posted.</div>';
  h += g.length ? '<table class="cj-t" data-cj-bypm><tr><th>Card holder</th><th>No receipt</th><th>Oldest</th><th>Lost receipts</th></tr>' + g.map(function(x){ return '<tr data-cj-pm="' + esc(x.who) + '"><td>' + esc(x.who) + '</td><td>' + x.n + '</td><td>' + (x.n ? x.oldest + ' day' + (x.oldest === 1 ? '' : 's') : '—') + '</td><td>' + x.lost + '</td></tr>'; }).join('') + '</table>' : '<div class="cj-none">None ✓</div>';
  return h + '</div>';
}
function lostLabels(ov, v){
  [].slice.call(ov.querySelectorAll('[data-cm-matched]')).forEach(function(row){ var r = v.rOf[row.getAttribute('data-cm-matched')]; var ok = row.querySelector('.cm-ok'); if (r && (r.lostReceipt === true) && ok && !ok.querySelector('[data-cj-lostm]')) ok.insertAdjacentHTML('beforeend', ' · <span data-cj-lostm>Matched to lost-receipt expense</span>'); });
}
function mount(ov){
  if (!ov || !moneyPerson()) return;
  var card = ov.querySelector('.cm-card'); if (!card) return;
  css();
  var old = card.querySelector('#gc-cj-sec'); var div = D.createElement('div'); div.innerHTML = sectionHtml(); var sec = div.firstChild;
  if (old) old.replaceWith(sec); else card.appendChild(sec);
  try { lostLabels(ov, model()); } catch (e) { warn(e); }
}
function redraw(){ var ov = D.getElementById('gc-cm-ov'); if (ov) mount(ov); }
var WIRED = typeof WeakSet === 'function' ? new WeakSet() : null;
function wire(ov){
  if (!ov || (WIRED && WIRED.has(ov)) || ov.__cj) return; ov.__cj = 1; if (WIRED) WIRED.add(ov);
  try { new MutationObserver(function(){ if (!ov.querySelector('#gc-cj-sec')) mount(ov); }).observe(ov, { childList: true }); } catch (e) { warn(e); }
  ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-cj]'); if (!b) return;
    var a = b.getAttribute('data-cj'), id = b.getAttribute('data-id');
    if (a === 'file') confirmFile(id, b.getAttribute('data-pid'));
    else if (a === 'undo') { b.disabled = true; undo(id).then(redraw); }
  });
  mount(ov);
  autoFile().then(function(n){ if (n) redraw(); }, warn);
}
function confirmFile(cid, pid){
  css();
  var c = exps().filter(function(e){ return s(e.id) === s(cid); })[0], p = proj(pid); if (!c || !p) return;
  var old = D.getElementById('gc-cj-confirm'); if (old) old.remove();
  var sh = D.createElement('div'); sh.id = 'gc-cj-confirm'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('data-gc-keep', '1');
  sh.innerHTML = '<b>File this charge to ' + esc(p.name) + '?</b><div class="cj-m" style="margin-top:4px">' + esc(ymd(c.date)) + ' · ' + esc(s(c.vendor || c.desc)) + ' · ' + money(amt(c)) + (jobPO(p) ? ' → PO ' + esc(jobPO(p)) : '') + '. It goes on that job\'s costs; Undo puts it back.</div><div class="cj-row"><button type="button" class="cj-b pri" data-cjc="yes">File to this job</button><button type="button" class="cj-b" data-cjc="no">Cancel</button></div>';
  sh.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-cjc]'); if (!b) return; var y = b.getAttribute('data-cjc') === 'yes'; if (y) { b.disabled = true; fileTo(cid, pid, 'office').then(function(){ sh.remove(); redraw(); }); } else sh.remove(); });
  D.body.appendChild(sh);
}
function open(){
  if (!moneyPerson() || !CM() || typeof CM().open !== 'function') return null;
  var ov = CM().open(); if (ov) wire(ov);
  loadCards().then(function(){ redraw(); });
  return ov;
}
/* the 💳 Charges with no receipt button opens the card match list; the section goes in it */
D.addEventListener('click', function(e){ try { if (e.target && e.target.closest && e.target.closest('#gc-cm-btn')) later(function(){ var ov = D.getElementById('gc-cm-ov'); if (ov) { wire(ov); loadCards().then(redraw); } }, 0); } catch (x) { warn(x); } });

/* ── 6. PMs: 🧾 Receipts to post ── */
function mine(){ var v = model(); return v.noReceipt.filter(isMine).sort(function(a, b){ return ymd(a.date) < ymd(b.date) ? -1 : ymd(a.date) > ymd(b.date) ? 1 : 0; }); }
function phoneFile(){ return W._gcPhoneFile || {}; }
function receiptMenuFor(p){ if (p && typeof phoneFile().receiptMenu === 'function') { var sh = phoneFile().receiptMenu(p); try { if (sh && sh.ov) addLostButton(sh.ov); } catch (e) { warn(e); } return sh; } if (p) return lostForm({ pid: p.id }); return null; }
function openPM(){
  if (!staff()) return null;
  css();
  var old = D.getElementById('gc-cj-pm'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gc-cj-pm'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-pu-own', '1');
  D.body.appendChild(ov);
  drawPM(ov);
  loadCards().then(function(){ if (ov.isConnected) drawPM(ov); });
  ov.addEventListener('click', function(e){
    if (e.target === ov) { ov.remove(); return; }
    var b = e.target.closest && e.target.closest('[data-cjp]'); if (!b) return;
    var a = b.getAttribute('data-cjp'), id = b.getAttribute('data-id'), c = exps().filter(function(x){ return s(x.id) === s(id); })[0];
    if (a === 'x') ov.remove();
    else if (a === 'add' && c) { var p = proj(c.pid || c.pmPickedPid); if (p) { ov.remove(); receiptMenuFor(p); } }
    else if (a === 'lost' && c) { ov.remove(); lostForm({ chargeId: c.id, pid: s(c.pid || c.pmPickedPid), date: ymd(c.date), vendor: s(c.vendor || c.payee), cardId: s(c.cardId), bank: low(c.source) === 'bank-statement' }); }
    else if (a === 'pick' && c) { var pid = b.getAttribute('data-pid'), pp = proj(pid); if (!pp) return; b.disabled = true; var t = nowIso(); editOne(id, function(x){ return Object.assign({}, x, { pmPickedPid: pid, pmPickedBy: myName(), pmPickedAt: t, updatedAt: t }); }).then(function(){ ov.remove(); receiptMenuFor(pp); }); }
  });
  return ov;
}
function drawPM(ov){
  var L = mine(), v = model();
  var h = '<div class="cj-card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3>🧾 Receipts to post (' + L.length + ')</h3><div class="cj-sub">Charges on your company card with no receipt yet, oldest first. Post the receipt to the job so its P&L is right. Lost it? Post the expense.</div></div><button type="button" class="cj-x" data-cjp="x" aria-label="Close">✕</button></div>';
  if (!L.length) h += '<div class="cj-none">Every charge on your card has a receipt ✓</div>';
  L.forEach(function(c){
    var p = proj(c.pid) || proj(c.pmPickedPid), d = daysAgo(c.date);
    h += '<div class="cj-ch" data-cjp-charge="' + esc(c.id) + '">' + chargeTop(c, true) + '<div class="cj-m" style="margin-top:4px"><b style="color:' + (d >= 7 ? '#b91c1c' : '#b45309') + '">' + d + ' day' + (d === 1 ? '' : 's') + ' waiting</b> · ' + (p ? esc(p.name) : 'Job not known yet') + '</div>';
    if (p) h += '<div class="cj-sg"><button type="button" class="cj-b pri" data-cjp="add" data-id="' + esc(c.id) + '">🧾 Add receipt</button><button type="button" class="cj-b" data-cjp="lost" data-id="' + esc(c.id) + '">📝 Lost receipt</button></div>';
    else {
      var sg = suggestFor(c, v);
      h += '<div class="cj-sg"><span class="cj-m" style="flex:1 1 100%">Which job was it for?</span>' + (sg.length ? sg.map(function(x){ return '<button type="button" class="cj-b" data-cjp="pick" data-id="' + esc(c.id) + '" data-pid="' + esc(x.pid) + '">' + esc(x.job.name) + '</button>'; }).join('') : '<span class="cj-m">No suggestion — post a lost-receipt expense and pick the job there.</span>') + '<button type="button" class="cj-b" data-cjp="lost" data-id="' + esc(c.id) + '">📝 Lost receipt</button></div>';
    }
    h += '</div>';
  });
  ov.innerHTML = h + '</div>';
}

/* ── 7. 📝 Lost receipt — post the expense (the "Type it in" job expense, marked lostReceipt) ── */
var CATS = ['Materials', 'Fuel', 'Equipment', 'Tools', 'Permits & fees', 'Dump / disposal', 'Meals', 'Other'];
function lostForm(o){
  o = o || {}; css();
  var old = D.getElementById('gc-cj-lost'); if (old) old.remove();
  var ov = D.createElement('div'); ov.id = 'gc-cj-lost'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-pu-own', '1');
  var cards = CARDS.map(function(k){ return '<option value="card:' + esc(k.id) + '"' + (s(o.cardId) && s(o.cardId) === s(k.id) ? ' selected' : '') + '>💳 ' + esc((s(k.nickname || k.name) || s(k.type) || 'Company card') + (k.last4 ? ' ····' + k.last4 : '')) + '</option>'; }).join('');
  var J = jobs().filter(liveJob).filter(function(p){ return !/^(completed?|closed)$/i.test(s(p.status)) || s(p.id) === s(o.pid); });
  ov.innerHTML = '<div class="cj-card cj-f"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3>📝 Lost receipt — post the expense</h3><div class="cj-sub">No receipt? Post what it was. It goes on the job marked "No receipt (lost)" and helps match the card or bank charge.</div></div><button type="button" class="cj-x" data-cjl="x" aria-label="Close">✕</button></div>' +
    '<label for="cj-l-amt">Amount ($)</label><input id="cj-l-amt" type="text" inputmode="decimal" placeholder="Type the amount" autocomplete="off">' +
    '<label for="cj-l-date">Date</label><input id="cj-l-date" type="date" value="' + esc(o.date || todayYmd()) + '">' +
    '<label for="cj-l-vendor">Store / vendor</label><input id="cj-l-vendor" type="text" value="' + esc(o.vendor) + '" placeholder="e.g. the store name">' +
    '<label for="cj-l-what">What it was for</label><input id="cj-l-what" type="text" placeholder="e.g. screws and caulk for the bath">' +
    '<label for="cj-l-cat">Category</label><select id="cj-l-cat">' + CATS.map(function(c){ return '<option>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<label for="cj-l-paid">Paid with</label><select id="cj-l-paid"><option value="">— pick —</option>' + cards + '<option value="bank"' + (o.bank ? ' selected' : '') + '>🏦 Company bank account</option><option value="cash">💵 Cash</option><option value="personal">My own card / money</option></select>' +
    '<label for="cj-l-job">Job</label><select id="cj-l-job"><option value="">— pick the job —</option>' + J.map(function(p){ return '<option value="' + esc(p.id) + '"' + (s(p.id) === s(o.pid) ? ' selected' : '') + '>' + esc((jobPO(p) ? 'PO ' + jobPO(p) + ' · ' : '') + s(p.name)) + '</option>'; }).join('') + '</select>' +
    '<label for="cj-l-note">Note (optional)</label><textarea id="cj-l-note" rows="2"></textarea>' +
    '<div id="cj-l-msg" class="cj-m" style="color:#b91c1c;min-height:18px;margin-top:6px"></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button type="button" class="cj-b pri" data-cjl="save">Post the expense</button><button type="button" class="cj-b" data-cjl="x">Cancel</button></div></div>';
  D.body.appendChild(ov);
  if (!CARDS.length) loadCards().then(function(){ if (!CARDS.length || !ov.isConnected) return; var sel = ov.querySelector('#cj-l-paid'); if (sel && !sel.querySelector('option[value^="card:"]')) sel.querySelector('option').insertAdjacentHTML('afterend', CARDS.map(function(k){ return '<option value="card:' + esc(k.id) + '"' + (s(o.cardId) === s(k.id) ? ' selected' : '') + '>💳 ' + esc((s(k.nickname || k.name) || 'Company card') + (k.last4 ? ' ····' + k.last4 : '')) + '</option>'; }).join('')); });
  ov.addEventListener('click', function(e){
    if (e.target === ov) { ov.remove(); return; }
    var b = e.target.closest && e.target.closest('[data-cjl]'); if (!b) return;
    if (b.getAttribute('data-cjl') === 'x') { ov.remove(); return; }
    var q = function(id){ return s((ov.querySelector('#' + id) || {}).value); }, msg = ov.querySelector('#cj-l-msg');
    var a = Math.round(num(q('cj-l-amt')) * 100) / 100, pid = q('cj-l-job'), paid = q('cj-l-paid'), vendor = q('cj-l-vendor'), what = q('cj-l-what');
    if (!(a > 0)) { msg.textContent = 'Type the amount you paid.'; return; }
    if (!vendor) { msg.textContent = 'Type the store / vendor.'; return; }
    if (!what) { msg.textContent = 'Say what it was for.'; return; }
    if (!paid) { msg.textContent = 'Pick what you paid with.'; return; }
    if (!proj(pid)) { msg.textContent = 'Pick the job.'; return; }
    b.disabled = true;
    postLost({ amount: a, date: q('cj-l-date') || todayYmd(), vendor: vendor, what: what, category: q('cj-l-cat'), paid: paid, pid: pid, note: q('cj-l-note'), chargeId: s(o.chargeId) }).then(function(rec){
      ov.querySelector('.cj-card').innerHTML = '<h3>✓ Posted</h3><div class="cj-sub" style="margin-top:6px">' + esc(rec.desc) + ' · ' + money(rec.amt) + ' on ' + esc((proj(rec.pid) || {}).name) + '. It will be matched to the card or bank charge.</div><button type="button" class="cj-b pri" data-cjl="x">Done</button>';
    }, function(err){ b.disabled = false; msg.textContent = 'Not saved: ' + s(err && err.message || err); });
  });
  return ov;
}
function postLost(o){
  var t = nowIso(), paid = s(o.paid), k = /^card:/.test(paid) ? CARDS.filter(function(x){ return s(x.id) === paid.slice(5); })[0] : null;
  var rec = { id: 'EXP-LR-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: s(o.pid), type: 'expense', vendor: s(o.vendor), payee: s(o.vendor), desc: 'No receipt (lost) — ' + s(o.what), what: s(o.what), amt: num(o.amount), amount: num(o.amount),
    category: s(o.category) || 'Materials', status: 'approved', date: ymd(o.date) || todayYmd(), source: 'field', lostReceipt: true, receiptStatus: 'lost', noReceipt: 'No receipt (lost)', receipt: false,
    paidWith: k ? 'card' : paid === 'bank' ? 'bank' : paid === 'cash' ? 'cash' : 'personal', cardId: k ? s(k.id) : '', cardLast4: k ? s(k.last4) : '', note: s(o.note), memo: s(o.note), forChargeId: s(o.chargeId),
    by: myName(), enteredBy: myName(), postedBy: myName(), postedAt: t, at: t, enteredAt: t, updatedAt: t };
  if (!(rec.amt > 0)) return Promise.reject(new Error('no amount'));
  return saveExps(function(list){ return list.concat([rec]); }).then(function(){ return rec; });
}
/* the receipt menu (📷 Take photo / 🖼 Choose photo / 📄 Choose file / ✏️ Type it in) gets 📝 Lost receipt */
function addLostButton(ov){
  if (!ov || ov.querySelector('[data-cj-lost]')) return;
  var pid = s(ov.getAttribute('data-gc-rcmenu')), card = ov.querySelector('.pf-card'), cancel = card && card.querySelector('[data-rc-src="x"]'); if (!card) return;
  var b = D.createElement('button'); b.type = 'button'; b.className = 'pf-btn'; b.setAttribute('data-cj-lost', pid);
  b.innerHTML = '📝 <span>Lost receipt — post the expense<small>No receipt? Post what it was for</small></span>';
  b.addEventListener('click', function(e){ e.stopPropagation(); try { ov.remove(); } catch (x) {} lostForm({ pid: pid }); });
  if (cancel) card.insertBefore(b, cancel); else card.appendChild(b);
}

/* ── 8. where the counts show: phone home / My day, the phone job screen's 🧾 tile, the job's 📊 Job P&L ── */
function jobNow(){ var cj = W._gcCurrentJob, pid = cj && typeof cj === 'object' ? s(cj.id) : s(cj); if (!pid) { try { pid = s(W._gcOpenProject && W._gcOpenProject.id) || s(sessionStorage.getItem('grayco_openpid')); } catch (e) {} } return proj(pid); }
function noRecOnJob(pid){ return model().noReceipt.filter(function(c){ return s(c.pid) === s(pid); }).length; }
function setTxt(el, t){ if (el && el.textContent !== t) el.textContent = t; }
function paint(){
  guardScan(); guardBill();
  [].slice.call(D.querySelectorAll('#gc-pf-ov[data-gc-rcmenu]')).forEach(addLostButton);
  if (!CM() || !staff()) return;
  var hosts = [].slice.call(D.querySelectorAll('.gc-pmf[data-pmf-app="pm"], #gc-ai-day, [data-cj-host]'));
  var n = -1;
  hosts.forEach(function(hst){
    if (n < 0) n = mine().length;
    var b = hst.querySelector(':scope > .cj-pmcard');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { css(); b = D.createElement('button'); b.type = 'button'; b.className = 'cj-pmcard'; b.setAttribute('data-cj-pmcard', '1'); b.setAttribute('data-gc-keep', '1'); b.addEventListener('click', function(e){ e.stopPropagation(); openPM(); }); var at = hst.id === 'gc-ai-day' ? hst.querySelector('.hd') : null; if (at && at.nextSibling) hst.insertBefore(b, at.nextSibling); else hst.insertBefore(b, hst.firstChild); }
    setTxt(b, '🧾 Receipts to post (' + n + ') — oldest ' + daysAgo((mine()[0] || {}).date) + ' days ›');
  });
  /* the phone job screen's 🧾 receipt tile */
  [].slice.call(D.querySelectorAll('#_gcJobDash [data-pmf-a="receipt"],#_gcJobDash [data-fs-j="receipt"],#_gcJobDash [data-fm="receipt"]')).forEach(function(t){
    var p = proj(t.getAttribute('data-pid')) || jobNow(), k = p ? noRecOnJob(p.id) : 0, bd = t.querySelector('.cj-badge');
    if (!k) { if (bd) bd.remove(); return; }
    if (!bd) { css(); bd = D.createElement('span'); bd.className = 'cj-badge'; bd.setAttribute('data-cj-badge', '1'); bd.setAttribute('title', 'charges with no receipt'); t.appendChild(bd); }
    setTxt(bd, String(k));
  });
  /* the job's 📊 Job P&L */
  [].slice.call(D.querySelectorAll('main div > b, #_gcJobDash div > b')).filter(function(x){ return /^📊 Job P&L/.test(s(x.textContent)); }).forEach(function(bh){
    var box = bh.parentElement, p = jobNow(), k = p ? noRecOnJob(p.id) : 0, sp = box.querySelector('[data-cj-pl]');
    if (!k) { if (sp) sp.remove(); return; }
    if (!sp) { css(); sp = D.createElement('span'); sp.className = 'cj-pl'; sp.setAttribute('data-cj-pl', '1'); bh.insertAdjacentElement('afterend', sp); }
    setTxt(sp, ' · ⚠ ' + k + ' charge' + (k === 1 ? '' : 's') + ' with no receipt (costs may not be complete)');
  });
}
var moT = null;
try { new MutationObserver(function(list){
  for (var i = 0; i < list.length; i++) { var add = list[i].addedNodes; for (var j = 0; j < add.length; j++) { var nd = add[j]; if (nd && nd.id === 'gc-pf-ov' && nd.getAttribute && nd.getAttribute('data-gc-rcmenu') != null) addLostButton(nd); if (nd && nd.id === 'gc-cm-ov' && moneyPerson()) wire(nd); } }
  if (moT) return; moT = later(function(){ moT = null; try { if (!D.hidden) paint(); } catch (e) { warn(e); } }, 500);
}).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) { warn(e); }

/* the page's watchers can be slowed down: a tap also checks (local only — nothing reaches the cloud) */
function check(){ try { [].slice.call(D.querySelectorAll('#gc-pf-ov[data-gc-rcmenu]')).forEach(addLostButton); var ov = D.getElementById('gc-cm-ov'); if (ov && moneyPerson()) { wire(ov); if (!ov.querySelector('#gc-cj-sec')) mount(ov); } } catch (e) { warn(e); } }
function onTap(){ later(check, 60); later(check, 700); later(function(){ try { if (!D.hidden) paint(); } catch (e) { warn(e); } }, 900); }
D.addEventListener('pointerup', onTap, true); D.addEventListener('keyup', function(e){ if (e.key === 'Enter' || e.key === ' ') onTap(); }, true);
later(function(){ try { paint(); } catch (e) {} }, 4000);

W._gcChargeJobs = { four: four, sure: sure, suggest: suggest, norm: norm, poNorm: poNorm, model: model, suggestFor: suggestFor, holderOf: holderOf, fileTo: fileTo, undo: undo, autoFile: autoFile, open: open, mount: mount, openPM: openPM, mine: mine, lostForm: lostForm, postLost: postLost, paint: paint, byPM: function(){ return byPM(model(true)); }, loadCards: loadCards };
try { console.log('[GC] 📋 CHARGEJOBS: charges not on a job (suggested jobs, 100% rule) · 🧾 Receipts to post · 📝 Lost receipt (window._gcChargeJobs)'); } catch (e) {}
})();
