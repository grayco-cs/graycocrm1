/* ── patch CONTRACTAMT (owner 12/4, the Projects list with Contract $0.00 / Profit $0.00 on job after job: "these jobs haven't been
   reading the contracts and prices in them to then make that the contract number on project here").
   Two numbers on a job, never mixed:
     · ESTIMATE (estValue) — an estimate / proposal / our bid / a sub bid that nobody signed. The job stays in its estimating or bidding
       stage (the existing colors), the Projects list shows "preliminary" and a grey "Est. $X". Never in the Contract column, Profit,
       P&L, revenue, backlog or any accounting total.
     · CONTRACT — only once a BINDING paper exists: the customer signed and returned it in the customer portal, a PM / any staff member
       put the signed paper on the job (file named signed / executed, or a signature on the paper), or marked the estimate signed
       (✍️ Signed on the Projects list). At that moment the signed total becomes the contract and the job turns green (active) by
       itself — no prompt. Signed (approved) change orders add to it. Several signed base papers: the most recently signed one is
       used, the others are listed, never added together.
   A contract a person typed always wins: when the signed papers say something else the list shows "📄 Signed total $T — use it?"
   (admin / office / PM, by role). An amount the reader is not sure of shows "❓ check contract amount — open the file", never a
   guess. Every change is logged on the job (contractLog: what, from which paper, who, when, the stage and value before) and an
   admin can ↩ Undo it (the stage and value come back and that paper is not used again by itself). Jobs that are lost, cancelled,
   dead or archived are never touched.
   Accounting counts a job's contract only when the job is real work by the existing rule (window._gcJobCounts: approved, active,
   complete … — never bidding / estimating / lost / cancelled): window._gcAcctContract(p).
   It runs on the computer of an admin, the office or a PM (by role): once when the CRM has loaded, and again when the Projects list
   or a job page is drawn after the jobs or their papers changed. No timer reaches the cloud; each paper is fetched once (the
   answer is kept on the job: contractDocReads).
   Console: _gcCAmt.run(), .plan(job), .read(text), .state() ── */
(function(){
'use strict';
var W = window, D = document;
if (W._gcCAmt) return;
var ST = W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function nowIso(){ return new Date().toISOString(); }
function money(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC contract amount]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }

/* ── the stages (the existing ones) ── */
var PIPE = /^(bidding|estimating)$/i;
var DEAD = /lost|cancel|dead|declin|deleted|void/i;
function stOf(p){ return low(p && (p.status || p.stage || p.jobStatus)); }
function isDead(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || DEAD.test(stOf(p)); }
function isPipe(p){ return !!p && PIPE.test(stOf(p)); }
/* the accounting gate: the existing "real work" rule (approved, active, complete …; never bidding / estimating / lost / cancelled) */
function counts(p){
  if (!p || p.deleted === true || p._deleted === true || DEAD.test(stOf(p))) return false;
  try { if (typeof W._gcJobCounts === 'function') return !!W._gcJobCounts(p); } catch (e) {}
  return /^(approved|active|completed?|closed|done|in[ _-]?progress)$/i.test(stOf(p));
}
function projById(pid){ return arr(crm().projects).filter(function(p){ return p && String(p.id) === String(pid); })[0] || null; }
/* ── the release (owner 12/4: "no automatic backfill of past jobs"): only papers, signatures and estimates that come in from this
   moment on are acted on. A job made before it whose stage has not changed since keeps its status, values and the money totals it
   had (the old sums) — it only gets the "❓ add contract amount" hint. ── */
var RELEASE_AT = '2026-12-04T04:30:00Z';   /* this release: papers, signatures and estimates from here on */
var SINCE = +W.__GC_CAMT_SINCE__ || Date.parse(RELEASE_AT);
function ts(v){ var t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function isNewEvent(at){ return ts(at) >= SINCE; }
/* BACKFILL (owner 12/4 later: "shouldn't contracts and signed estimates be updating the contract prices — especially for the Head
   Start ones — make that live asap"): a job that is real work (active / approved / on hold / completed — never bidding, estimating,
   lost, cancelled or archived) takes its SIGNED papers whenever they were signed. An admin's computer reads the older ones, in
   small batches; a typed amount and an admin's override are never overwritten. */
var BFST = /^(active|approved|on[ _-]?hold|completed?|closed|done|in[ _-]?progress)$/i;
function wide(p){ return !!p && !isDead(p) && BFST.test(stOf(p)); }
function fresh(p, at){ return wide(p) || isNewEvent(at); }
function isNewJob(p){
  if (!p) return false;
  if (p.contractOverride) return true;
  var t = Math.max(ts(p.createdAt || p.created), ts(p.statusChangedAt), ts(p.contractSigned && p.contractSigned.at));
  arr(p.contractLog).forEach(function(x){ t = Math.max(t, ts(x && x.at)); });
  return t >= SINCE;
}
/* an admin's override (Admin by role): 'signed' = a contract, 'preliminary' = not; wins until an admin clears it */
function ovr(p){ var o = p && p.contractOverride; return o && /^(signed|preliminary)$/.test(s(o.state)) ? o : null; }
W._gcAcctCounts = function(p){ if (p != null && typeof p !== 'object') p = projById(p); var o = ovr(p); if (o) return o.state === 'signed' && !(p.deleted === true || DEAD.test(stOf(p))); return isNewJob(p) ? counts(p) : true; };
/* the contract with its signed (approved) change orders, for P&L revenue */
W._gcAcctTotal = function(p){ if (p != null && typeof p !== 'object') p = projById(p); if (p && !ovr(p) && !isNewJob(p)) return num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); if (!W._gcAcctCounts(p)) return 0; var t = W._gcAcctContract(p); cosOf(p.id).forEach(function(c){ t += num(c.amt != null ? c.amt : c.amount); }); return r2(t); };
W._gcAcctContract = function(p){ if (p != null && typeof p !== 'object') p = projById(p); var v = num(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); if (p && !ovr(p) && !isNewJob(p)) return v; return W._gcAcctCounts(p) ? v : 0; };   /* a past job: what it counted before */

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function myName(){ var u = meU(); if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} var u = meU(); return s(u && u.role); }
function isAdmin(){
  if (!myEmail()) return false;
  try { var st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; if (st && st.admin && st.viewAs) return /^admin/i.test(s(st.viewAs)); } catch (e) {}
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {}
  var u = meU(); return /^admin/i.test(role()) || !!(u && (/^admin/i.test(s(u.role)) || low(u.payType) === 'owner'));
}
/* admin, the office, a PM (an APM counts) */
function isStaffMoney(){
  if (isAdmin()) return true;
  var r = role() + ' ' + s(meU() && meU().role);
  return /office|project manager|\bpm\b|\bapm\b|assistant\s*(pm|project)/i.test(r);
}

/* ── the papers ── */
function docPid(d){ return s(d && (d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId))); }
function docName(d){ return s(d && (d.name || d.fileName || d.title)); }
function docExt(d){ var m = /\.([a-z0-9]{2,5})$/i.exec(docName(d)) || /\.([a-z0-9]{2,5})$/i.exec(s(d && d.ref)); return m ? m[1].toLowerCase() : ''; }
function nmz(t){ return ' ' + low(t).replace(/\.[a-z0-9]{2,5}$/, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
var NOT_BASE = /\bsub ?contract|\bsub(contractor)? ?agreement|\bsubs?\b|invoice|\blien\b|waiver|insurance|\bcoi\b|\bw ?9\b|payroll|pay ?app|vendor|supplier|\bbid ?(tab|form|list)|schedule of values|\bsov\b|warranty|completion|readme|exhibit|amendment|scope of work only/;
var CO_RX = /change ?order|\bco ?\d|\bco ?#/;
var BASE_RX = /contract|agreement|proposal|estimate|\bquote\b|\baward|purchase order|\bnotice to proceed\b/;
var SIGNED_NAME = /\b(signed|executed|countersigned|fully executed|accepted)\b/;
var UNSIGNED_NAME = /\bunsigned\b|\bnot signed\b|\bto (be )?sign\b|\bfor signature\b|\bplease sign\b|\bsign here\b|\bdraft\b/;
/* 'base' (a contract / proposal / estimate a customer can sign), 'co' (a change order), '' (anything else: a sub's paper, an invoice …) */
function docKind(d){
  if (!d || d.deleted === true || d._deleted === true || d.archived === true) return '';
  var n = nmz(docName(d)), cat = low(d.cat);
  if (/\bsub/.test(cat) || /invoice|lien|insurance|\bcoi\b|w-?9|payroll|photo/.test(cat)) return '';
  if (CO_RX.test(n) || /change order/.test(cat)) return /\bsub/.test(n) ? '' : 'co';
  if (NOT_BASE.test(n)) return '';
  if (BASE_RX.test(n) || /^(contracts?|estimates?|proposals?)$/.test(cat) || (cat === 'customer portal' && s(d.source) === 'portal-signature')) return 'base';
  return '';
}
function readable(d){ return /^(pdf|docx)$/.test(docExt(d)) && (/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(d.ref)) || /^data:/i.test(s(d.data || d.url))); }
/* signed by its own record or its name (the text can add it: read.sig) */
function docSignedMark(d){
  if (!d) return false;
  if (s(d.source) === 'portal-signature' || d.customerSigned === true || d.signed === true || s(d.signedAt) || s(d.signedBy) || /^signed$/i.test(s(d.esignStatus || d.signStatus))) return true;
  var n = nmz(docName(d)); return SIGNED_NAME.test(n) && !UNSIGNED_NAME.test(n);
}
function docAt(d){ return s(d && (d.signedAt || d.uploadedAt || d.savedAt || d.createdAt || d.uploaded)); }

/* ── the reader: text → { amount, label, conf, sig } | { unsure, why, sig } ──
   The old reader (CONTRACTREAD) found no amount in any of the 45 papers it read on the live jobs: it only knew "Contract Sum /
   Price / Amount" style labels (never "Total", "Proposal Total", "Total Price", "Total Investment"), and its "not this number"
   words matched inside other words ("rate" in separate / corporate / accurate, "limit" in limited, "retain" in retainage), so a
   contract sum next to them was thrown away. Here: whole words only, a ranked list of labels, and two different amounts for the same
   label rank → not sure (❓), never a guess. */
var LABELS = [
  /\b(?:original\s+|adjusted\s+|revised\s+)?contract\s+(?:sum|price|amount|total|value)\b|\btotal\s+(?:contract|agreement)(?:\s+(?:sum|price|amount|value))?\b|\bamount\s+of\s+(?:the\s+|this\s+)?(?:contract|agreement)\b|\bguaranteed\s+maximum\s+price\b|\bGMP\b|\blump\s+sum(?:\s+(?:price|amount|of))?\b|\b(?:the\s+)?sum\s+of\b/i,
  /\b(?:proposal|estimate|bid|quote|project|job|award)\s+(?:total|amount|price)\b|\bamount\s+of\s+(?:the\s+)?award\b|\btotal\s+(?:proposal|estimate|bid|price|project(?:\s+(?:cost|price))?|investment|amount|cost|due\s+at\s+signing|po|purchase\s+order)(?:\s+(?:amount|value|total))?\b|\bgrand\s+total\b|\bpurchase\s+order\s+(?:total|amount|value)\b|\bpo\s+(?:total|amount|value)\b|\bnot\s+to\s+exceed\b/i,
  /^\s*total\b|\btotal\s*:/i
];
/* "not this number": whole words only (the old reader matched "rate" inside separate / corporate, "limit" inside limited) */
var BAD = /\b(?:insurance|limits?|occurrences?|aggregate|liquidated|per\s+day|per\s+diem|retainage|deductibles?|bonds?|penalty|unit\s+prices?|allowances?|deposits?|down\s*payment|sub-?\s*totals?|tax(?:es)?|balance|paid|change\s+orders?|hourly|rates?|per\s+(?:sf|sq|lf|ea|hour|hr|unit|each)|optional|alternates?|credits?|contractor'?s\s+fee|fee)\b/i;
var MONEY = /\$\s?\d[\d,]*(?:\.\d{1,2})?|\b\d{1,3}(?:,\d{3})+(?:\.\d{2})?\b/g;
function moneyIn(t){ var m, out = []; MONEY.lastIndex = 0; while ((m = MONEY.exec(t))) { var after = t.slice(m.index + m[0].length, m.index + m[0].length + 12); if (/^\s*(\/|per\b|each\b|ea\b|sf\b|lf\b|hr\b|%)/i.test(after)) continue; var v = num(m[0]); if (v >= 100 && v < 1e9) out.push(r2(v)); } return out; }
var SIG_RX = /\/s\/\s*\S|\b(?:[Ss]igned|[Aa]ccepted|[Aa]pproved)\s+(?:[Aa]nd\s+[Aa]greed\s+)?[Bb]y\s*:?\s*(?:\/s\/\s*)?[A-Z][a-z]|\b(?:digitally|electronically)\s+signed\b|\bsigned\s+in\s+the\s+customer\s+portal\b/;
function readText(text){
  var t = String(text || ''), sig = SIG_RX.test(t);
  var lines = t.split(/\n+/).map(function(l){ return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  if (!lines.length || !/[a-z]{3}/i.test(t)) return { unsure: true, why: 'no text in the file (a scan?)', sig: false };
  var tiers = [[], [], []];
  lines.forEach(function(l, i){
    for (var k = 0; k < LABELS.length; k++) {
      var rx = new RegExp(LABELS[k].source, 'gi'), m, got = false, guard = 0;
      while ((m = rx.exec(l)) && guard++ < 50) {   /* every label on the line (a PDF can come out as one long line) */
        if (!m[0]) { rx.lastIndex++; continue; }
        var pre = l.slice(0, m.index), cut = Math.max(pre.lastIndexOf('§'), pre.lastIndexOf('. '), pre.lastIndexOf('; '), m.index - 80, 0);   /* the clause the label is in: "Alternates, if any, included in the Contract Sum: …" */
        var head = l.slice(cut, m.index + m[0].length);
        if (BAD.test(head)) continue;
        /* the words after the label: the rest of the line and, when a PDF wrapped the sentence, the next lines — up to the next "§",
           never into a line about insurance / alternates / allowances … (a table: the amount in the next cell / line) */
        var flow = l.slice(m.index + m[0].length);
        for (var j = i + 1; j < lines.length && flow.length < 200; j++) { if (BAD.test(lines[j]) || LABELS[0].test(lines[j]) && j > i + 1) break; flow += ' ' + lines[j]; }
        var sec = flow.indexOf('§'); if (sec >= 0) flow = flow.slice(0, sec);
        var t1 = 180; while (t1 < flow.length && /[\d,.$ ]/.test(flow.charAt(t1))) t1++;   /* never cut an amount in two */
        var tail = flow.slice(0, t1), vs = moneyIn(tail);
        if (!vs.length) continue;
        tiers[k].push({ v: vs[0], label: m[0].replace(/\s+/g, ' ').trim() }); got = true;
      }
      if (got) return;
    }
  });
  for (var k = 0; k < tiers.length; k++) {
    if (!tiers[k].length) continue;
    var dist = {}; tiers[k].forEach(function(x){ dist[x.v.toFixed(2)] = x; });
    var keys = Object.keys(dist);
    if (keys.length === 1) return { amount: dist[keys[0]].v, label: dist[keys[0]].label, conf: 3 - k, sig: sig };
    return { unsure: true, why: keys.length + ' different amounts for "' + tiers[k][0].label + '"', sig: sig };
  }
  /* no label: the largest amount in the paper when it stands on one of its last lines (a total at the foot of a table / the page) */
  var all = [], foot = [];
  lines.forEach(function(l, i){ if (BAD.test(l)) return; var v = moneyIn(l); all = all.concat(v); if (i >= lines.length - 5) foot = foot.concat(v); });
  if (foot.length) {
    var mx = Math.max.apply(null, all), fm = Math.max.apply(null, foot);
    if (fm === mx && all.filter(function(v){ return v === mx; }).length >= 1) return { amount: mx, label: 'the amount on the last lines', conf: 1, sig: sig };
  }
  return { unsure: true, why: 'no labelled total in the file', sig: sig };
}
async function fetchText(d){
  var b;
  if (/^sb:crm-files\//.test(s(d.ref))) { if (typeof W._gcFileBlob !== 'function') throw new Error('the file store is not on this page'); b = await W._gcFileBlob(d.ref); }
  else { var r = await W.fetch(s(d.data || d.url)); b = await r.blob(); }
  if (!b || b.size > 25 * 1048576) return '';
  var u8 = new Uint8Array(await b.arrayBuffer()), ext = docExt(d);
  if (ext === 'pdf' && typeof W._gcPdfText === 'function') return s(await W._gcPdfText(u8));
  if (ext === 'docx' && typeof W._gcDocxText === 'function') return s(await W._gcDocxText(u8));
  return '';
}

/* ── estimates (the estimate builder, PlanBuilder, our bids): only ever the ESTIMATE, unless signed ── */
function estList(){ var l = null; try { l = W._gcEST && W._gcEST.all ? W._gcEST.all() : null; } catch (e) {} if (!Array.isArray(l) || !l.length) l = W._gcEstimatesState; if (!Array.isArray(l) || !l.length) l = crm().estimates; return arr(l); }
function estSigned(e){ return !!e && (low(e.contractStatus) === 'signed' || e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted)$/i.test(s(e.status))); }
function estTotal(e){ return r2(num(e && e.totalCharge) || num(e && e.quoteTotal) || num(e && e.total)); }

/* ── a person's contract: anything not set by a signed paper / a reader ── */
function autoAmounts(p){
  var a = [];
  [p.contractFrom, p.contractSetFrom, p.contractSigned, p.estSigned].forEach(function(x){ if (x && num(x.amount) > 0) a.push(r2(x.amount)); });
  arr(p.contractLog).forEach(function(x){ if (x && !x.undone && x.now && num(x.now.contract) > 0) a.push(r2(x.now.contract)); });
  return a;
}
function curContract(p){ return r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
function isTyped(p){
  var c = curContract(p); if (!(c > 0)) return false;
  if (p.contractTypedAt && Date.parse(p.contractTypedAt) >= Date.parse(s(p.contractFrom && p.contractFrom.at) || 0)) return true;   /* CAMTKEEP: the same millisecond is still typed */
  if (p.contractFrom && s(p.contractFrom.via) === 'filedl-confirm' && r2(p.contractFrom.amount) === c) return true;   /* CAMTKEEP: a person confirmed it from a file */
  return autoAmounts(p).indexOf(c) < 0;
}
function srcKey(x){ return s(x.kind) + ':' + s(x.docId || x.estId || x.rid || x.file); }
function skipped(p, x){ return arr(p.contractSkip).indexOf(srcKey(x)) >= 0; }

/* the signed base papers of a job, newest first: { kind, file, docId|estId|rid, amount|null, at, by, why } */
function signedSources(p, docs, reads){
  var out = [], pid = s(p.id);
  if (p.contractSigned && num(p.contractSigned.amount) > 0 && fresh(p, p.contractSigned.at)) out.push({ kind: 'portal', rid: s(p.contractSigned.rid), file: s(p.contractSigned.file || p.contractSigned.title) || 'signed in the customer portal', amount: r2(p.contractSigned.amount), at: s(p.contractSigned.at), by: s(p.contractSigned.by) });
  else if (low(p.contractStatus) === 'signed' && p.contractSetFrom && num(p.contractSetFrom.amount) > 0 && fresh(p, p.contractSignedAt || p.contractSetFrom.at)) out.push({ kind: 'portal', rid: s(p.contractSetFrom.estId), file: 'signed in the customer portal', amount: r2(p.contractSetFrom.amount), at: s(p.contractSignedAt || p.contractSetFrom.at), by: s(p.contractSignedBy) });
  if (p.estSigned && num(p.estSigned.amount) > 0) out.push({ kind: 'marked', estId: s(p.estSigned.estId), file: s(p.estSigned.file) || 'estimate marked signed', amount: r2(p.estSigned.amount), at: s(p.estSigned.at), by: s(p.estSigned.by) });
  estList().forEach(function(e){ if (e && s(e.pid) === pid && e._isDraft !== true && estSigned(e) && estTotal(e) > 0 && fresh(p, e.contractSignedAt || e.signedAt)) out.push({ kind: 'estimate', estId: s(e.id), file: 'estimate ' + (s(e.num || e.po) ? '#' + s(e.num || e.po) : s(e.name)), amount: estTotal(e), at: s(e.contractSignedAt || e.signedAt || e.savedAt), by: s(e.signedBy || e.contractSignedBy) }); });
  arr(docs).forEach(function(d){
    var r0 = reads[s(d.id)];   /* a paper a person posted or applied (📄 Post job files / ↻ Read job documents → Apply) after the release is a new event, whatever its upload date */
    if (docPid(d) !== pid || docKind(d) !== 'base' || !(fresh(p, docAt(d)) || (r0 && r0.via === 'post' && isNewEvent(r0.at)))) return;
    if (s(d.source) === 'portal-signature' || s(d.signRequestId) || s(d.source) === 'estin-signed') return;   /* the portal's own signed copy: the signature above already counts it · FIELDPASTE: a signed upload counts as its estimate */
    var rd = reads[s(d.id)] || null;
    if (!(docSignedMark(d) || (rd && rd.sig))) return;
    out.push({ kind: 'doc', docId: s(d.id), file: docName(d), amount: rd && !rd.u && rd.a > 0 ? rd.a : null, unsure: !!(rd && rd.u), why: rd && rd.w, unread: !rd, at: docAt(d), by: s(d.signedBy || d.by || d.uploadedBy), via: rd && rd.via === 'post' ? 'post' : '' });
  });
  out = out.filter(function(x){ return !skipped(p, x); });
  /* the same paper twice (the portal's signed copy + the request): one */
  var seen = {}; out = out.filter(function(x){ var k = x.amount != null ? x.amount.toFixed(2) + '|' + s(x.at).slice(0, 10) : srcKey(x); if (seen[k]) return false; seen[k] = 1; return true; });
  return out.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
}
/* the estimate (never the contract): the newest unsigned estimate / bid on the job, or an unsigned proposal / estimate paper */
/* patch ESTSTAMP: the job's applied-estimate stamp names this estimate (its id, or the paper's id) with this amount */
function stampSame(ef, est){ ef = ef || {}; var k = s(est && (est.estId || est.docId)); return !!k && s(ef.estId || ef.docId) === k && Math.abs(num(ef.amount) - num(est.amount)) < 0.01; }
function estimateOf(p, docs, reads){
  var b = null; try { b = typeof W._gcJobBid === 'function' ? W._gcJobBid(p) : null; } catch (e) {}
  if (b && num(b.amount) > 0) return { amount: r2(b.amount), file: b.num ? 'estimate #' + b.num : (s(b.name) || 'estimate'), estId: s(b.id), at: s(b.at), isNew: isNewEvent(b.at) };
  var best = null;
  arr(docs).forEach(function(d){
    if (docPid(d) !== s(p.id) || docKind(d) !== 'base' || docSignedMark(d) || !isNewEvent(docAt(d))) return;
    var rd = reads[s(d.id)]; if (!rd || rd.u || !(rd.a > 0) || rd.sig) return;
    if (!best || docAt(d) > best.at) best = { amount: rd.a, file: docName(d), docId: s(d.id), at: docAt(d), isNew: true };
  });
  return best;
}
/* the change orders that count: approved (= signed: in the portal, on a signed paper, or approved by the customer) */
function cosOf(pid){
  var L = arr(crm().changeOrders).length ? crm().changeOrders : crm().cos;
  return arr(L).filter(function(c){ return c && String(c.pid) === String(pid) && c.deleted !== true && !c._filed && (W._gcCoCounts ? W._gcCoCounts(c) /* patch SIGNFIRST */ : low(c.status) === 'approved'); });
}

/* ── the plan for one job (pure; reads = the job's contractDocReads) ── */
function plan(p, docs){
  var reads = (p && p.contractDocReads) || {};
  var o = { pid: s(p && p.id), act: 'none', notes: [] };
  if (!p) return o;
  if (isDead(p)) { o.act = 'dead'; return o; }
  if (ovr(p)) { o.act = 'override'; o.ovr = ovr(p); return o; }   /* an admin's override wins over everything automatic */
  var sig = signedSources(p, docs, reads), cur = curContract(p), typed = isTyped(p);
  o.signed = sig; o.typed = typed; o.cur = cur;
  var withAmt = sig.filter(function(x){ return x.amount != null; });
  o.unread = arr(docs).filter(function(d){ return docPid(d) === o.pid && docKind(d) === 'base' && readable(d) && !reads[s(d.id)] && fresh(p, docAt(d)); });
  var top = withAmt[0] || null;
  if (top) {
    o.top = top; o.others = sig.filter(function(x){ return x !== top; });
    if (typed) { if (Math.abs(cur - top.amount) >= 0.01 && !(p.contractKeep && r2(p.contractKeep.amount) === top.amount)) o.act = 'ask'; }
    else if (Math.abs(cur - top.amount) >= 0.01 || isPipe(p) || !p.contractFrom || srcKey(p.contractFrom) !== srcKey(top)) o.act = (cur > 0 && Math.abs(cur - top.amount) >= 0.01 && !(p.contractFrom && s(p.contractFrom.via) === 'contractamt' && r2(p.contractFrom.amount) === cur)) ? 'ask' : 'fill';   /* CAMTKEEP: never replace an amount already on the job by itself — offer it */
  } else if (sig.some(function(x){ return x.unsure; })) {
    o.act = isPipe(p) ? 'green' : 'none'; o.unsure = sig.filter(function(x){ return x.unsure; })[0];
  } else if (sig.length && isPipe(p) && !sig.some(function(x){ return x.unread; })) o.act = 'green';
  if (!sig.length) {
    var est = estimateOf(p, docs, reads);
    if (est && est.isNew && Math.abs(num(p.estValue) - est.amount) >= 0.01 && !(p._fe && p._fe.estValue && !p.estimateFrom) && !stampSame(p.estimateFrom, est)) { o.act = 'estimate'; o.est = est; }   /* patch ESTSTAMP: the job's stamp already names this estimate + amount → not again */
    else if (est) o.est = est;
  }
  if (counts(p) && !(cur > 0) && !ovr(p) && !withAmt.length && !sig.some(function(x){ return x.unsure; })) o.hint = 'add';   /* nothing signed read yet (a paper waiting to be read keeps the hint) */
  return o;
}

/* ── doing it ── */
function patchJob(pid, patch, why){ if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false); return Promise.resolve(W._gcxPatchJob(String(pid), patch, why)).catch(function(e){ warn(e); return false; }); }
/* a stage move the CRM makes by itself (STATUSAUTO: no "marked as ACTIVE" pop-up for it) */
function stLog(p, to, why){ return arr(p.statusLog).concat([{ from: s(p.status), to: to, at: nowIso(), why: why, by: 'auto' }]).slice(-30); }
function logOf(p){ return arr(p.contractLog).slice(-40); }
function entry(p, how, src, now, by){
  return { id: 'cl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: nowIso(), by: by || myName() || 'CRM', how: how,
    src: src ? { kind: s(src.kind), file: s(src.file), docId: s(src.docId), estId: s(src.estId), rid: s(src.rid), amount: src.amount, signedAt: s(src.at), signedBy: s(src.by) } : null,
    was: { contract: curContract(p), status: s(p.status), estValue: num(p.estValue) || 0, contractFrom: p.contractFrom || null, contractSignedAt: s(p.contractSignedAt), soldAt: s(p.soldAt), contractStatus: s(p.contractStatus) }, now: now };
}
async function apply(p, o, by){
  var pid = s(p.id);
  if (o.act === 'fill') {
    var t = o.top, st = isPipe(p) ? 'active' : s(p.status), now = { contract: t.amount, status: st };
    var old = wide(p) && !isNewEvent(t.at) && t.via !== 'post';   /* BACKFILL: a paper signed before the release, on a real-work job */
    var e = entry(p, old ? 'backfill' : 'signed', t, now, by); if (old) e.why = 'auto: past signed paper';
    if (t.kind === 'portal' && !p.contractFrom && p.contractSigned && p.contractSigned.was) e.was = Object.assign({}, e.was, p.contractSigned.was);   /* the portal turned it green a moment ago: undo goes back to before the signature */
    var patch = { contract: t.amount, contractFrom: { kind: t.kind, file: t.file, docId: s(t.docId), estId: s(t.estId), rid: s(t.rid), amount: t.amount, at: e.at, by: e.by, signedAt: s(t.at), signedBy: s(t.by), via: 'contractamt', others: arr(o.others).map(function(x){ return { file: x.file, amount: x.amount }; }).slice(0, 6) }, contractLog: logOf(p).concat([e]) };
    if (st !== s(p.status)) { patch.status = st; patch.statusChangedAt = e.at; patch.statusLog = stLog(p, st, 'signed: ' + t.file); if (!s(p.soldAt)) patch.soldAt = s(t.at) || e.at; }
    if (!s(p.contractSignedAt)) patch.contractSignedAt = s(t.at) || e.at;
    return (await patchJob(pid, patch, 'Contract ' + money(t.amount) + ' from ' + t.file)) ? e : null;
  }
  if (o.act === 'green') {
    var e2 = entry(p, 'signed-no-amount', o.unsure || o.signed[0], { contract: curContract(p), status: 'active' }, by);
    return (await patchJob(pid, { status: 'active', statusChangedAt: e2.at, statusLog: stLog(p, 'active', 'signed paper on the job'), contractSignedAt: s(p.contractSignedAt) || s((o.signed[0] || {}).at) || e2.at, contractLog: logOf(p).concat([e2]) }, 'signed paper on the job')) ? e2 : null;
  }
  if (o.act === 'estimate') {
    var e3 = entry(p, 'estimate', o.est, { estValue: o.est.amount }, by);
    return (await patchJob(pid, { estValue: o.est.amount, estimateFrom: { file: o.est.file, docId: s(o.est.docId), estId: s(o.est.estId), amount: o.est.amount, at: e3.at, by: e3.by }, contractLog: logOf(p).concat([e3]) }, 'Estimate ' + money(o.est.amount))) ? e3 : null;
  }
  return null;
}
/* read the job's unread base papers (once each; kept on the job) */
async function readJob(p, docs, budget){
  var o = plan(p, docs), L = o.unread || [], got = {}, n = 0;
  if (!budget.bf) L = L.filter(function(d){ return isNewEvent(docAt(d)); });   /* papers from before the release: only in a backfill batch (an admin's computer) */
  if (!L.length || o.act === 'dead') return 0;
  for (var i = 0; i < L.length && budget.left > 0; i++) {
    var d = L[i]; budget.left--;
    try { var r = readText(await fetchText(d)); got[s(d.id)] = r.unsure ? { u: 1, w: s(r.why).slice(0, 80), sig: r.sig ? 1 : 0, at: nowIso() } : { a: r.amount, l: s(r.label).slice(0, 40), c: r.conf, sig: r.sig ? 1 : 0, at: nowIso() }; n++; }
    catch (e) { warn(e); got[s(d.id)] = { u: 1, w: 'could not be fetched', at: nowIso(), retry: 1 }; n++; }
  }
  if (!n) return 0;
  var q = projById(p.id) || p;
  await patchJob(s(p.id), { contractDocReads: Object.assign({}, q.contractDocReads || {}, got) }, 'papers read for the contract');
  return n;
}
var S = { busy: false, runs: 0, last: [], errs: 0, sig: '' };
/* 📄 Post job files / Files & Docs already read the paper on the server: keep that read (no second download) and decide now */
function posted(pid, x){
  var p = projById(pid); if (!p || !x || !s(x.docId) || !(num(x.amount) > 0)) return Promise.resolve(false);
  var got = {}; got[s(x.docId)] = { a: r2(x.amount), l: s(x.label || 'read when posted').slice(0, 40), c: 3, sig: x.signed ? 1 : 0, at: nowIso(), via: 'post' };
  return patchJob(s(pid), { contractDocReads: Object.assign({}, p.contractDocReads || {}, got) }, 'paper read for the contract').then(function(ok){ S.sig = ''; kick(); return ok; });
}
function docsList(){ return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){ var a = Array.isArray(all) ? all : []; var b = arr(crm().projectDocs); S.docs = a.length >= b.length ? a : b; return S.docs; }); }
function docsNow(){ var b = arr(crm().projectDocs), a = arr(S.docs); return a.length > b.length ? a : b; }
async function run(o){
  o = o || {};
  if (S.busy || !isStaffMoney()) return [];
  if (typeof W._gcxPatchJob !== 'function') return [];
  S.busy = true; S.runs++; var out = [];
  try {
    var docs = arr(await docsList()).filter(function(d){ return d && d.deleted !== true && d._deleted !== true; });
    var budget = { left: o.reads != null ? o.reads : 30 }, by = o.by || myName();
    var jobs = arr(crm().projects).filter(function(p){ return p && p.id != null && !isDead(p); });
    for (var i = 0; i < jobs.length; i++) {
      var p = projById(jobs[i].id); if (!p) continue;
      try { if (budget.left > 0) await readJob(p, docs, budget); } catch (e) { S.errs++; warn(e); }
      p = projById(jobs[i].id) || p;
      var pl = plan(p, docs);
      if (pl.act === 'fill' || pl.act === 'green' || pl.act === 'estimate') {
        var e = await apply(p, pl, by);
        if (e) out.push({ pid: s(p.id), job: s(p.name), how: e.how, now: e.now, file: e.src && e.src.file });
      }
    }
  } catch (e) { S.errs++; warn(e); }
  finally { S.busy = false; S.last = out.slice(-40); S.lastRun = nowIso(); if (S.again) { S.again = false; S.sig = ''; ST.call(W, kick, 500); } }
  return out;
}
/* again when the jobs or their papers changed (called from the Projects list / the job page as they are drawn) */
var kickT = null;
/* ── BACKFILL: the signed papers already on real-work jobs (an admin's computer: by itself once per load, or 💎 → 📄 Fill contracts
   from signed papers). Small batches with a pause between them — reads only, and only until every paper was read once (the answer
   is kept on the job); no timer keeps asking the cloud. The Head Start (CDI) jobs go first. ── */
var BF = { running: false, started: false, batches: 0, read: 0, left: 0, line: '', sum: '', counts: null, at: '' };
var BATCH = 8, PAUSE = 4000, PRIO = ['C890', 'Y744', 'P714', 'D166', 'O875'];
function wait(ms){ return new Promise(function(r){ ST.call(W, r, ms); }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function prio(p){ var po = s(p.autoPO || p.po).toUpperCase(), i = PRIO.indexOf(po); if (i >= 0) return i; return /head\s*start|\bcdi\b/i.test(s(p.name) + ' ' + s(p.client) + ' ' + s(p.company)) ? 10 : 100; }
function liveDocs(docs){ return arr(docs).filter(function(d){ return d && d.deleted !== true && d._deleted !== true; }); }
function bfPending(docs){
  return arr(crm().projects).filter(function(p){ return wide(p) && plan(p, docs).unread.length; })
    .sort(function(a, b){ return (prio(a) - prio(b)) || s(a.name).localeCompare(s(b.name)); });
}
function bfCounts(docs){
  var c = { filled: 0, unsure: 0, typed: 0 };
  arr(crm().projects).forEach(function(p){
    if (!wide(p) || ovr(p)) return;
    var o = plan(p, docs);
    if (logOf(p).some(function(x){ return x.how === 'backfill' && !x.undone; })) c.filled++;
    if (o.act === 'ask') c.typed++;
    else if (o.unsure && !o.top && !(curContract(p) > 0)) c.unsure++;
  });
  return c;
}
function sumLine(c){ return c.filled + ' filled · ' + c.unsure + ' ❓ unreadable · ' + c.typed + ' typed kept'; }
async function backfill(opt){
  opt = opt || {};
  if (!isAdmin() || typeof W._gcxPatchJob !== 'function') return null;
  if (BF.running) return BF;
  BF.running = true; BF.started = true; BF.line = 'Looking at the jobs…'; paintBF();
  try {
    for (var b = 0; b < 500; b++) {
      while (S.busy) await wait(300);
      if (b === 0 && W._gcEstin && typeof W._gcEstin.signBackfill === 'function') { try { await W._gcEstin.signBackfill(); } catch (e) { warn(e); } }   /* patch FIELDPASTE: today's uploads read again for a signature */
      var docs = liveDocs(await docsList()), L = bfPending(docs);
      BF.left = L.length;
      if (!L.length) break;
      var budget = { left: opt.batch || BATCH, bf: true }, n = 0;
      S.busy = true;
      try {
        for (var i = 0; i < L.length && budget.left > 0; i++) {
          var p = projById(L[i].id); if (!p) continue;
          BF.line = 'Reading ' + s(p.name) + (s(p.autoPO || p.po) ? ' (' + s(p.autoPO || p.po) + ')' : '') + '… ' + L.length + ' job' + (L.length === 1 ? '' : 's') + ' to go'; paintBF();
          try { n += await readJob(p, docs, budget); } catch (e) { S.errs++; warn(e); }
        }
      } finally { S.busy = false; }
      BF.read += n; BF.batches++;
      await run({ reads: 0, by: myName() });
      BF.counts = bfCounts(liveDocs(await docsList())); BF.sum = sumLine(BF.counts); paintBF();
      if (!n) break;   /* nothing could be read: stop (never loop) */
      await wait(opt.pause != null ? opt.pause : PAUSE);
    }
    await run({ reads: 0, by: myName() });
  } catch (e) { S.errs++; warn(e); }
  finally {
    BF.running = false; BF.at = nowIso();
    BF.counts = bfCounts(liveDocs(await docsList())); BF.sum = sumLine(BF.counts);
    BF.line = '✓ Done — ' + BF.read + ' paper' + (BF.read === 1 ? '' : 's') + ' read.'; paintBF();
  }
  return BF;
}
/* the small panel (no pop-up, no overlay): a progress line and the summary */
function paintBF(open){
  var el = D.getElementById('gc-ca-bf');
  if (!el) {
    if (!open || !D.body) return;
    el = D.createElement('div'); el.id = 'gc-ca-bf'; el.setAttribute('data-gc-keep', '1');
    el.style.cssText = 'position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147482000;width:min(320px,calc(100vw - 24px));background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:12.5px Inter,-apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 6px 18px rgba(15,23,42,.18)';
    el.addEventListener('click', function(ev){
      var t = ev.target.closest && ev.target.closest('[data-bf]'); if (!t) return;
      var k = t.getAttribute('data-bf'); if (k === 'x') el.remove(); else if (k === 'go') backfill();
    });
    D.body.appendChild(el);
  }
  var b = 'style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:3px 8px;font:600 12px inherit;cursor:pointer;color:#1f2937"';
  el.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>📄 Fill contracts from signed papers</b><button type="button" data-bf="x" ' + b + '>✕</button></div>' +
    '<div data-bf-line style="color:#475569;margin-top:4px">' + esc(BF.line || 'Reads the signed papers on active / approved / on-hold / completed jobs (Head Start first). A typed contract or an admin\'s override is never changed.') + '</div>' +
    (BF.sum ? '<div data-bf-sum style="margin-top:4px;font-weight:600">' + esc(BF.sum) + '</div>' : '') +
    '<div style="margin-top:6px"><button type="button" data-bf="go" ' + b + (BF.running ? ' disabled' : '') + '>' + (BF.running ? 'Working…' : '▶ Fill now') + '</button></div>';
}
/* 💎 menu item (admins, by role) */
function hubItem(panel){
  try {
    if (!panel) { var all = D.querySelectorAll('.gc-hub-panel'); for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) { panel = all[i]; break; } }
    if (!panel || !isAdmin() || panel.querySelector('#gc-ca-bf-hub')) return;
    var it = D.createElement('div'); it.id = 'gc-ca-bf-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Fill contracts from signed papers');
    it.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;';
    it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">📄</span><span>Fill contracts from signed papers</span>';
    it.onclick = function(){ paintBF(true); backfill(); };
    var z = panel.querySelector('#gc-zipimp-hub');
    if (z && z.parentNode === panel) panel.insertBefore(it, z.nextSibling); else panel.appendChild(it);
  } catch (e) { warn(e); }
}
if (D && typeof D.addEventListener === 'function') D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; hubItem(p); ST.call(W, function(){ hubItem(p); }, 300); });

/* a paper saved on any job (Files & Docs, 📄 Post job files, the field app, the portal's signed copy) is saved through idbSet('projectDocs') */
function hookDocs(){
  var f = W.idbSet; if (typeof f !== 'function' || f.__gcCA) return;
  var w = function(k){ var r = f.apply(this, arguments); try { if (k === 'projectDocs' || k === 'cos' || k === 'changeOrders') { S.sig = ''; Promise.resolve(r).then(function(){ ST.call(W, kick, 50); }); } } catch (e) {} return r; };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__gcCA = 1; W.idbSet = w;
}
function kick(){
  hookDocs();
  try {
    var c = crm(), sig = arr(c.projects).length + '|' + (c.projects && c.projects.__gcSig || '') + '|' + arr(c.projectDocs).length + '|' + arr(c.changeOrders).length + '|' + estList().length;
    var docsArr = c.projectDocs, projArr = c.projects;
    if (S.sig === sig && S.docsRef === docsArr && S.projRef === projArr) return;
    S.sig = sig; S.docsRef = docsArr; S.projRef = projArr;
    if (kickT) return;
    kickT = ST.call(W, function(){ kickT = null; if (S.busy) S.again = true; else run(); }, 1500);   /* one run, local; not a repeating timer */
  } catch (e) { warn(e); }
}
/* once at load: when the jobs are on the page */
(function first(n){
  if (arr(crm().projects).length && typeof W._gcxPatchJob === 'function' && myEmail()) { kick(); ST.call(W, function(){ if (isAdmin() && !BF.started) backfill({ auto: true }); }, W.__GC_CAMT_BF_DELAY__ != null ? +W.__GC_CAMT_BF_DELAY__ : 20000); return; }   /* BACKFILL: once, on an admin's first load */
  if (n < 120) ST.call(W, function(){ first(n + 1); }, 1000);   /* looks at this page only (no cloud request) and stops */
})(0);

/* ── the answers (✅ Use / Keep, ✍️ Signed, ↩ Undo) ── */
async function use(pid){
  var p = projById(pid); if (!p || !isStaffMoney()) return false;
  var docs = await docsList(), o = plan(p, docs); if (!o.top) return false;
  var e = entry(p, 'used', o.top, { contract: o.top.amount, status: isPipe(p) ? 'active' : s(p.status) });
  var patch = { contract: o.top.amount, contractTypedAt: null, contractKeep: null, contractFrom: { kind: o.top.kind, file: o.top.file, docId: s(o.top.docId), estId: s(o.top.estId), rid: s(o.top.rid), amount: o.top.amount, at: e.at, by: e.by, via: 'contractamt' }, contractLog: logOf(p).concat([e]) };
  if (isPipe(p)) { patch.status = 'active'; patch.statusChangedAt = e.at; patch.statusLog = stLog(p, 'active', 'signed papers used'); }
  return patchJob(pid, patch, 'Contract ' + money(o.top.amount) + ' (signed papers)');
}
async function keep(pid){
  var p = projById(pid); if (!p || !isStaffMoney()) return false;
  var docs = await docsList(), o = plan(p, docs); if (!o.top) return false;
  var e = entry(p, 'kept', o.top, { contract: curContract(p) });
  return patchJob(pid, { contractKeep: { amount: o.top.amount, file: o.top.file, at: e.at, by: e.by }, contractLog: logOf(p).concat([e]) }, 'typed contract kept');
}
async function markSigned(pid){
  var p = projById(pid); if (!p || !isStaffMoney() || isDead(p)) return false;
  var docs = await docsList(), est = estimateOf(p, docs, p.contractDocReads || {}); if (!est) return false;
  var at = nowIso(), by = myName();
  var ok = await patchJob(pid, { estSigned: { amount: est.amount, estId: s(est.estId), docId: s(est.docId), file: est.file, at: at, by: by, how: 'marked signed on the Projects list' } }, 'estimate marked signed');
  if (ok) { S.sig = ''; await run({ by: by }); }
  return ok;
}
async function undo(pid){
  var p = projById(pid); if (!p || !isAdmin()) return false;
  var L = logOf(p), i = L.length - 1; while (i >= 0 && (L[i].undone || !/^(signed|signed-no-amount|used|estimate|backfill)$/.test(L[i].how))) i--;
  if (i < 0) return false;
  var x = L[i], at = nowIso(), by = myName(), patch = {};
  L = L.slice(); L[i] = Object.assign({}, x, { undone: { at: at, by: by } });
  if (x.how === 'estimate') { patch.estValue = x.was.estValue || 0; patch.estimateFrom = null; }
  else {
    patch.contract = x.was.contract; patch.contractFrom = x.was.contractFrom || { cleared: at };   /* not null: a sync never brings the undone one back */
    if (x.was.status && PIPE.test(x.was.status)) { patch.contractSignedAt = s(x.was.contractSignedAt); patch.soldAt = s(x.was.soldAt); patch.contractStatus = s(x.was.contractStatus); }
    if (x.now && x.now.status && x.was.status && x.now.status !== x.was.status) { patch.status = x.was.status; patch.statusChangedAt = at; patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: x.was.status, at: at, why: 'contract fill undone', by: by }]).slice(-30); }
    if (x.src) { var k = srcKey(x.src); patch.contractSkip = arr(p.contractSkip).concat(arr(p.contractSkip).indexOf(k) < 0 ? [k] : []); }
    if (x.src && x.src.kind === 'marked') patch.estSigned = null;
  }
  patch.contractLog = L.concat([{ id: 'cl' + Date.now().toString(36), at: at, by: by, how: 'undo', of: x.id, was: { contract: curContract(p), status: s(p.status) }, now: { contract: patch.contract, status: patch.status } }]);
  return patchJob(pid, patch, 'contract fill undone');
}

/* ── the admin's override (Admin by role; every change logged: who, when, before → after) ──
   override(pid, { state: 'signed' | 'preliminary' })  · override(pid, { contract: 12345 | '' })  · override(pid, { clear: true }) */
var GREEN = /^(approved|active|on_hold)$/i;
async function override(pid, o){
  var p = projById(pid); if (!p || !isAdmin() || !o) return false;
  var at = nowIso(), by = myName(), patch = {}, was = { state: ovr(p) ? ovr(p).state : '', contract: curContract(p), status: s(p.status) }, now = {};
  if (o.clear) { patch.contractOverride = { state: 'auto', at: at, by: by, cleared: true }; now.state = ''; }   /* kept (not null) so a sync never brings the old one back */
  if (o.state === 'signed' || o.state === 'preliminary') {
    patch.contractOverride = { state: o.state, at: at, by: by };
    now.state = o.state;
    var to = o.state === 'signed' ? (isPipe(p) ? 'active' : '') : (GREEN.test(stOf(p)) ? 'estimating' : '');
    if (to) { patch.status = to; patch.statusChangedAt = at; patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: to, at: at, why: 'admin override: ' + o.state, by: 'auto' }]).slice(-30); now.status = to; }
  }
  if ('contract' in o) { var v = s(o.contract) === '' ? '' : r2(o.contract); patch.contract = v; patch.contractTypedAt = at; now.contract = v === '' ? 0 : v;
    if (!patch.contractOverride && !ovr(p)) { patch.contractOverride = { state: v === '' ? 'preliminary' : 'signed', at: at, by: by, valueOnly: true }; } }
  if (!Object.keys(patch).length) return false;
  patch.contractLog = logOf(p).concat([{ id: 'cl' + Date.now().toString(36), at: at, by: by, how: 'override', was: was, now: now }]);
  var ok = await patchJob(pid, patch, 'contract override (admin)');
  if (ok) { PLANS = {}; S.sig = ''; kick(); }
  return ok;
}
function ovPanel(pid, anchor){
  if (!isAdmin()) return;
  var old = D.getElementById('gc-ca-ov'); if (old) { var same = old.getAttribute('data-pid') === s(pid); old.remove(); if (same) return; }
  var p = projById(pid); if (!p) return;
  var o = ovr(p), el = D.createElement('div'); el.id = 'gc-ca-ov'; el.setAttribute('data-pid', s(pid)); el.setAttribute('data-gc-keep', '1');
  var r = anchor.getBoundingClientRect(), left = Math.max(8, Math.min(r.left, (W.innerWidth || 360) - 268));
  el.style.cssText = 'position:fixed;z-index:2147483000;top:' + Math.round(Math.min(r.bottom + 4, (W.innerHeight || 600) - 150)) + 'px;left:' + Math.round(left) + 'px;width:260px;background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:12px Inter,-apple-system,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.15)';
  var b = 'style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:5px;padding:3px 6px;margin:2px 2px 0 0;font-size:11px;cursor:pointer;color:#1f2937"';
  el.innerHTML = '<div style="font-weight:700;margin-bottom:4px">Contract override (admin)</div>' +
    '<div style="color:#64748b;margin-bottom:4px">Now: ' + (o ? (o.state === 'signed' ? 'signed / contract' : 'unsigned / preliminary') + ' — set by ' + s(o.by).replace(/[<>&"]/g, '') + ' ' + s(o.at).slice(0, 10) : 'automatic') + '</div>' +
    '<button type="button" data-ov="signed" ' + b + '>✍️ Signed / contract</button><button type="button" data-ov="preliminary" ' + b + '>◌ Unsigned / preliminary</button>' +
    '<div style="margin-top:4px"><input data-ov-amt inputmode="decimal" placeholder="Contract $" value="' + (curContract(p) || '') + '" style="width:110px;border:1px solid #cbd5e1;border-radius:5px;padding:3px 5px;font-size:12px"> <button type="button" data-ov="amt" ' + b + '>Set</button><button type="button" data-ov="amt0" ' + b + '>Clear $</button></div>' +
    '<div style="margin-top:4px">' + (o ? '<button type="button" data-ov="clear" ' + b + '>Clear override</button>' : '') + '<button type="button" data-ov="x" ' + b + '>Close</button></div>';
  el.addEventListener('click', function(ev){
    var t = ev.target.closest && ev.target.closest('[data-ov]'); if (!t) return; ev.stopPropagation();
    var k = t.getAttribute('data-ov'), pr = null;
    if (k === 'signed' || k === 'preliminary') pr = override(pid, { state: k });
    else if (k === 'amt') pr = override(pid, { contract: num(el.querySelector('[data-ov-amt]').value) || '' });
    else if (k === 'amt0') pr = override(pid, { contract: '' });
    else if (k === 'clear') pr = override(pid, { clear: true });
    el.remove();
    return pr;
  });
  D.body.appendChild(el);
}

/* ── what the Projects list shows (React: e = the jsx runtime, u = the theme) ── */
function lastFill(p){ var L = logOf(p); for (var i = L.length - 1; i >= 0; i--) { if (L[i].how === 'undo') return null; if (!L[i].undone && /^(signed|signed-no-amount|used|estimate|backfill)$/.test(L[i].how)) return L[i]; } return null; }
function btn(e, label, title, fn, attr){
  var pr = { type: 'button', title: title, style: { background: 'none', border: '1px solid #cbd5e1', borderRadius: 4, padding: '0 5px', margin: '2px 3px 0 0', fontSize: 10, cursor: 'pointer', color: '#334155', lineHeight: '16px' },
    onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} fn(); } };
  Object.keys(attr || {}).forEach(function(k){ pr[k] = attr[k]; });
  return e.jsx('button', Object.assign(pr, { children: label }));
}
var PLANS = {};
function cachedPlan(p){
  var docs = docsNow(), k = s(p.id), sig = s(p.updatedAt) + '|' + docs.length + '|' + estList().length;
  var c = PLANS[k]; if (c && c.sig === sig) return c.o;
  var o = plan(p, docs); PLANS[k] = { sig: sig, o: o }; return o;
}
function cell(jt, at, e, u, ue){
  kick();
  var p = projById(jt.id) || jt, o = cachedPlan(p), kids = [], grey = (u && u.tx2) || '#64748b', small = { fontSize: 9, color: grey, lineHeight: '13px' };
  var c = num(at && at.contract);
  if (c > 0) {
    kids.push(e.jsx('span', { 'data-gc-ca-v': '1', children: ue(c) }));
    if (at.cos) kids.push(e.jsx('div', { style: small, title: 'Original contract ' + ue(at.base) + ' + approved change orders ' + ue(at.cos), children: 'incl. ' + ue(at.cos) + ' in change orders' }));
    var f = p.contractFrom || (p.contractSetFrom ? { file: 'signed in the customer portal' } : null);
    if (f && s(f.file) && !o.typed) kids.push(e.jsx('div', { 'data-gc-ca-from': '1', style: small, title: breakdown(p), children: '📄 from ' + s(f.file) }));
  } else if (isPipe(p)) {
    kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));
    kids.push(e.jsx('div', { 'data-gc-ca-pre': '1', style: small, children: 'preliminary' }));
    var est = num(p.estValue) || (o.est && o.est.amount) || 0;
    if (est > 0) kids.push(e.jsx('div', { 'data-gc-ca-est': '1', style: { fontSize: 10, color: '#94a3b8' }, title: 'Estimate — not a contract until it is signed' + (p.estimateFrom && p.estimateFrom.file ? ' (' + p.estimateFrom.file + ')' : ''), children: 'Est. ' + ue(est) }));
    if (est > 0 && isStaffMoney()) kids.push(btn(e, '✍️ Signed', 'The customer signed this estimate — make it the contract (the job turns green)', function(){ markSigned(p.id); }, { 'data-gc-ca-mark': '1' }));
  } else if (isDead(p)) {
    kids.push(e.jsx('span', { style: { color: grey }, children: '—' }));
  } else {
    kids.push(e.jsx('span', { 'data-gc-ca-v': '0', style: { color: grey }, children: '—' }));
  }
  if (o.act === 'ask' && o.top && isStaffMoney()) {
    kids.push(e.jsx('div', { 'data-gc-ca-ask': '1', style: { fontSize: 10, color: '#b45309', marginTop: 2 }, children: '📄 Signed total ' + money(o.top.amount) + ' — use it?' }));
    kids.push(btn(e, '✅ Use', 'Use ' + money(o.top.amount) + ' from ' + o.top.file, function(){ use(p.id); }, { 'data-gc-ca-use': '1' }));
    kids.push(btn(e, 'Keep', 'Keep the typed contract', function(){ keep(p.id); }, { 'data-gc-ca-keep': '1' }));
  }
  if (o.unsure) kids.push(e.jsx('div', { 'data-gc-ca-unsure': '1', style: { fontSize: 10, color: '#b45309' }, title: s(o.unsure.file) + ': ' + s(o.unsure.why), children: '❓ check contract amount — open the file' }));
  if (o.hint === 'add' && !(c > 0) && !o.unsure && !isPipe(p)) {   /* a hint only: nothing is changed by itself */
    kids.push(e.jsx('div', { 'data-gc-ca-hint': '1', style: { fontSize: 10, color: '#b45309' }, title: 'No contract amount on this job — upload the signed contract or type the amount on the job', children: '❓ add contract amount' }));
    if (isStaffMoney() && W._gcPostDoc && typeof W._gcPostDoc.open === 'function') kids.push(btn(e, '📄 Upload', 'Put the signed contract on this job (its total becomes the contract)', function(){ try { W._gcPostDoc.open({ pid: p.id }); } catch (x) { warn(x); } }, { 'data-gc-ca-up': '1' }));
    if (isStaffMoney() && typeof W._navToJob === 'function') kids.push(btn(e, '✏️ Type it', 'Open the job to type the contract amount', function(){ try { W._navToJob(p.id); } catch (x) { warn(x); } }, { 'data-gc-ca-type': '1' }));
  }
  if (o.ovr) kids.push(e.jsx('div', { 'data-gc-ca-ovr': o.ovr.state, style: { fontSize: 9, color: grey }, title: 'Set by ' + s(o.ovr.by) + ' ' + s(o.ovr.at).slice(0, 10), children: o.ovr.state === 'signed' ? '🔒 signed (admin)' : '🔒 preliminary (admin)' }));
  if (isAdmin()) kids.push(btn(e, '⚙', 'Contract override (admin): signed / preliminary, set or clear the contract', function(){ try { var el = D.querySelector('[data-gc-ca="' + s(p.id) + '"] [data-gc-ca-ov]'); ovPanel(p.id, el || D.body); } catch (x) { warn(x); } }, { 'data-gc-ca-ov': '1' }));
  var lf = lastFill(p);
  if (lf && isAdmin()) kids.push(btn(e, '↩ Undo', 'Undo: ' + (lf.how === 'estimate' ? 'estimate ' : 'contract ') + 'set by ' + s(lf.by) + ' ' + s(lf.at).slice(0, 10) + (lf.src && lf.src.file ? ' from ' + lf.src.file : ''), function(){ undo(p.id); }, { 'data-gc-ca-undo': '1' }));
  return e.jsx('span', { 'data-gc-ca': s(p.id), children: kids });
}
/* "Contract $X (📄 signed Proposal.pdf) + CO#1 $Y + CO#2 $Z = $Total" */
function breakdown(p){
  if (!p) return '';
  var base = curContract(p), f = p.contractFrom, parts = ['Contract ' + money(base) + (f && f.file ? ' (📄 ' + s(f.file) + ')' : '')], t = base;
  cosOf(p.id).forEach(function(c, i){ var a = num(c.amt != null ? c.amt : c.amount); t += a; parts.push(s(c.num || c.coNum || ('CO#' + (i + 1))).replace(/^CO[-#\s]*/i, 'CO#') + ' ' + money(a)); });
  var others = f && arr(f.others).length ? ' · also signed: ' + arr(f.others).map(function(x){ return s(x.file) + (x.amount != null ? ' ' + money(x.amount) : ''); }).join(', ') + ' (not added)' : '';
  return parts.join(' + ') + (parts.length > 1 ? ' = ' + money(t) : '') + others;
}

/* the "🎉 marked as ACTIVE … Open project?" confirm: no pop-up for a move the CRM made by itself in the last 10 minutes, even when a
   sync brought the stage a moment before its log line */
function autoMoved(p, to){
  if (!p) return false; var t0 = Date.now() - 600000, low2 = low(to);
  var a = arr(p.statusLog).some(function(x){ return x && x.by === 'auto' && low(x.to) === low2 && Date.parse(x.at) > t0; });
  var b = arr(p.contractLog).some(function(x){ return x && !x.undone && x.now && low(x.now.status) === low2 && Date.parse(x.at) > t0; });
  var c = p.contractSigned && Date.parse(p.contractSigned.at) > t0 && low2 === 'active';
  return !!(a || b || c);
}
W._gcCAmt = { run: run, override: override, since: function(){ return SINCE; }, isNewJob: isNewJob, plan: function(p, docs){ return plan(p, docs || docsNow()); }, read: readText, cell: cell, breakdown: breakdown, use: use, keep: keep, undo: undo, markSigned: markSigned,
  typed: isTyped, counts: counts, kind: docKind, signedMark: docSignedMark, kick: kick, autoMoved: autoMoved, posted: posted, backfill: backfill, bf: function(){ return Object.assign({}, BF); }, panel: function(){ paintBF(true); }, wide: wide, state: function(){ return { busy: S.busy, runs: S.runs, last: S.last, errs: S.errs, lastRun: S.lastRun, docs: S.docs }; } };
})();
