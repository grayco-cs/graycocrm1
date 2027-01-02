/* patch SIGNBOTH (owner 12/9: "PMs can use the portal for documents, as long as they do everything in the CRM app. They can print off
   what they want, but we still have everything in the portal. If a PM gets hand-signed paperwork, he just has to post it in the job
   documents — the CRM reads it and it counts as a signed document. … both work").
   Two ways a customer signs, ONE place they end:
     A. the portal: the customer e-signs → the CRM applies it (patch AUTO5: contractStatus 'signed', contractSignedAt, the signed copy
        in the job's documents, the job moves to active);
     B. paper: the PM prints the paper from the CRM, the customer signs it by hand, the PM posts the scan / photo in the job's documents
        (desk Files & Docs, 📄 Post job files, the phone's 📷 Scan a paper). The reader (doc-post.js read; a scan / photo: the picture
        reader says whether an ink signature is on a signature line) decides:
          · SURE — a signature (handwritten, /s/, "Signed by …", an e-signature stamp) AND the paper matches this job's paper (its
            amount, or its PO): the paper is marked signed exactly like A — the same job fields, job.paperSigned[key], the job moves to
            active (STATUSAUTO, logged), the open portal request is marked signed by that copy (portal-sign 'paper-signed': the portal
            never asks again) and the signed copy is in the customer's portal (their own signed paper: no ✅ Approvals wait, never
            announced by e-mail; "Hidden", internal and sub papers stay out);
          · NOT SURE — one inline line on the job page: "✍️ <file> — Looks signed? ✓ Yes / Not signed" (no popup, nothing guessed).
     Nothing is ever sent to the customer by this (no e-mail, no text).
   THE ONE ANSWER every screen asks: window._gcPaperSigned(job | pid, paperKey) → { signed, via: 'portal' | 'paper' | 'signed' |
     'estimate' | 'marked' | 'override', at, by, txt, docId?, ask?: [doc ids waiting on "Looks signed?"] }
   paperKey: 'contract' (= 'gcb_contract': the base contract, a signed proposal / estimate counts), 'co:<change order id>', or a paper
   library id ('gcb_…'). Used by 🧭 Steps & papers / 📑 Paperwork (window._gcJobDocs.stateOfItem). The server's twin:
   netlify/functions/_lib/papersigned.js paperSigned(job, key, { reqs, docs, cos }).
   Console: _gcPaperSigned.state() */
(function(W){
'use strict';
if (W._gcPaperSigned) return;
var D = W.document, ST = W.setTimeout, SI = W.setInterval;
var FN_SIGN = '/.netlify/functions/portal-sign';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function money(v){ return '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects); }
function proj(pid){ pid = s(pid); return projects().filter(function(p){ return s(p.id) === pid; })[0] || null; }
function me(){ try { var u = W._gcMeUser && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function pidOf(x){ return s(x && (x.pid != null && x.pid !== '' ? x.pid : (x.projectId || x.jobId))); }
/* the job papers: every copy this page holds (the screen's list, the CRM's, the reader's), the newest of each paper */
var DC = null;   /* one merge per turn of the page (a list of jobs asks many times in a row) */
function docsAll(){ if (DC) return DC; DC = docsMerge(); Promise.resolve().then(function(){ DC = null; }); return DC; }
function docsMerge(){
  var L = [arr(W._gcProjectDocs), arr(crm().projectDocs)], by = {}, out = [];
  try { if (W._gcDocUnify && W._gcDocUnify._docs) L.push(arr(W._gcDocUnify._docs())); } catch (e) {}
  var t = function(d){ return Date.parse(s(d.updatedAt || d.savedAt || d.uploadedAt)) || 0; };
  L.forEach(function(l){ l.forEach(function(d){ var k = s(d.id); if (!k) { out.push(d); return; } if (!by[k] || t(d) > t(by[k])) by[k] = d; }); });
  Object.keys(by).forEach(function(k){ out.push(by[k]); });
  return out;
}
function estList(){ var l = null; try { l = W._gcEST && W._gcEST.all ? W._gcEST.all() : null; } catch (e) {} if (!Array.isArray(l) || !l.length) l = W._gcEstimatesState; if (!Array.isArray(l) || !l.length) l = crm().estimates; return arr(l); }
function cosAll(){ var l = crm().changeOrders; if (!Array.isArray(l) || !l.length) l = crm().cos; return arr(l); }
function reqs(){ try { return arr(W._gcAuto5 && W._gcAuto5.requests ? W._gcAuto5.requests() : []); } catch (e) { return []; } }
function keyOf(k){ k = s(k); if (!k || k === 'gcb_contract' || k === 'contract' || k === 'base') return 'contract'; return k; }
function reqKey(r){
  if (!r) return '';
  if (r.kind === 'contract' || r.kind === 'estimate') return 'contract';
  if (r.kind === 'change_order') return 'co:' + s(r.refId);
  if (/^dl_/.test(s(r.refId))) return keyOf(s(r.refId).slice(3));
  return 'doc:' + s(r.refId);
}
function estSigned(e){ return !!e && (low(e.contractStatus) === 'signed' || e.customerSigned === true || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted)$/i.test(s(e.status))); }
function estTotal(e){ return r2(num(e && e.totalCharge) || num(e && e.quoteTotal) || num(e && e.total)); }
function isPaperCopy(d){ return !!d && d.deleted !== true && d.archived !== true && s(d.signedVia) === 'paper' && d.customerSigned === true; }
var TXT = { portal: '✅ E-signed in the portal', paper: '✓ Signed paper copy in the job\'s documents', estimate: '✓ Signed (the estimate / proposal)', marked: '✓ Marked signed', override: '✓ Signed (admin)', signed: '✓ Signed' };

/* ══ THE ONE ANSWER ══ */
/* ↩ Undo of a signed contract fill (patch CONTRACTAMT, + SIGNBOTH): the signing is archived on the job (contractSignUndone) and
   nothing signed before that moment counts as signed again — only a new signature / signed paper does */
function undoneAt(p){ if (!p) return 0; var u = p.contractSignUndone; return Math.max(Date.parse(s(p.contractSignUndoneAt)) || 0, u && s(u.at) ? (Date.parse(u.at) || 0) : 0); }   /* contractSignUndoneAt: a plain value, so the newest person's edit of it always wins a sync */
function paperSigned(p, k){
  if (p != null && typeof p !== 'object') p = proj(p);
  var key = keyOf(k), out = { signed: false, key: key }, r;
  if (!p) return out;
  var pid = s(p.id), U = key === 'contract' ? undoneAt(p) : 0;
  var yes = function(via, at, by, extra){ if (U && !((Date.parse(s(at)) || 0) > U)) return null; return Object.assign({ signed: true, key: key, via: via, at: s(at), by: s(by), txt: TXT[via] || TXT.signed }, extra || {}); };
  var rec = p.paperSigned && typeof p.paperSigned === 'object' ? p.paperSigned[key] : null;
  if (rec && s(rec.at) && !rec.undone && (r = yes(s(rec.via) || 'paper', rec.at, rec.by, { docId: s(rec.docId), file: s(rec.file), how: s(rec.how) }))) return r;
  if (key === 'contract') {
    var o = p.contractOverride; if (o && s(o.state) === 'signed') return { signed: true, key: key, via: 'override', at: s(o.at), by: s(o.by), txt: TXT.override };   /* an admin's override always counts */
    var cs = p.contractSigned;
    if ((/^(signed|executed)$/.test(low(p.contractStatus)) || s(p.contractSignedAt) || cs === true || (cs && typeof cs === 'object' && s(cs.at)))
      && (r = yes(s(p.contractSignedVia) || (p.esign && Object.keys(p.esign).length ? 'portal' : 'signed'), s(p.contractSignedAt) || (cs && cs.at), p.contractSignedBy))) return r;
    if (p.estSigned && num(p.estSigned.amount) > 0 && (r = yes('marked', p.estSigned.at, p.estSigned.by))) return r;
    var E = estList().filter(function(x){ return x && s(x.pid) === pid && x.deleted !== true && x._isDraft !== true && estSigned(x); });
    for (var i = 0; i < E.length; i++) if ((r = yes('estimate', E[i].contractSignedAt || E[i].signedAt, E[i].signedBy || E[i].contractSignedBy, { estId: s(E[i].id) }))) return r;
  }
  if (/^co:/.test(key)) {
    var co = cosAll().filter(function(c){ return s(c.id) === key.slice(3); })[0];
    if (co && co.deleted !== true && (co.customerSigned === true || s(co.signedAt)) && (r = yes(s(co.signedVia) || (/customer portal/i.test(s(co.approvedBy)) ? 'portal' : 'signed'), co.signedAt, co.signedBy))) return r;
  }
  var J = p.jobDocs && typeof p.jobDocs === 'object' ? p.jobDocs : {}, dk = key === 'contract' ? 'gcb_contract' : key;
  if (!/^co:/.test(key) && J.done && J.done[dk] && (r = yes('marked', J.done[dk].at || J.done[dk].on, J.done[dk].by))) return r;
  var RQ = reqs().filter(function(q){ return pidOf(q) === pid && q.status === 'signed' && q.signed && reqKey(q) === key; });
  for (var j = 0; j < RQ.length; j++) if ((r = yes(s(RQ[j].signed.via) === 'paper' ? 'paper' : 'portal', RQ[j].signed.at, RQ[j].signed.name, { reqId: s(RQ[j].id) }))) return r;
  var DS = docsAll().filter(function(x){ return pidOf(x) === pid && isPaperCopy(x) && keyOf(x.paperSignedKey) === key; });
  for (var m = 0; m < DS.length; m++) if ((r = yes('paper', DS[m].signedAt, DS[m].signedBy, { docId: s(DS[m].id), file: s(DS[m].name) }))) return r;
  var ask = asksOf(pid).filter(function(x){ return keyOf(x.signAsk.key) === key; }).map(function(x){ return s(x.id); });
  if (ask.length) out.ask = ask;
  if (U) out.undone = { at: new Date(U).toISOString(), by: s(p.contractSignUndone && p.contractSignUndone.by) };
  return out;
}

/* ══ reading a posted paper: sure → marked; not sure → "Looks signed?" ══ */
var SIGNED_NAME = /\b(signed|executed|countersigned|fully executed)\b/i, UNSIGNED_NAME = /\bunsigned\b|\bnot signed\b|\bto (be )?sign\b|\bfor signature\b|\bplease sign\b|\bdraft\b/i;
function normPo(v){ return low(v).replace(/^#/, '').replace(/[^a-z0-9]/g, ''); }
function wanted(p, key){   /* the amounts this job's paper says (what a signed copy of it would say) */
  var pid = s(p.id), out = [];
  var add = function(v){ v = r2(v); if (v > 0 && out.indexOf(v) < 0) out.push(v); };
  if (key === 'contract') {
    add(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount); add(p.estValue);
    estList().forEach(function(e){ if (e && s(e.pid) === pid && e.deleted !== true) add(estTotal(e)); });
    reqs().forEach(function(r){ if (pidOf(r) === pid && reqKey(r) === 'contract') add(r.amount); });
  } else if (/^co:/.test(key)) {
    var co = cosAll().filter(function(c){ return s(c.id) === key.slice(3); })[0]; if (co) add(co.amt != null ? co.amt : co.amount);
  }
  return out;
}
function coFor(p, read){   /* the job's change order this paper is (its number, else its amount) */
  var f = (read && read.fill && read.fill.co) || {}, amt = r2(f.amount || (read && read.amount)), n = normPo(f.num);
  var L = cosAll().filter(function(c){ return s(c.pid) === s(p.id) && c.deleted !== true && !/declin|void|cancel/i.test(s(c.status)); });
  var hit = n ? L.filter(function(c){ return normPo(c.num || c.coNum || c.number) === n; })[0] : null;
  if (!hit && amt > 0) { var same = L.filter(function(c){ return Math.abs(num(c.amt != null ? c.amt : c.amount) - amt) < 1; }); if (same.length === 1) hit = same[0]; }
  return hit || null;
}
function decide(p, m, read, name){
  read = read || {}; m = m || {};
  var kind = s(m.kind), base = kind === 'contract' || kind === 'proposal', isCo = kind === 'change_order';
  if ((!base && !isCo) || m.audience === 'sub' || !p) return { act: 'none', why: 'not a customer contract / proposal / change order' };
  if (!m.job || !m.job.certain || s(m.job.pid) !== s(p.id)) return { act: 'none', why: 'the job is not sure' };
  var co = isCo ? coFor(p, read) : null, key = base ? 'contract' : (co ? 'co:' + s(co.id) : '');
  if (!key) return { act: 'none', why: 'no change order on the job matches it' };
  if (paperSigned(p, key).signed) return { act: 'none', key: key, why: 'already signed' };
  var fill = read.fill || {}, hand = s(read.handSig), textSig = read.signed === true || fill.signed === true;
  var nameSig = SIGNED_NAME.test(s(name)) && !UNSIGNED_NAME.test(s(name));
  var amt = r2(read.amount) || r2(fill.contract) || r2(fill.co && fill.co.amount);
  var want = wanted(p, key), amtOk = amt > 0 && want.some(function(w){ return Math.abs(w - amt) < 1; });
  var poOk = !!s(read.po) && [p.autoPO, p.po].some(function(x){ return s(x) && normPo(x) === normPo(read.po); });
  var sig = textSig || hand === 'yes';
  var ev = (hand === 'yes' ? 'a handwritten signature' : textSig ? 'a signature on the paper' : '') + (amtOk ? (sig ? ', ' : '') + 'the amount ' + money(amt) + ' matches' : poOk ? (sig ? ', ' : '') + 'the PO matches' : '');
  if (sig && (amtOk || poOk)) return { act: 'mark', key: key, conf: 'sure', why: ev, amount: amt || null };
  if (hand === 'no' && !textSig && !nameSig && kind === 'proposal') return { act: 'none', key: key, why: 'no signature on it' };
  if (kind === 'proposal' && !sig && hand !== 'unclear' && !nameSig) return { act: 'none', key: key, why: 'a proposal with no signature' };
  var w = sig ? ev + ' — but it does not match this job\'s ' + (key === 'contract' ? 'contract / proposal' : 'change order') + ' amount or PO'
    : hand === 'unclear' ? 'the reader could not tell if it is signed' : hand === 'no' ? 'the reader saw no signature' : nameSig ? 'the file name says signed; the reader saw no signature' : 'the reader saw no signature';
  return { act: 'ask', key: key, conf: 'low', why: w, amount: amt || null };
}

/* ══ writing it ══ */
var PIPE = /^(bidding|quoted|submitted|proposal|estimate sent|estimating|estimate|lead|pending|negotiat\w*|sent|new|)$/i;
var S = { marked: [], asked: [], no: [], errs: 0, server: [] };
function setDoc(id, fn){
  try { if (W._gcPostDoc && W._gcPostDoc._setDoc) return Promise.resolve(W._gcPostDoc._setDoc(id, fn)); } catch (e) {}
  return Promise.resolve(null);
}
function docById(id){ return docsAll().filter(function(d){ return s(d.id) === s(id); })[0] || null; }
/* may the customer's portal show it? (their own signed paper; never one a person hid, an internal / sub paper, or a hidden section) */
function shareOk(d){
  if (!d) return false;
  if (d.portalShare === false && s(d.portalShareBy)) return false;   /* a person switched it off */
  if (d.internal === true || d.portalNever === true || d.hideFromCustomer === true || s(d.subOnly) || d.shareSubs === true) return false;
  var sec = s(d.portalSection); if (sec) { var c = arr(crm().gc_doc_categories).filter(function(x){ return s(x.id) === sec; })[0]; if (c && c.customerVisible === false) return false; }
  return true;
}
function server(pid, key, d, amount){
  var body = { action: 'paper-signed', projectId: s(pid), key: key, docId: s(d && d.id), docRef: /^sb:crm-files\//.test(s(d && d.ref)) ? s(d.ref) : '', docName: s(d && d.name), amount: amount || null };
  try { return W.fetch(FN_SIGN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return {}; }); }).then(function(j){ S.server.push({ pid: s(pid), key: key, ok: !!(j && j.ok), marked: arr2(j && j.marked) }); return j; }, function(){ S.server.push({ pid: s(pid), key: key, ok: false }); return null; }); } catch (e) { return Promise.resolve(null); }
}
function arr2(v){ return Array.isArray(v) ? v.slice(0, 10) : []; }
function mark(pid, k, info){
  info = info || {};
  var p = proj(pid), key = keyOf(k); if (!p) return Promise.resolve({ ok: false, error: 'no job' });
  if (paperSigned(p, key).signed && !info.again) return Promise.resolve({ ok: true, already: true });
  var at = nowIso(), by = me(), d = info.docId ? docById(info.docId) : null, file = s(info.file || (d && d.name)) || 'the signed paper';
  var rec = { at: at, by: by, via: 'paper', docId: s(info.docId), file: file, ref: s(info.ref || (d && d.ref)), amount: info.amount || null, why: s(info.why).slice(0, 160), how: info.confirmed ? 'the PM said it is signed' : 'read as signed' };
  if (key === 'contract') rec.was = { contract: p.contract != null && p.contract !== '' ? num(p.contract) : 0, status: s(p.status), contractFrom: p.contractFrom || null, contractSignedAt: s(p.contractSignedAt), contractStatus: s(p.contractStatus), soldAt: s(p.soldAt) };   /* ↩ Undo of the fill goes back to before this paper */
  var patch = { paperSigned: Object.assign({}, p.paperSigned || {}) }; patch.paperSigned[key] = rec;
  var dead = p.deleted === true || p.archived === true || /lost|dead|cancel|declin|void/i.test(s(p.status));
  if (key === 'contract') {
    patch.contractStatus = 'signed';
    if (!s(p.contractSignedAt)) patch.contractSignedAt = at;
    if (!s(p.contractSignedBy)) patch.contractSignedBy = 'Signed paper copy (posted by ' + (by || 'staff') + ')';
    if (!s(p.contractSignedVia)) patch.contractSignedVia = 'paper';
    if (rec.ref) patch.contractSignedDoc = rec.ref;
    if (!dead && PIPE.test(s(p.status)) && !p.contractOverride) {   /* STATUSAUTO: the move the portal signature makes, logged, no pop-up */
      patch.status = 'active'; patch.statusChangedAt = at; if (!s(p.soldAt)) patch.soldAt = at;
      patch.statusLog = arr(p.statusLog).concat([{ from: s(p.status), to: 'active', at: at, why: 'signed paper posted: ' + file, by: 'auto' }]).slice(-30);
    }
  }
  var jobW = typeof W._gcxPatchJob === 'function' ? Promise.resolve(W._gcxPatchJob(s(p.id), patch, 'Signed paper: ' + file)) : Promise.resolve(false);
  return jobW.then(function(){
    var coW = Promise.resolve(null);
    if (/^co:/.test(key) && typeof W._gcSetCOs === 'function') {
      try { W._gcSetCOs(function(l){ return (Array.isArray(l) ? l : []).map(function(c){ if (!c || s(c.id) !== key.slice(3)) return c; return Object.assign({}, c, { status: 'approved', customerSigned: true, signedVia: 'paper', signedAt: at, signedBy: 'Signed paper copy', signedDocRef: rec.ref, approvedBy: 'Signed paper (posted by ' + by + ')', approvedAt: at, updatedAt: at }); }); }); } catch (e) { S.errs++; }
    }
    var docW = !d ? Promise.resolve(null) : setDoc(d.id, function(q){
      q.signed = true; q.customerSigned = true; q.signedAt = at; q.signedVia = 'paper'; q.paperSignedKey = key; q.signedBy = 'Signed paper copy'; q.noNotice = true;
      q.signCheck = { at: at, by: by, ok: true, how: rec.how, why: rec.why };
      if (q.signAsk) q.signAsk = Object.assign({}, q.signAsk, { done: { yes: true, at: at, by: by } });
      if (shareOk(q)) q.portalShare = true;
    });
    return Promise.all([coW, docW]);
  }).then(function(){
    S.marked.push({ pid: s(p.id), key: key, file: file, at: at, how: rec.how });
    if (key === 'contract' && num(info.amount) > 0 && d) { try { if (W._gcCAmt && W._gcCAmt.posted) W._gcCAmt.posted(s(p.id), { docId: s(d.id), amount: info.amount, signed: true, label: 'signed paper' }); } catch (e) {} }
    else { ST.call(W, function(){ try { if (W._gcCAmt && W._gcCAmt.run) W._gcCAmt.run(); } catch (e) {} }, 1500); }
    try { D.dispatchEvent(new CustomEvent(key === 'contract' ? 'gc:contract-signed' : 'gc:paper-signed', { detail: { pid: s(p.id), key: key, via: 'paper', docId: s(info.docId) } })); } catch (e) {}
    server(p.id, key, d, info.amount);
    return { ok: true, key: key };
  });
}
function asksOf(pid){ return docsAll().filter(function(d){ return pidOf(d) === s(pid) && d.signAsk && !d.signAsk.done && d.deleted !== true && d.archived !== true && !isPaperCopy(d); }); }
function askOn(docId, dec, file){
  return setDoc(docId, function(q){ if (q.signAsk && q.signAsk.done) return; q.signAsk = { at: nowIso(), by: me(), key: dec.key, why: s(dec.why).slice(0, 160), amount: dec.amount || null }; }).then(function(){ S.asked.push({ docId: s(docId), key: dec.key, file: s(file) }); paint(true); });
}
function answer(docId, yes){
  var d = docById(docId); if (!d || !d.signAsk) return Promise.resolve({ ok: false });
  if (yes && d.signAsk.key === 'contract' && /saw no signature/.test(s(d.signAsk.why)) && W._gcSignFirst && W._gcSignFirst.mayMark && !W._gcSignFirst.mayMark())   /* patch SIGNFIRST */
    return W._gcSignFirst.look(pidOf(d), d, d.signAsk.why).then(function(){ return setDoc(docId, function(q){ q.signAsk = Object.assign({}, q.signAsk || {}, { done: { look: true, at: nowIso(), by: me() } }); }); }).then(function(){ paint(true); return { ok: true, look: true }; });
  if (yes) return mark(pidOf(d), d.signAsk.key, { docId: d.id, file: d.name, ref: d.ref, amount: d.signAsk.amount, why: 'the PM said it is signed', confirmed: true, again: false }).then(function(r){ paint(true); return r; });
  var at = nowIso(), by = me();
  return setDoc(docId, function(q){ q.signAsk = Object.assign({}, q.signAsk || {}, { done: { no: true, at: at, by: by } }); q.signCheck = { at: at, by: by, ok: false, how: 'the PM said it is not signed' }; }).then(function(){ S.no.push(s(docId)); paint(true); return { ok: true, no: true }; });
}
/* 📄 Post job files / the job's documents reader (patch PORTALDOCS2 readAndGo → postIt) calls this once per paper it filed */
function onRead(card, it, m, read){
  try {
    var pid = s(m && m.job && m.job.pid), p = proj(pid); if (!p) return null;
    var docId = s(it && it.docId) || s(card && card.getAttribute && card.getAttribute('data-gcpd-done'));
    var dec = decide(p, m, read, it && it.name);
    if (dec.act === 'none' || !docId) return null;
    var line = function(t){ try { if (!card) return; var l = D.createElement('div'); l.className = 'gcpd-mut'; l.setAttribute('data-gcpd-also', '1'); l.setAttribute('data-gc-sb-line', dec.act); l.textContent = t; card.appendChild(l); } catch (e) {} };
    if (dec.act === 'mark') return mark(pid, dec.key, { docId: docId, file: it && it.name, ref: it && it.ref, amount: dec.amount, why: dec.why }).then(function(){ line('✍️ Signed copy — ' + (dec.key === 'contract' ? 'the contract' : 'the change order') + ' is marked signed (' + dec.why + '). It is in the customer\'s portal.'); });
    return askOn(docId, dec, it && it.name).then(function(){ line('✍️ Looks signed? Answer on the job page (' + dec.why + ').'); });
  } catch (e) { S.errs++; return null; }
}

/* ══ "Looks signed? ✓ Yes / Not signed" — one inline line per paper on the job page (desk + phone), no popup ══ */
function css(){
  if (D.getElementById('gc-sb-css')) return;
  var st = D.createElement('style'); st.id = 'gc-sb-css';
  st.textContent = '.gcfp-shell>.gcfp-body>#gc-sb-ask{order:-4}#_gcJobDash #gc-sb-ask{margin:0 0 10px;flex:0 0 auto}#gc-sb-ask{margin:8px 0;display:flex;flex-direction:column;gap:6px;max-width:100%;box-sizing:border-box}'
    + '#gc-sb-ask .r{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;font:13px Inter,Arial,sans-serif;color:#1f2937;box-sizing:border-box;max-width:100%}'
    + '#gc-sb-ask .t{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}#gc-sb-ask .w{display:block;color:#6b7280;font-size:12px}'
    + '#gc-sb-ask button{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}'
    + '#gc-sb-ask button[data-sb-yes]{background:#15803d;border-color:#15803d;color:#fff}';
  (D.head || D.documentElement).appendChild(st);
}
function dash(){ return D.getElementById('_gcJobDash'); }   /* the phone's (Field) job page */
function openPid(){
  try { var cj = W._gcCurrentJob; if (dash() && cj && (cj.id || typeof cj === 'string')) return s(cj.id || cj); } catch (e) {}
  try { var op = W._gcOpenProject; if (op && op.id) return s(op.id); } catch (e) {} return '';
}
/* where the line goes: the phone's job page — the top of its body; the desk's job page — right under the job header */
function spot(){
  var dj = dash();
  if (dj) { var b = dj.querySelector('.gcfp-body') || dj.children[1]; return b ? { par: b, before: b.firstChild } : null; }
  var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead');
  return a && a.parentNode ? { par: a.parentNode, before: a.nextSibling, after: a } : null;
}
var LASTSIG = '';
function paint(force){
  try {
    var pid = openPid(), cur = D.getElementById('gc-sb-ask');
    var L = pid ? asksOf(pid) : [];
    if (!L.length) { if (cur) cur.remove(); LASTSIG = ''; return; }
    var a = spot(); if (!a) return;
    var sig = pid + '|' + L.map(function(d){ return s(d.id); }).join(',');
    if (!force && cur && sig === LASTSIG && cur.parentNode === a.par) return;
    css(); LASTSIG = sig;
    if (!cur) { cur = D.createElement('div'); cur.id = 'gc-sb-ask'; cur.className = 'gc-fs-show'; cur.setAttribute('data-gc-keep', '1'); cur.setAttribute('data-gcnav-ignore', '1'); }   /* gc-fs-show: the phone's job page shows it (like ✍️ Needs signing) */
    cur.setAttribute('data-pid', pid);
    cur.innerHTML = L.map(function(d){
      return '<div class="r" data-sb-doc="' + esc(d.id) + '"><span class="t">✍️ <b>' + esc(d.name || 'Document') + '</b> — Looks signed?<span class="w">' + esc(d.signAsk.why || '') + (d.signAsk.key === 'contract' ? ' · counts as the signed contract' : '') + '</span></span>'
        + '<button type="button" data-sb-yes>✓ Yes</button><button type="button" data-sb-no>Not signed</button></div>';
    }).join('');
    if (cur.parentNode !== a.par || (a.after ? a.after.nextSibling !== cur : a.par.firstChild !== cur)) a.par.insertBefore(cur, a.before === cur ? cur.nextSibling : a.before);
  } catch (e) { S.errs++; }
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-sb-ask [data-sb-yes],#gc-sb-ask [data-sb-no]') : null; if (!b) return;
  var r = b.closest('[data-sb-doc]'); if (!r) return;
  e.preventDefault(); e.stopPropagation();
  Array.prototype.forEach.call(r.querySelectorAll('button'), function(x){ x.disabled = true; });
  answer(r.getAttribute('data-sb-doc'), b.hasAttribute('data-sb-yes'));
}, true);
/* a job whose signed paper is recorded but whose contract fields were lost (two writes at the same moment on this computer, or an older
   copy from another one): put the same fields back once — never a status move, never a second note */
var HEALED = {};
function heal(){
  if (typeof W._gcxPatchJob !== 'function') return;
  projects().forEach(function(p){
    var r = p.paperSigned && p.paperSigned.contract; if (!r || !s(r.at) || r.undone) return;
    var U = undoneAt(p); if (U && !((Date.parse(s(r.at)) || 0) > U)) return;   /* signed before an ↩ Undo: stays undone */
    if (low(p.contractStatus) === 'signed' && s(p.contractSignedAt)) return;
    var k = s(p.id); if (HEALED[k] && Date.now() - HEALED[k] < 30000) return; HEALED[k] = Date.now();
    var patch = {}; if (low(p.contractStatus) !== 'signed') patch.contractStatus = 'signed'; if (!s(p.contractSignedAt)) patch.contractSignedAt = s(r.at);
    if (!s(p.contractSignedVia)) patch.contractSignedVia = 'paper';
    try { W._gcxPatchJob(k, patch, 'Signed paper: ' + s(r.file)); } catch (e) { S.errs++; }
  });
}
SI.call(W, function(){ if (!D.hidden) { paint(false); try { heal(); } catch (e) {} } }, 1500);
/* the page's timers are slowed when the phone is idle: also right after a tap and when a job page opens */
var PT = null; function soon(ms){ if (PT) return; PT = ST.call(W, function(){ PT = null; paint(false); }, ms || 400); }
D.addEventListener('click', function(){ soon(450); }, true);
function wrapOpen(){
  ['_gcJobDashboard', '_gcGoToTaskJob'].forEach(function(n){
    var f = W[n]; if (typeof f !== 'function' || f.__gcSB) return;
    var w = function(){ var r = f.apply(this, arguments); soon(300); ST.call(W, function(){ paint(false); }, 1200); return r; };
    try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
    w.__gcSB = true; W[n] = w;
  });
}
[1500, 6000, 15000, 40000].forEach(function(ms){ ST.call(W, wrapOpen, ms); });
/* the job writer reads the whole list, changes one job and writes the list back: two writes at the same moment (the signed paper
   and the contract value read from it) kept only the later one. One write at a time on this computer (a stuck write waits 6 s at most). */
function queueWrites(){
  var f = W._gcxPatchJob; if (typeof f !== 'function' || f.__gcSBq || f.__gcBatch) return;   /* patch JOBCALM: the writer keeps its own line */
  var tail = Promise.resolve();
  var w = function(){
    var self = this, a = arguments;
    var run = tail.then(function(){ return f.apply(self, a); });
    var gate = run.then(null, function(){}); tail = Promise.race([gate, new Promise(function(r){ ST.call(W, r, 6000); })]);
    return run;
  };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcSBq = true; W._gcxPatchJob = w;
}
queueWrites(); [1500, 6000, 15000, 40000].forEach(function(ms){ ST.call(W, queueWrites, ms); });

W._gcPaperSigned = paperSigned;
paperSigned.decide = decide; paperSigned.mark = mark; paperSigned.answer = answer; paperSigned.onRead = onRead; paperSigned.asks = asksOf; paperSigned.keyOf = keyOf; paperSigned.reqKey = reqKey; paperSigned.paint = paint; paperSigned.isPaperCopy = isPaperCopy;
paperSigned.state = function(){ return { marked: S.marked.slice(-20), asked: S.asked.slice(-20), no: S.no.slice(-20), server: S.server.slice(-20), errs: S.errs }; };
try { console.log('[GC] ✍️ one signed state for the portal and the hand-signed paper (patch SIGNBOTH) — _gcPaperSigned(job, \'contract\')'); } catch (e) {}
})(window);
