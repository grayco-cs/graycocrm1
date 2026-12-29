/* ==========================================================================
   GrayCo — a signed paper is what counts on a job   (patch DOCTRUTH, owner 12/28)   /doctruth.js
   "any real document with signatures is real and what is fact" · "signed documents change contract amounts, change orders do too etc, those are law"

   A paper an admin or the office puts in (💎 Import ZIP, Files & Docs, 📄 Post job files):
     · signed contract / proposal / PO → its amount is the job's contract, also over an amount a person typed; signed change order → counts once with the paper's
       amount; signed sub agreement / sub change order → the sub's amount on that job (staff only). The old value stays on record, with Undo.
       A paper with an older date never takes the place of a newer signed one. The contract stays the original amount: a sum that already has the
       approved change orders in it never becomes the contract.
     · our own issued invoice / pay application → its amount goes on the invoice. An invoice with money on it is asked about, never changed. The same number
       and amount on another job: that one moves here when the paper names this job. Never two.
     · not signed: as before. Not sure (signature, amount, job, two signed papers that differ): one question, all of an import in one card on ✅ Approvals.
     · the unsigned copy leaves when its signed copy is in: signedrep-core.js + the SIGNEDREP block; here its links go over to the signed one.
   "Check these papers again" (per job, per import) does the same for papers that were loaded before: first what it will change, then one press.
   Nothing goes to a customer or a sub from here. Kept on the paper itself (projectDocs[].truth = { did, ask, there, sig, amount, date }). Archive only.
   ========================================================================== */
(function(W, D){
'use strict';
if (!W || !D || W._gcDocTruth) return;
var DAY = 864e5, BASE = /^(contract|proposal|purchase_order)$/, MONEYK = /^(contract|proposal|purchase_order|change_order|invoice|pay_app|sub_agreement|scope)$/, SINCE = Date.parse('2026-12-03T12:00:00Z');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function same(a, b){ return Math.abs(num(a) - num(b)) < 0.01; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ var n = r2(v), g = n < 0; n = Math.abs(n); return (g ? '−' : '') + '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : s(v); }
function now(){ return new Date().toISOString(); }
function rid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function warn(e){ try { console.warn('[GC papers]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function DU(){ return W._gcDocUnify || {}; }
function PD(){ return W._gcPostDoc || {}; }
function V(){ return W._gcInvVoid || null; }
function CA(){ return W._gcCAmt || null; }
function proj(id){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(id); })[0] || null; }
function jobName(id){ var p = proj(id); return p ? s(p.name) : 'another job'; }
function email(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = email(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function me(){ var u = meU(); return s(u && u.name) || email(); }
/* who, by role: admins and the office (an admin looking as another role is that role) */
function office(){ try { return !!(W._gcZipImport && W._gcZipImport.office && W._gcZipImport.office()); } catch (e) { return false; } }
function admin(){ try { return !!(W._gcZipImport && W._gcZipImport.admin && W._gcZipImport.admin()); } catch (e) { return false; } }
function canRead(){ try { return !!(PD().canPost && PD().canPost()); } catch (e) { return false; } }
function seesMoney(){ if (office()) return true; try { if (W._gcNoCustMoney && W._gcNoCustMoney()) return false; } catch (e) {} var u = meU(); return /project manager|^pm$|^apm$|assistant\s*(pm|project)/i.test(s(u && u.role)); }
function byMe(d){ var b = low(d && (d.by || d.uploadedBy)); return !!b && (b === low(me()) || b === email()); }
function docs(){ try { return arr(DU()._docs ? DU()._docs() : crm().projectDocs); } catch (e) { return []; } }
function docOf(id){ return docs().filter(function(d){ return s(d.id) === s(id); })[0] || null; }
function gone(d){ return !d || d.deleted === true || d.archived === true; }
function nm(d){ return s(d && (d.name || d.fileName || d.title)) || 'Document'; }
function isZip(d){ return !!d && s(d.source) === 'zip-import'; }
function at(d){ return Date.parse(s(d && (d.uploadedAt || d.savedAt))) || 0; }
function setDoc(id, fn){ VER++; return Promise.resolve(PD()._setDoc ? PD()._setDoc(id, fn) : null).catch(function(e){ warn(e); return null; }); }
function setDocs(ids, fn){ VER++; return Promise.resolve(PD()._setDocs ? PD()._setDocs(ids, fn) : null).catch(function(e){ warn(e); return null; }); }
function patchJob(pid, p, why){ return typeof W._gcxPatchJob === 'function' ? Promise.resolve(W._gcxPatchJob(s(pid), p, why)).catch(function(e){ warn(e); return false; }) : Promise.resolve(false); }
var VER = 0, HANDLED = {};

/* ══ what is on the job now ══ */
function contractOf(p){ return r2(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
function off(x){ return W._gcInvOff ? W._gcInvOff(x) : !!(x.deleted || x.archived || /void/.test(low(x.status))); }
function invs(){ return arr(crm().invoices || crm().invs).filter(function(x){ return !off(x); }); }
function amtOf(x){ return num(x.amt != null && x.amt !== '' ? x.amt : x.amount); }
function noOf(x){ return low(x.invNum || x.qbNum || x.num || x.number || x.docNumber || x.invoiceNumber || x.invoiceNum).replace(/[^a-z0-9]/g, ''); }
function noEq(a, b){ a = low(a).replace(/[^a-z0-9]/g, ''); b = low(b).replace(/[^a-z0-9]/g, ''); if (!a || !b) return false; if (a === b) return true; var x = a.replace(/\D/g, ''), y = b.replace(/\D/g, ''); return x.length >= 3 && x === y && !(/^pa\d/.test(a) || /^pa\d/.test(b)); }
function isSub(x){ return /sub|vendor|bill|expense/.test(low(x.type)); }
function cos(pid){ return arr(crm().changeOrders).filter(function(c){ return s(c.pid) === s(pid) && c.deleted !== true && c.archived !== true && !/^(void|declin|cancel|reject)/i.test(s(c.status)); }); }
function coAmt(c){ return num(c.amt != null && c.amt !== '' ? c.amt : c.amount); }
function coKey(v){ var m = /(\d+)\s*[a-z]?\s*$/i.exec(s(v)); return m ? String(+m[1]) : low(v); }
function coNo(v){ v = s(v); return /^\d+[A-Z]?$/i.test(v) ? 'CO-' + v : v; }
function coWord(c){ return s(c.num || c.coNum || c.number) || 'Change order'; }
/* the signed contract papers on a job: { docId, amount, date, file } (PRE: the ones a preview read a moment ago) */
var PRE = [];
function signedBases(pid, but){
  var out = [];
  docs().forEach(function(d){
    if (gone(d) || s(d.pid) !== s(pid) || s(d.id) === s(but)) return; var t = d.truth, x = null;
    if (t && t.kind === 'contract' && t.sig === 'yes' && num(t.amount) > 0 && !t.back) x = { docId: s(d.id), amount: r2(t.amount), date: s(t.date), file: nm(d) };
    if (x) out.push(x);
  });
  PRE.forEach(function(x){ if (x.pid === s(pid) && x.docId !== s(but) && !out.some(function(y){ return y.docId === x.docId; })) out.push(x); });
  var p = proj(pid), f = p && p.contractFrom, C = CA(), typed = false; try { typed = !!(C && C.typed && C.typed(p)); } catch (e) {}
  if (f && !typed && num(f.amount) > 0 && !f.undoneAt && s(f.docId) !== s(but) && same(f.amount, contractOf(p)) && /^(doc|portal|estimate|marked)$/.test(s(f.kind)) && !out.some(function(x){ return x.docId && x.docId === s(f.docId); }))
    out.push({ docId: s(f.docId), amount: r2(f.amount), date: s(f.paperDate) || (f.kind === 'doc' ? '' : s(f.signedAt || f.at).slice(0, 10)), file: s(f.file) || 'the signed contract' });
  return out;
}

/* ══ one paper → what it does to the job. Nothing is written here (the preview uses the same answer). F = a person's answers ══ */
function plan(d, r, F){
  F = F || {}; var o = { act: [], ask: [], there: [], own: false }, m = (r && r.match) || {}, R = (r && r.read) || {}, fill = R.fill || {}, pid = s(d.pid), p = proj(pid), file = nm(d), k = s(m.kind);
  if (!p || !r) return o;
  var q = function(key, text, yes, no, x){ if (F[key] === 'no') { return; } o.ask.push(Object.assign({ k: key, text: text, yes: yes || 'Yes', no: no || 'No' }, x || {})); };
  var sig = F.sign === 'yes' ? 'yes' : F.sign === 'no' ? 'no' : (s(R.sig) || (fill.signed || R.signed ? 'yes' : 'no')), sub = m.audience === 'sub' && R.subFill && /^(sub_agreement|change_order|scope)$/.test(k), bills = (k === 'invoice' || k === 'pay_app') && m.audience === 'customer' && fill.inv, co = k === 'change_order' && m.audience === 'customer' && fill.co, base = BASE.test(k) && m.audience !== 'sub' && fill && !!fill.kind;
  o.oneSide = R.oneSide === true;
  if (R.unread && !fill.kind && R.nameSig && (BASE.test(k) || k === 'change_order' || k === 'sub_agreement')) { o.own = true; o.kind = k; o.sig = 'unclear'; q('look', file + ' on ' + s(p.name) + (R.unread === 'big' ? ' is too big to be read' : ' is a scan that could not be read') + '. Nothing was taken from it.', 'Open it', 'Done', { open: 1 }); return o; }
  o.sig = sig; o.kind = base ? 'contract' : k; o.date = s(R.paperDate); if (R.fill && fill.inv && fill.inv.date) o.date = fill.inv.date;
  if (sub) { o.kind = 'sub'; if (sig === 'no') return o; o.own = true; return planSub(o, d, p, R.subFill, m, sig, F, q, file); }
  if (!bills && !co && !base) return o;
  if (!bills && sig === 'no') return o;   /* not signed: as today */
  o.own = true;
  if (R.named && s(R.named.other) && proj(R.named.other) && !F.job) { o.amount = r2(fill.contract || (fill.co && fill.co.amount) || (fill.inv && fill.inv.amountDue)); q('job', file + ' names ' + jobName(R.named.other) + ', but it was put on ' + s(p.name) + '. Nothing was changed. Move it to ' + jobName(R.named.other) + '?', 'Move it', 'It belongs here', { to: s(R.named.other) }); return o; }
  if (base) return planBase(o, d, p, k, fill, sig, F, q, file);
  if (co) return planCo(o, d, p, fill.co, sig, F, q, file, r);
  return planInv(o, d, p, fill.inv, m, R, F, q, file, r);
}
function planBase(o, d, p, k, fill, sig, F, q, file){
  if (F.contract !== 'yes' && arr(p.contractLog).some(function(e){ return e.undone && e.src && s(e.src.docId) === s(d.id); })) { o.amount = r2(fill.contract); o.there.push('A person took its amount back: the contract stays ' + money(contractOf(p))); return o; }
  var A = r2(fill.contract), cur = contractOf(p), pid = s(p.id), ap = r2(cos(pid).filter(function(c){ return low(c.status) === 'approved'; }).reduce(function(t, c){ return t + coAmt(c); }, 0)); o.amount = A;
  if (!(A > 0) && num(fill.toDate) > 0 && cur > 0 && same(cur + ap, fill.toDate)) { o.there.push('Its ' + money(fill.toDate) + ' is the contract ' + money(cur) + ' with the approved change orders: the contract stays ' + money(cur)); return o; }
  if (!(A > 0)) { if (!(cur > 0) || k !== 'proposal') q('look', file + (sig === 'yes' ? ' is signed' : ' looks signed') + ', but it does not state one clear amount. The contract stays ' + (cur > 0 ? money(cur) : 'empty') + '.', 'Open it', 'Done', { open: 1 }); return o; }
  if (sig !== 'yes') { q('sign', 'Is ' + file + ' signed? The signature is not clear. If it is, the contract of ' + s(p.name) + ' is ' + money(A) + (cur > 0 && !same(cur, A) ? ' (now ' + money(cur) + ')' : '') + '.', 'It is signed', 'Not signed'); return o; }
  var L = signedBases(pid, d.id), dt = o.date, newer = L.filter(function(x){ return !same(x.amount, A) && x.date && dt && x.date > dt; })[0], blur = L.filter(function(x){ return !same(x.amount, A) && !(x.date && dt && x.date !== dt); })[0];
  if (newer && F.contract !== 'yes') { o.older = true; o.there.push('Older than ' + newer.file + ' (' + day(newer.date) + '): the contract stays ' + money(newer.amount)); return o; }
  if (same(cur, A)) {
    var was = null; arr(p.contractLog).forEach(function(e){ if (e.src && s(e.src.docId) === s(d.id) && e.was && !e.undone && !/^(undo|kept)$/.test(s(e.how)) && Date.parse(s(e.at)) >= at(d) - 6e4) was = e; });
    if (was && !same(was.was.contract, A)) o.act.push({ k: 'contract', from: r2(was.was.contract), to: A, done: true, log: s(was.id) }); else o.there.push('Contract ' + money(A) + ' is on the job');
    o.act.push({ k: 'signed', to: A, quiet: true });
  }
  else if (cur > 0 && ap > 0 && same(cur + ap, A) && F.contract !== 'yes') { o.there.push('Its ' + money(A) + ' is the contract ' + money(cur) + ' with the approved change orders ' + money(ap) + ': the contract stays ' + money(cur)); o.withCos = true; return o; }
  else if (F.contract === 'yes') o.act.push({ k: 'contract', from: cur, to: A });
  else if (blur || (k === 'purchase_order' && L.length)) { var b = blur || L[0]; q('contract', 'Two signed papers on ' + s(p.name) + ' say different amounts, and their dates do not show which one is newer: ' + file + ' ' + money(A) + ', ' + b.file + ' ' + money(b.amount) + '. Use ' + money(A) + '?', 'Use ' + money(A), 'Keep ' + money(cur > 0 ? cur : b.amount)); return o; }
  else o.act.push({ k: 'contract', from: cur, to: A });
  return o;
}
function planCo(o, d, p, c, sig, F, q, file, r){
  var A = r2(c.amount), L = cos(p.id), ref = s(d.ref), n = c.num ? coNo(c.num) : '', hit = null; o.amount = A; o.num = n;
  if (c.num) hit = L.filter(function(x){ return coKey(x.num || x.coNum || x.number) === coKey(c.num); })[0];
  if (!hit) hit = L.filter(function(x){ return s(x.docId) === s(d.id) || (ref && s(x.fileRef) === ref); })[0];
  if (!hit && !c.num && A) { var eq = L.filter(function(x){ return same(coAmt(x), A); }); if (eq.length === 1) hit = eq[0]; }
  var w = 'Change order ' + (hit ? coWord(hit) : n);
  if (!A) { q('look', file + ' does not state one clear amount. Nothing was added to the change orders.', 'Open it', 'Done', { open: 1 }); return o; }
  if (sig !== 'yes') { if (!hit || !same(coAmt(hit), A) || low(hit.status) !== 'approved') q('sign', 'Is ' + file + ' signed? The signature is not clear. If it is, ' + w.toLowerCase().replace(/co-/, 'CO-') + ' on ' + s(p.name) + ' counts with ' + money(A) + '.', 'It is signed', 'Not signed'); return o; }
  if (!hit) { o.act.push({ k: 'newco', to: A, num: n, desc: s(c.desc), date: s(c.date) || o.date }); return o; }
  var ok = low(hit.status) === 'approved', was = coAmt(hit), sgd = ok && (hit.customerSigned === true || s(hit.signedVia) || s(hit.paperDate)), hd = s(hit.paperDate) || s(hit.signedAt).slice(0, 10);
  if (same(was, A) && ok) { o.there.push(w + ' ' + money(A) + ' is on the job'); o.link = s(hit.id); return o; }
  if (!same(was, A) && sgd && F.co !== 'yes') {
    if (hd && o.date && hd > o.date) { o.there.push('Older than the signed ' + w + ' ' + money(was) + ' on the job'); return o; }
    if (!(hd && o.date && o.date > hd)) { q('co', w + ' on ' + s(p.name) + ' is already signed with ' + money(was) + '; ' + file + ' says ' + money(A) + '. Use ' + money(A) + '?', 'Use ' + money(A), 'Keep ' + money(was)); return o; }
  }
  o.act.push({ k: 'co', id: s(hit.id), w: w, from: was, st: s(hit.status), to: A }); return o;
}
/* a sub's own signed agreement / change order: the sub's amount on this job (project.subAgreements), never shown to the customer */
function agrsOf(p, sub){ return arr(p && p.subAgreements).filter(function(a){ return a.deleted !== true && a.archived !== true && !/void|cancel|reject|declin/i.test(s(a.status)) && ((s(a.subId) && s(a.subId) === s(sub.id)) || low(a.sub || a.subName) === low(sub.name)); }); }
function planSub(o, d, p, S, m, sig, F, q, file){
  var A = r2(S.amount), sb = m.sub || {}, L = agrsOf(p, sb), hit = L.length === 1 ? L[0] : L.filter(function(a){ return same(a.amount, A) || s(a.docId) === s(d.id); })[0] || null, w = s(sb.name) + (S.co ? ' change order' + (S.num ? ' ' + coNo(S.num) : '') : ' agreement'); o.amount = A;
  if (!s(sb.id)) return o;
  if (!A) { q('look', file + ' (' + w + ' on ' + s(p.name) + ') does not state one clear amount. Nothing was changed.', 'Open it', 'Done', { open: 1 }); return o; }
  if (sig !== 'yes') { q('sign', 'Is ' + file + ' signed by ' + s(sb.name) + '? The signature is not clear. If it is, it counts with ' + money(A) + '.', 'It is signed', 'Not signed'); return o; }
  if (S.co) {
    if (!hit) { q('look', w + ' ' + money(A) + ' on ' + s(p.name) + ': there is ' + (L.length ? 'more than one agreement' : 'no agreement') + ' with this sub on the job to add it to. Nothing was changed.', 'Open it', 'Done', { open: 1 }); return o; }
    var c = arr(hit.changeOrders).filter(function(x){ return s(x.docId) === s(d.id) || (S.num && coKey(x.num) === coKey(S.num)) || (!S.num && same(x.amount, A)); })[0];
    if (c && same(c.amount, A)) { o.there.push(w + ' ' + money(A) + ' is on the job'); return o; }
    if (c && s(c.date) && o.date && s(c.date) > o.date) { o.there.push('Older than the signed ' + w + ' on the job'); return o; }
    o.act.push({ k: 'sub', id: s(hit.id), w: w, co: true, num: coNo(S.num || (arr(hit.changeOrders).length + 1)), from: r2(hit.amount), to: r2(num(hit.amount) - (c ? num(c.amount) : 0) + A), add: A, sub: sb }); return o;
  }
  if (!hit && L.length > 1) { q('look', s(p.name) + ' has ' + L.length + ' agreements with ' + s(sb.name) + '; ' + file + ' says ' + money(A) + '. Which one it is, is not clear. Nothing was changed.', 'Open it', 'Done', { open: 1 }); return o; }
  if (hit) { var cs = arr(hit.changeOrders).reduce(function(t, x){ return t + num(x.amount); }, 0), b = r2(num(hit.amount) - cs), hd = s(hit.paperDate);
    if (same(b, A) && s(hit.signedAt)) { o.there.push(w + ' ' + money(A) + ' is on the job'); return o; }
    if (hd && o.date && hd > o.date) { o.there.push('Older than the signed ' + w + ' on the job'); return o; }
    o.act.push({ k: 'sub', id: s(hit.id), w: w, from: r2(hit.amount), to: r2(A + cs), sub: sb }); return o; }
  o.act.push({ k: 'sub', id: '', w: w, from: 0, to: A, sub: sb }); return o;
}
function hasMoney(x){ var M = W.GCOneSrc && W.GCOneSrc.inv; try { if (M && (M.paid(x) || num(M.got(x)) > 0.004)) return true; } catch (e) {} if (/paid|partial/.test(low(x.status)) && !/unpaid/.test(low(x.status))) return true; if (arr(LED[s(x.id)]).some(function(y){ return y.deleted !== true && y.voided !== true && Math.abs(num(y.amount != null ? y.amount : y.amt)) > 0.004; })) return true; try { return !!(W._gcPayOpts && W._gcPayOpts.pill && W._gcPayOpts.pill(x.id)); } catch (e) { return false; } }
var LED = {};
function ledger(){ var v = V(); return v && v.ledger ? v.ledger().then(function(l){ LED = l || {}; }, function(){}) : Promise.resolve(); }
function iw(x){ var n = s(x.invNum || x.qbNum || x.num || x.number); return n && !/^PA-/i.test(n) ? 'Invoice #' + n : s(x.drawType) || (n ? 'Pay App #' + n.slice(3) : 'the invoice'); }
function planInv(o, d, p, iv, m, R, F, q, file, r){
  var A = r2(iv.amountDue), pid = s(p.id), lab = m.kind === 'pay_app' || (iv.payApp && !iv.num) ? 'Pay App' + (iv.payApp ? ' #' + iv.payApp : '') : 'Invoice' + (iv.num ? ' #' + iv.num : ''), all = invs().filter(function(x){ return !isSub(x); }), hit = null, sure = !!(R.named && R.named.by);
  o.amount = A; o.lab = lab;
  if (!(A > 0)) { q('look', file + ' does not state one clear amount due. No invoice was made.', 'Open it', 'Done', { open: 1 }); return o; }
  try { hit = DU().findInv ? DU().findInv(pid, iv, d.ref) : null; } catch (e) { warn(e); }
  if (!hit && F.same) hit = all.filter(function(x){ return s(x.id) === s(F.same); })[0] || null;
  var there = iv.num ? all.filter(function(x){ return s(x.pid) !== pid && noEq(noOf(x), iv.num); }) : [], eq = there.filter(function(x){ return same(amtOf(x), A); }), copy = hit && s(hit.source) === 'document' && !hasMoney(hit) ? hit : null;
  if (hit && copy && eq.length === 1 && s(eq[0].source) !== 'document' && s(hit.fromDoc && hit.fromDoc.docId) === s(d.id)) {   /* the older reader made it a second time */
    if (sure || F.move === 'yes') { o.act.push({ k: 'twin', id: s(hit.id), keep: s(eq[0].id), w: lab, amt: A, fromPid: s(eq[0].pid) }); o.link = s(eq[0].id); pay(eq[0].id); return o; }
    q('move', lab + ' ' + money(A) + ' is on two jobs: ' + s(p.name) + ' (made from ' + file + ') and ' + jobName(eq[0].pid) + '. Keep one, on ' + s(p.name) + '?', 'Keep it on ' + s(p.name), 'Leave both'); return o;
  }
  if (hit) {
    o.link = s(hit.id); var was = amtOf(hit), fd = s(hit.amtFrom && hit.amtFrom.date) || s(hit.fromDoc && hit.fromDoc.date);
    if (same(was, A)) { o.there.push(lab + ' ' + money(A) + ' is on the job'); if (iv.issued && low(hit.status) === 'draft') o.act.push({ k: 'sent', id: s(hit.id), w: lab, from: was, to: A }); }
    else if (F.inv === 'yes') o.act.push({ k: 'inv', id: s(hit.id), w: lab, from: was, to: A });
    else if (fd && o.date && fd > o.date) o.there.push(lab + ': a newer paper says ' + money(was));
    else if (!iv.issued || hasMoney(hit)) { q('inv', lab + ' on ' + s(p.name) + ' says ' + money(A) + ' on the paper and ' + money(was) + ' in Invoices' + (hasMoney(hit) ? ', and a payment is on it' : '') + '. Use ' + money(A) + '?', 'Use ' + money(A), 'Keep ' + money(was)); return o; }
    else o.act.push({ k: 'inv', id: s(hit.id), w: lab, from: was, to: A });
    pay(hit.id); return o;
  }
  if (eq.length) {
    if (eq.length === 1 && (sure || F.move === 'yes')) { o.act.push({ k: 'move', id: s(eq[0].id), w: lab, amt: A, fromPid: s(eq[0].pid) }); o.link = s(eq[0].id); pay(eq[0].id); return o; }
    if (F.move !== 'no') { q('move', lab + ' ' + money(A) + ' is already on ' + eq.map(function(x){ return jobName(x.pid); }).join(' and ') + '. ' + file + ' was put on ' + s(p.name) + '. ' + (eq.length === 1 ? 'Move it there?' : 'Nothing was made; check which job is right.'), eq.length === 1 ? 'Move it to ' + s(p.name) : 'Open it', 'Leave it', eq.length === 1 ? null : { open: 1 }); return o; }
    o.there.push(lab + ' stays on ' + jobName(eq[0].pid)); return o;
  }
  if (there.length && F.fresh !== 'yes') { if (F.fresh === 'no') { o.there.push(lab + ': no invoice made'); return o; } q('fresh', lab + ' is ' + money(amtOf(there[0])) + ' on ' + jobName(there[0].pid) + '; ' + file + ' says ' + money(A) + ' on ' + s(p.name) + '. Make it on ' + s(p.name) + '?', 'Make it', 'No'); return o; }
  /* the same amount on this job under another name (a pay application that was billed as invoice 1055) */
  var near = F.same === 'no' ? null : all.filter(function(x){ return s(x.pid) === pid && same(amtOf(x), A) && !x.fromDoc && !(iv.num && noOf(x)) && !(iv.payApp && s(x.payAppNum)); })[0];
  if (near) { q('same', lab + ' ' + money(A) + ' on ' + s(p.name) + ': is it ' + iw(near) + (near.date ? ' from ' + day(near.date) : '') + ', which has the same amount?', 'Yes, the same', 'No, make a new one', { val: s(near.id) }); return o; }
  o.act.push({ k: 'newinv', to: A, w: lab, st: iv.issued ? 'sent' : 'draft' }); pay('');
  function pay(id){ var y = iv.payment; if (!y || !(num(y.amount) > 0) || F.pay) return; var x = invs().filter(function(z){ return s(z.id) === s(id); })[0], M = W.GCOneSrc && W.GCOneSrc.inv, rows = x ? arr(M && M.rows ? M.rows(x) : x.payments).concat(arr(LED[s(id)])) : [];
    if (x && ((M && M.paid && M.paid(x)) || rows.some(function(z){ return same(z.amount != null ? z.amount : z.amt, y.amount); }))) return;
    q('pay', file + ' says ' + money(y.amount) + ' was paid' + (y.check ? ' (check ' + y.check + ')' : '') + (y.date ? ' on ' + day(y.date) : '') + '. Record it on ' + lab + '?', 'Record payment', 'Not now', { pay: { amount: y.amount, date: s(y.date), check: s(y.check) } }); }
  return o;
}

/* ══ doing it (one paper at a time) ══ */
var Q = Promise.resolve();
/* nothing is decided before the page has its lists: a change order or an invoice that is not loaded yet would be made a second time */
async function lists(){
  var wait = function(){ return new Promise(function(res){ later(res, 250); }); }, age = function(){ try { return W.performance.now(); } catch (e) { return 1e9; } }, v = null, j;
  for (j = 0; j < 480 && !W.__gcListsIn; j++) await wait();
  /* just opened: the cloud's copy of the invoices and change orders is still on its way (it would take the place of what is made now) */
  while (age() < 45000 && !(W.__gcSyncV && 'invs' in W.__gcSyncV && 'cos' in W.__gcSyncV)) await wait();
  if (!arr(crm().changeOrders).length && W.idbGet) { try { v = await W.idbGet('cos'); } catch (e) {} for (j = 0; j < 120 && arr(v).length && !arr(crm().changeOrders).length; j++) await wait(); }
}
var BUSY = 0;
function line(fn){ var r = Q.then(fn, fn); Q = r.then(function(){}, function(){}); return r; }
function saveInv(ch, what){ var v = V(), t; Object.keys(ch).forEach(function(id){ var x = invs().filter(function(y){ return s(y.id) === id; })[0]; ch[id].updatedAt = v.after(x || {}); }); return v.save(ch, null, what); }
function tie(x, d, date){ var h = arr(x.files).some(function(f){ return s(f.ref) === s(d.ref); }) || !s(d.ref); return { files: h ? arr(x.files) : arr(x.files).concat([{ ref: s(d.ref), name: nm(d), type: s(d.type) || 'application/pdf', fromDoc: true }]), docLinks: arr(x.docLinks).filter(function(y){ return s(y.docId) !== s(d.id); }).concat([{ docId: s(d.id), ref: s(d.ref), file: nm(d), date: s(date), by: me(), at: now() }]) }; }
async function doAct(a, d, o, r){
  var pid = s(d.pid), file = nm(d), t = now(), by = me(), e = { id: rid('tr_'), k: a.k, pid: pid, from: a.from, to: a.to, at: t, by: by }, C = CA(), p = proj(pid);
  if (a.k === 'contract') {
    e.t = 'Contract'; e.a = a.from > 0 ? money(a.from) : 'empty'; e.b = money(a.to);
    if (a.done) { e.log = a.log; return e; }
    if (!C || !C.use) return null;
    var ls = signedBases(pid, d.id).filter(function(x){ return x.docId && !same(x.amount, a.to); }).map(function(x){ return 'doc:' + x.docId; });
    if (!(await C.use(pid, { kind: 'doc', docId: s(d.id), file: file, amount: a.to, at: t, by: by, date: o.date, label: 'signed paper' }))) return null;
    p = proj(pid); var g = arr(p && p.contractLog).slice(-1)[0]; e.log = g && g.src && s(g.src.docId) === s(d.id) ? s(g.id) : '';
    if (ls.length) await patchJob(pid, { contractSkip: arr2(p && p.contractSkip).filter(function(x){ return ls.indexOf(x) < 0; }).concat(ls) }, 'an older signed contract');
    await signedMark(d, 'contract', a.to); return e;
  }
  if (a.k === 'sub') {
    var ag = null, sv = function(q){ var L2 = arr(q && q.subAgreements).slice(), was = L2.filter(function(y){ return a.id && s(y.id) === a.id; })[0] || null, y = Object.assign({ id: a.id || rid('sa_'), type: 'sub_agreement', sub: s(a.sub.name), subId: s(a.sub.id), createdAt: t, createdBy: by, source: 'signed-paper' }, was || {}); e.ref = s(y.id); e.wasRec = was ? JSON.parse(JSON.stringify({ amount: was.amount, signed: was.signed, signedAt: was.signedAt, status: was.status, docId: was.docId, docRef: was.docRef, paperDate: was.paperDate, changeOrders: was.changeOrders || [] })) : null;
      y.amount = a.to; if (a.co) y.changeOrders = arr(y.changeOrders).filter(function(c){ return s(c.docId) !== s(d.id) && coKey(c.num) !== coKey(a.num); }).concat([{ num: a.num, amount: a.add, date: o.date, signedAt: o.date || t, docId: s(d.id), file: file }]); else Object.assign(y, { signed: true, signedAt: o.date || t, status: 'signed', docId: s(d.id), docRef: s(d.ref), paperDate: o.date }); y.updatedAt = t; y.updatedBy = by; ag = y;
      return was ? L2.map(function(z){ return z === was ? y : z; }) : [y].concat(L2); };
    if (!(await patchJob(pid, { subAgreements: sv(p) }, a.w + ' ' + money(a.to) + ' from ' + file)) || !ag) return null; e.t = a.w.replace(/ change order.*$/, ' agreement'); e.a = a.from > 0 ? money(a.from) : ''; e.b = money(a.to) + (a.co ? ' with ' + a.num : ' signed'); e.sub = 1; return e;
  }
  if (a.k === 'signed') { await signedMark(d, 'contract', a.to); if (C && C.posted) await C.posted(pid, { docId: s(d.id), amount: a.to, signed: true, label: 'signed paper' }); return null; }
  if (a.k === 'field') { var pt = {}; pt[a.f] = a.to; e.f = a.f; e.t = a.w; e.a = day(a.from); e.b = day(a.to); return (await patchJob(pid, pt, a.w + ' from ' + file)) ? e : null; }
  if (a.k === 'co' || a.k === 'newco') {
    if (typeof W._gcSetCOs !== 'function') return null;
    var id = a.k === 'co' ? a.id : 'CO-D' + s(d.id).replace(/[^a-z0-9]/gi, '').slice(-22), n = a.num || 'CO-' + (cos(pid).length + 1), up = { amt: a.to, status: 'approved', _docFiled: true,   /* the signed paper is its document: no unsigned PDF is made */
       customerSigned: true, signedVia: 'signed paper', signedDocRef: s(d.ref), signedAt: o.date || t, approvedAt: t, approvedBy: 'Signed paper (' + by + ')', paperDate: o.date, docId: s(d.id), fileRef: s(d.ref), fileName: file, updatedAt: t, updatedBy: by };
    var fn = function(l){ l = Array.isArray(l) ? l : []; if (a.k === 'co') return l.map(function(c){ if (!c || s(c.id) !== id) return c; var y = Object.assign({}, c, up, { amtWas: arr(c.amtWas).concat([{ amt: c.amt, status: c.status, customerSigned: c.customerSigned === true, at: t, by: by, file: file }]), files: tie(c, d).files }); if (c.amount != null) y.amount = a.to; return y; });
      var had = l.filter(function(c){ return c && s(c.id) === id; })[0]; if (had && !/void/i.test(s(had.status))) return l;
      return l.filter(function(c){ return c !== had; }).concat([Object.assign({ id: id, pid: pid, num: n, desc: s(a.desc) || 'Change order from ' + file, date: s(a.date) || t.slice(0, 10), by: by, createdBy: by, createdAt: t, source: 'signed-paper', files: s(d.ref) ? [{ name: file, ref: s(d.ref), type: 'application/pdf' }] : [], fromPaper: { file: file, at: t, by: by } }, up)]); };
    W._gcSetCOs(fn); try { if (Array.isArray(crm().changeOrders)) crm().changeOrders = fn(crm().changeOrders); } catch (x) {}
    e.ref = id; e.st = a.st; e.t = a.k === 'co' ? a.w : 'Change order ' + n; await newMath(pid, d, 'co:' + id, a.to); e.a = a.k === 'co' ? money(a.from) + (low(a.st) === 'approved' ? '' : ' ' + (low(a.st) || 'pending')) : ''; e.b = money(a.to) + ' signed'; await signedMark(d, 'co:' + id, a.to); return e;
  }
  var L = invs(), x = L.filter(function(y){ return s(y.id) === s(a.id); })[0], v = V(); if (a.k !== 'newinv' && (!x || !v)) return null;
  if (a.k === 'inv' || a.k === 'sent') {
    var M = W.GCOneSrc && W.GCOneSrc.inv, got = 0; try { got = M ? num(M.got(x)) : 0; } catch (z) {}
    var c = Object.assign({ amt: a.to, amtWas: arr(x.amtWas).concat([{ amt: x.amt, at: t, by: by, file: file }]), amtFrom: { file: file, docId: s(d.id), ref: s(d.ref), date: o.date, by: by, at: t } }, tie(x, d, o.date)); if (a.k === 'sent') { delete c.amtWas; delete c.amtFrom; } if (x.amount != null) c.amount = a.to; if (x.openBalance != null) c.openBalance = r2(Math.max(0, a.to - got)); var iv = r.read.fill.inv; if (low(x.status) === 'draft' && iv.issued) { c.status = 'sent'; c.noSend = true; if (!x.date && iv.date) c.date = iv.date; if (iv.retainage != null) c.retainage = num(iv.retainage); }
    e.k = 'inv'; e.wasRec = {}; ['status', 'date', 'retainage', 'noSend', 'due', 'dueDate', 'sentDate', 'sentAt', 'terms', 'amtFrom'].forEach(function(f){ e.wasRec[f] = x[f] === undefined ? null : x[f]; });
    var ch = {}; ch[x.id] = c; await saveInv(ch, 'Amount from ' + file); e.ref = s(x.id); e.t = a.w; e.a = a.k === 'sent' ? '' : money(a.from); e.b = money(a.to) + (a.k === 'sent' ? ' issued (it was a draft)' : ''); return e;
  }
  if (a.k === 'move' || a.k === 'twin') {
    var keep = a.k === 'move' ? x : L.filter(function(y){ return s(y.id) === a.keep; })[0]; if (!keep) return null;
    if (a.k === 'twin') { await setDoc(d.id, function(q){ q.invId = s(keep.id); }); var vr = await v.voidIt(a.id, 'Made twice', '', 0); if (!vr || !vr.ok) return null; e.voided = a.id; }
    var mv = Object.assign({ pid: pid, po: s(p.autoPO || p.po), movedFrom: { pid: a.fromPid, po: s(keep.po), at: t, by: by, file: file } }, tie(keep, d, o.date)); ['jobId', 'projectId'].forEach(function(f){ if (keep[f] != null) mv[f] = pid; }); ['job', 'projName', 'jobName'].forEach(function(f){ if (s(keep[f])) mv[f] = s(p.name); });
    var c3 = {}; c3[keep.id] = mv; await saveInv(c3, 'Moved to ' + s(p.name) + ': ' + file); e.ref = s(keep.id); e.from = a.fromPid; e.to = pid; e.t = a.w + ' ' + money(a.amt); e.a = 'on ' + jobName(a.fromPid) + (a.k === 'twin' ? ' and here' : ''); e.b = 'on ' + s(p.name) + (a.k === 'twin' ? ', once' : ''); return e;
  }
  if (a.k === 'offsub') { var vs = {}; vs[x.id] = { status: 'void', archived: true, statusBeforeArchive: s(x.status), voidReason: a.why, archivedAt: t, archivedBy: by }; await saveInv(vs, a.why); e.ref = s(x.id); e.st = s(x.status); e.t = 'Sub invoice ' + money(amtOf(x)) + ' made from this paper'; e.a = 'counted'; e.b = 'taken out (' + a.why.toLowerCase() + ')'; return e; }
  if (a.k === 'newinv') {
    var f2 = Object.assign({}, r.read.fill, { inv: Object.assign({}, r.read.fill.inv, { payment: null }) }), S = await DU().invoice({ m: r.match, read: Object.assign({}, r.read, { fill: f2 }), card: D.createElement('div'), it: { ref: s(d.ref), name: file, type: s(d.type), docId: s(d.id) }, rec: d, p: p, docs: docs() });
    if (!S || !S.made) return null; e.ref = S.made; o.link = S.made; e.t = a.w; e.a = ''; e.b = money(a.to) + (a.st === 'draft' ? ' (draft)' : ''); return e;
  }
  return null;
}
function arr2(v){ return Array.isArray(v) ? v.slice() : []; }
/* P&L and the job page count signed change orders on top of the contract of a job whose contract has a log (CONTRACTAMT): one number on every screen */
function newMath(pid, d, what, amt){ var p = proj(pid); if (!p || arr(p.contractLog).length) return Promise.resolve(); return patchJob(pid, { contractLog: [{ id: rid('cl'), at: now(), by: me(), how: 'signed-co', src: { kind: 'doc', docId: s(d.id), file: nm(d), amount: amt }, was: { contract: contractOf(p) }, now: { contract: contractOf(p) } }] }, 'signed change order'); }
/* the job says "signed" (the same mark a hand-signed paper gets); the portal box of an import stays as it was set */
function signedMark(d, key, amt){ var P = W._gcPaperSigned, was = (docOf(d.id) || d).portalShare === true, z = isZip(d); try { if (P && P.mark) return Promise.resolve(P.mark(s(d.pid), key, { docId: s(d.id), file: nm(d), ref: s(d.ref), amount: amt, why: 'signed paper', again: true })).catch(warn).then(function(){ if (z && !was) return setDoc(d.id, function(q){ q.portalShare = false; }); }); } catch (e) { warn(e); } return Promise.resolve(); }
function slim(r){ if (!r) return null; var c = JSON.parse(JSON.stringify(r)); if (c.read) { delete c.read.schedule; if (c.read.fill) delete c.read.fill.billing; } if (c.match) { delete c.match.sideWhy; if (c.match.job) delete c.match.job.candidates; } return c; }
/* one read paper: plan → do → keep on the paper what was done, what was there, what is asked */
function settle(d, r, F, extra){
  BUSY++; tell(); var end = function(){ BUSY--; tell(); };
  var pr = setDoc(d.id, function(q){ q.truth = Object.assign({}, q.truth || {}, { pend: now(), r: slim(r) }); }).then(function(){ return line(async function(){
    await lists(); await ledger(); d = docOf(d.id) || d; var t0 = d.truth || {}, f = Object.assign({}, t0.F || {}, F || {}), o = plan(d, r, f), did = [];
    (extra || []).concat(o.act).forEach(function(a){ a.go = 1; });
    var L = (extra || []).concat(o.act); for (var i = 0; i < L.length; i++) { try { var e = await doAct(L[i], d, o, r); if (e) did.push(e); else if (!L[i].quiet) o.there.push('Could not save: ' + (L[i].w || L[i].k) + '. Press Check these papers again.'); } catch (x) { warn(x); o.there.push('Could not save: ' + (L[i].w || L[i].k)); } }
    if (o.older && CA()) { var p = proj(d.pid), k = 'doc:' + s(d.id); if (p && arr2(p.contractSkip).indexOf(k) < 0) await patchJob(d.pid, { contractSkip: arr2(p.contractSkip).concat([k]) }, 'an older signed contract'); }
    if (o.link && !did.some(function(e){ return e.ref === o.link; })) { var x = invs().filter(function(y){ return s(y.id) === o.link; })[0]; if (x && !arr(x.docLinks).some(function(y){ return s(y.docId) === s(d.id); }) && !(x.fromDoc && s(x.fromDoc.docId) === s(d.id))) { var c = {}; c[x.id] = tie(x, d, o.date); await saveInv(c, 'Paper: ' + nm(d)); } }
    var res = { did: did, ask: o.ask.map(function(q){ q.id = rid('q_'); return q; }), there: o.there, own: o.own };
    await setDoc(d.id, function(q){ var t = q.truth || {}; if (o.oneSide) q.signedOneSide = true; else if (q.signedOneSide) q.signedOneSide = false;
      q.truth = { v: 1, older: o.older === true, at: now(), by: me(), kind: o.kind || '', sig: o.sig || '', amount: o.amount || 0, date: o.date || '', own: o.own, did: arr(t.did).concat(did), ask: arr(t.ask).filter(function(y){ return y.done; }).concat(res.ask), there: o.there, F: f, r: res.ask.length ? slim(r) : null };
      if (o.link && /invoice|pay_app/.test(o.kind)) q.invId = o.link; });
    return res;
  }); }); pr.then(end, end); return pr;
}

/* the page was closed between reading a paper and putting its amount on the job: done now, from what was read */
var RES = 0;
function resume(){ if (RES || !W.__gcListsIn || !office()) return; var L = docs(); if (!L.length) return; RES = 1; later(function(){ RES = 0; }, 6e4);
  L.forEach(function(d){ var t = d.truth; if (!t || !t.pend || !t.r || gone(d) || HANDLED[s(d.id)] || !byMe(d) || Date.now() - (Date.parse(t.pend) || 0) < 18e4) return; HANDLED[s(d.id)] = 1; settle(d, t.r); }); }

/* ══ the hook in the reader (DOCFILL's run): an admin's or the office's own paper ══ */
/* only a paper put in since this went live, or one a person checks again: what was on the jobs before is never changed by itself */
function live(d){ return at(d) >= (+W.__GC_DOCTRUTH_SINCE__ || Date.parse(s((W.GCSignedRep || {}).SINCE) + 'Z') || Infinity); }
/* our own invoice or pay application: from an import. One posted from its job stays with the job's card (an executed one counts there too; everything else asks: use the amount, record the payment) */
function takes(o){ try { if (!o || !o.rec || !o.rec.id || !o.m || !o.m.job || !o.m.job.pid || !o.read || !MONEYK.test(s(o.m.kind)) || !office()) return false; var d = docOf(o.rec.id) || o.rec; if (!live(d) || (/^(invoice|pay_app)$/.test(s(o.m.kind)) && !isZip(d))) return false; var u = arr(crm().users).filter(function(x){ return low(x.name) === low(d.by) || low(x.email) === low(d.by); })[0]; if (!byMe(d) && !/admin|office|owner/i.test(s(u && u.role) + ' ' + s(u && u.payType))) return false;
  return plan(Object.assign({}, o.rec, d, { pid: s(o.m.job.pid) }), { match: o.m, read: o.read }).own; } catch (e) { warn(e); return false; } }
function run(o, orig){
  var d = Object.assign({}, o.rec, docOf(o.rec.id) || {}, { pid: s(o.m.job.pid) }); HANDLED[s(d.id)] = 1;
  return settle(d, { match: o.m, read: o.read }).then(function(res){
    var f = Object.assign({}, o.read.fill); ['contract', 'co', 'inv', 'start', 'end'].forEach(function(k){ if (!((k === 'start' || k === 'end') && !s((proj(d.pid) || {})[k + 'Date']))) delete f[k]; });
    var older = res.there.some(function(t){ return /^Older than/.test(t); }), h = D.createElement('div'); h.className = 'gcdf'; h.setAttribute('data-gctr-card', d.id);
    h.innerHTML = res.did.map(function(e){ return '<div class="gcdf-l">' + esc(say(e)) + '</div>'; }).join('') + res.there.map(function(t){ return '<div class="gcdf-l p">' + esc(t) + '</div>'; }).join('') + (res.ask.length ? '<div class="gcdf-l p">' + res.ask.length + ' question' + (res.ask.length === 1 ? '' : 's') + ' for you on ✅ Approvals</div>' : '');
    var row = o.card.querySelector('[data-gcpd-undo]'); row = row && row.parentNode; if (row && row.parentNode === o.card) o.card.insertBefore(h, row); else o.card.appendChild(h);
    var rest = !o.read.fill || o.m.audience === 'sub' || /^(invoice|pay_app|change_order)$/.test(s(o.m.kind)) || older || res.ask.length ? Promise.resolve(null) : orig(Object.assign({}, o, { _dt: 1, read: Object.assign({}, o.read, { fill: f }) }));
    return Promise.resolve(rest).then(function(S){ return { undo: function(){ return Promise.resolve(S && S.undo ? S.undo() : 0).then(function(){ return res.did.slice().reverse().reduce(function(pr, e){ return pr.then(function(){ return undo(d.id, e.id); }); }, Promise.resolve()); }).then(function(){ return res.did.length || 0; }); } }; });
  });
}
function say(e){ return e.t + (e.a ? ': ' + e.a + ' → ' + e.b : ' ' + e.b) + (e.undone ? ' (undone)' : ''); }

function later(f, ms){ return W.setTimeout.call(W, f, ms || 0); }

/* ══ one paper read again ══ */
function post(body){ return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { ok: false, off: true }; }); }
function read(d){ return post({ action: 'read', items: [{ ref: s(d.ref), name: nm(d), mime: s(d.type) }], pid: s(d.pid), sig: true }).then(function(j){ return (j && j.ok && j.items && j.items[0]) || { ok: false }; }); }
function bad(r){ return !r || !r.ok || (r.read && r.read.unread === 'busy'); }
async function pool(L, n, fn){ var i = 0; await Promise.all(Array.apply(null, { length: Math.min(n, L.length) }).map(async function(){ while (i < L.length) { var x = L[i++]; try { await fn(x); } catch (e) { warn(e); } } })); }

/* ══ the signed copy takes over what pointed at the unsigned one (called by the SIGNEDREP block); a sign request that is still open is closed ══ */
function relink(pairs){ return line(async function(){ await lists();
  for (var i = 0; i < pairs.length; i++) for (var j = 0; j < pairs[i].targets.length; j++) {
    var t = pairs[i].targets[j], g = pairs[i].signed, keep = [], tid = s(t.id), tr = s(t.ref), to = { ref: s(g.ref), name: nm(g), type: s(g.type) || 'application/pdf' };
    var swap = function(x){ var c = {}, hit = false; if (arr(x.files).some(function(f){ return tr && s(f.ref) === tr; })) { hit = true; c.files = arr(x.files).filter(function(f){ return s(f.ref) !== to.ref; }).map(function(f){ return s(f.ref) === tr ? Object.assign({}, f, to) : f; }); }
      if (arr(x.docLinks).some(function(f){ return s(f.docId) === tid; })) { hit = true; c.docLinks = arr(x.docLinks).filter(function(f){ return s(f.docId) !== s(g.id); }).map(function(f){ return s(f.docId) === tid ? Object.assign({}, f, { docId: s(g.id), ref: to.ref, file: to.name }) : f; }); }
      ['fileRef', 'docRef', 'signedDocRef'].forEach(function(k){ if (tr && s(x[k]) === tr) { hit = true; c[k] = to.ref; if (k === 'fileRef' && x.fileName != null) c.fileName = to.name; } }); if (s(x.docId) === tid) { hit = true; c.docId = s(g.id); } if (x.fromDoc && s(x.fromDoc.docId) === tid) { hit = true; c.fromDoc = Object.assign({}, x.fromDoc, { docId: s(g.id), ref: to.ref, file: to.name }); }
      if (!hit) return null; var w = {}; Object.keys(c).forEach(function(k){ w[k] = x[k] == null ? '' : x[k]; }); return { c: c, was: w }; };
    var ch = {}, V0 = V(); invs().forEach(function(x){ var y = swap(x); if (y) { ch[x.id] = y.c; keep.push({ k: 'inv', id: s(x.id), was: y.was }); } }); if (V0 && Object.keys(ch).length) await saveInv(ch, 'Signed copy: ' + nm(g));
    var cc = {}; arr(crm().changeOrders).forEach(function(x){ var y = swap(x); if (y) { cc[s(x.id)] = y.c; keep.push({ k: 'co', id: s(x.id), was: y.was }); } }); if (Object.keys(cc).length) coPut(cc);
    var p = proj(t.pid), pw = {}; if (p) { var f = p.contractFrom; if (f && s(f.docId) === tid) pw.contractFrom = Object.assign({}, f, { docId: s(g.id), file: nm(g) }); if (tr && s(p.contractSignedDoc) === tr) pw.contractSignedDoc = to.ref; if (arr(p.subAgreements).some(function(a){ return s(a.docId) === tid; })) pw.subAgreements = arr(p.subAgreements).map(function(a){ return s(a.docId) === tid ? Object.assign({}, a, { docId: s(g.id), docRef: to.ref }) : a; });
      var pk = Object.keys(pw); if (pk.length) { var w2 = {}; pk.forEach(function(k){ w2[k] = p[k]; }); keep.push({ k: 'job', id: s(p.id), was: w2 }); await patchJob(p.id, pw, 'Signed copy: ' + nm(g)); } }
    if (keep.length || (s(t.invId) && !s(g.invId))) { if (keep.length) await setDoc(tid, function(q){ q.signedLinks = keep; }); if (s(t.invId) && !s(g.invId)) await setDoc(g.id, function(q){ q.invId = s(t.invId); }); }
    try { var rq = arr(W._gcAuto5 && W._gcAuto5.requests ? W._gcAuto5.requests() : []).filter(function(r){ return r.status === 'pending' && tr && s(r.docRef) === tr && s(r.pid || r.projectId) === s(t.pid); }); for (var n = 0; n < rq.length; n++) { var rk = rq[n].kind === 'contract' || rq[n].kind === 'estimate' ? 'contract' : rq[n].kind === 'change_order' ? 'co:' + s(rq[n].refId) : 'doc:' + s(rq[n].refId); await W.fetch('/.netlify/functions/portal-sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'paper-signed', projectId: s(t.pid), key: rk, docId: s(g.id), docRef: to.ref, docName: nm(g) }) }); rq[n].status = 'signed'; } } catch (e) { warn(e); }
  }
  tell();
}); }
function coPut(m){ var fn = function(l){ return (Array.isArray(l) ? l : []).map(function(c){ return c && m[s(c.id)] ? Object.assign({}, c, m[s(c.id)], { updatedAt: now() }) : c; }); }; if (typeof W._gcSetCOs === 'function') W._gcSetCOs(fn); try { if (Array.isArray(crm().changeOrders)) crm().changeOrders = fn(crm().changeOrders); } catch (e) {} }
/* ↩ Restore of the unsigned copy: what pointed at it points at it again */
function unlink(id){ return line(async function(){ var d = docOf(id); if (!d || !arr(d.signedLinks).length) return; var ch = {}, cc = {}; for (var i = 0; i < d.signedLinks.length; i++) { var x = d.signedLinks[i]; if (x.k === 'inv') ch[x.id] = Object.assign({}, x.was); else if (x.k === 'co') cc[x.id] = x.was; else await patchJob(x.id, x.was, 'Restored: ' + nm(d)); }
  if (Object.keys(ch).length && V()) await saveInv(ch, 'Restored: ' + nm(d)); if (Object.keys(cc).length) coPut(cc); await setDoc(id, function(q){ q.signedLinks = []; }); }); }

/* ══ answers and Undo ══ */
function answer(docId, qid, yes){
  var d = docOf(docId), t = d && d.truth, q = t && arr(t.ask).filter(function(x){ return x.id === qid; })[0]; if (!q || q.done || !office()) return Promise.resolve();
  var mark = function(){ return setDoc(docId, function(y){ y.truth.ask = arr(y.truth.ask).map(function(x){ return x.id === qid ? Object.assign({}, x, { done: { yes: !!yes, at: now(), by: me() } }) : x; }); }); };
  if (q.open && yes) { openDoc(d); return Promise.resolve(); }
  var F = {}; F[q.k] = yes ? 'yes' : 'no'; if (q.k === 'same' && yes) F.same = q.val;
  return mark().then(function(){
    if (q.k === 'pay') return yes && DU().recordPay ? DU().recordPay(s(docOf(docId).invId), q.pay, nm(d), { docId: docId, ref: s(d.ref) }) : null;
    if (q.k === 'job' && yes) return setDoc(docId, function(y){ y.movedFrom = { pid: s(y.pid), at: now(), by: me() }; y.pid = q.to; }).then(function(){ return settle(docOf(docId), t.r, { job: 'yes' }); });
    if (!yes && q.k === 'contract') { var p = proj(d.pid), k = 'doc:' + docId; return patchJob(d.pid, { contractSkip: arr2(p && p.contractSkip).concat([k]) }, 'the contract stays'); }
    if (!yes && /^(co|inv|look|move|sign)$/.test(q.k)) return setDoc(docId, function(y){ y.truth.F = Object.assign({}, y.truth.F || {}, F); });
    return settle(docOf(docId), t.r, F);
  }).then(function(){ tell(); fresh(); });
}
function openDoc(d){ try { if (W._gcOpenRef) W._gcOpenRef(s(d.ref), nm(d)); } catch (e) { warn(e); } }
function mayUndo(e){ return office() && !e.undone && (e.k !== 'contract' || admin()); }
function undo(docId, eid){ return line(async function(){
  var d = docOf(docId), e = d && d.truth && arr(d.truth.did).filter(function(x){ return x.id === eid; })[0]; if (!e || e.undone || !mayUndo(e)) return false;
  var ok = false, why = '', p = proj(e.pid), t = now(), by = me(), v = V(), x = invs().filter(function(y){ return s(y.id) === s(e.ref); })[0];
  if (e.k === 'contract') { var g = arr(p && p.contractLog).filter(function(y){ return !y.undone && !/^(undo|kept)$/.test(s(y.how)); }).slice(-1)[0]; if (p && same(contractOf(p), e.to)) { if (g && (s(g.id) === s(e.log) || (g.src && s(g.src.docId) === s(docId)))) ok = await CA().undo(e.pid); else ok = await patchJob(e.pid, { contract: e.from, contractSkip: arr2(p.contractSkip).concat(['doc:' + docId]) }, 'Undo: ' + nm(d)); } else why = 'The contract was changed after this. Nothing was undone.'; }
  else if (e.k === 'field') { if (p && s(p[e.f]).slice(0, 10) === s(e.to)) { var pt = {}; pt[e.f] = e.from; ok = await patchJob(e.pid, pt, 'Undo: ' + nm(d)); } else why = 'The date was changed after this.'; }
  else if (e.k === 'co' || e.k === 'newco') { var fn = function(l){ return (Array.isArray(l) ? l : []).map(function(c){ if (!c || s(c.id) !== s(e.ref)) return c; if (e.k === 'newco') return Object.assign({}, c, { status: 'void', archived: true, voidReason: 'Undone', undoneAt: t, undoneBy: by, updatedAt: t }); var w = arr(c.amtWas).slice(-1)[0] || {}, y = Object.assign({}, c, { amt: w.amt != null ? w.amt : e.from, status: s(w.status) || e.st || 'pending', customerSigned: w.customerSigned === true, signedVia: '', signedAt: '', approvedAt: '', updatedAt: t, updatedBy: by }); if (c.amount != null) y.amount = y.amt; return y; }); }; W._gcSetCOs(fn); try { crm().changeOrders = fn(crm().changeOrders); } catch (z) {} ok = true;
    if (p && p.paperSigned && p.paperSigned['co:' + e.ref]) { var ps = Object.assign({}, p.paperSigned); ps['co:' + e.ref] = Object.assign({}, ps['co:' + e.ref], { undone: { at: t, by: by } }); await patchJob(e.pid, { paperSigned: ps }, 'Undo: ' + nm(d)); } await setDoc(docId, function(q){ q.customerSigned = false; }); }
  else if (e.k === 'inv') { if (x && same(amtOf(x), e.to) && !hasMoney(x)) { var c = {}; c[x.id] = Object.assign({ amtFrom: '' }, e.wasRec || {}, { amt: e.from }); if (x.amount != null) c[x.id].amount = e.from; if (x.openBalance != null) c[x.id].openBalance = e.from; await saveInv(c, 'Undo: ' + nm(d)); ok = true; } else why = 'The invoice was changed or paid after this.'; }
  else if (e.k === 'newinv') { await setDoc(docId, function(q){ q.invId = ''; }); var r = x && v ? await v.voidIt(e.ref, 'Undone (read from a paper)', '', 0) : null; ok = !!(r && r.ok); why = r && r.why || ''; }
  else if (e.k === 'sub') { var ar = arr(p && p.subAgreements).filter(function(z){ return s(z.id) === s(e.ref); })[0]; if (ar && same(ar.amount, e.to)) ok = await patchJob(e.pid, { subAgreements: arr(p.subAgreements).map(function(z){ return z !== ar ? z : Object.assign({}, z, e.wasRec || { deleted: true, status: 'void' }, { updatedAt: t, updatedBy: by }); }) }, 'Undo: ' + nm(d)); else why = 'The agreement was changed after this.'; }
  else if (e.k === 'offsub') { var y = arr(crm().invoices).filter(function(z){ return s(z.id) === s(e.ref); })[0]; if (y) { var b = {}; b[y.id] = { status: e.st || 'pending_pm', archived: false, archivedAt: '', updatedAt: v.after(y) }; await v.save(b, null, 'Undo'); ok = true; } }
  else if (e.k === 'move' || e.k === 'twin') { if (x && s(x.pid) === s(e.to)) { var bk = {}, o = proj(e.from); bk[x.id] = { pid: s(e.from), po: s(x.movedFrom && x.movedFrom.po) }; ['jobId', 'projectId'].forEach(function(f){ if (x[f] != null) bk[x.id][f] = s(e.from); }); ['job', 'projName', 'jobName'].forEach(function(f){ if (s(x[f])) bk[x.id][f] = s(o && o.name); }); await saveInv(bk, 'Undo: ' + nm(d)); if (e.voided && v) await v.back(e.voided); ok = true; } else why = 'The invoice is on another job now.'; }
  if (ok) await setDoc(docId, function(q){ q.truth.did = arr(q.truth.did).map(function(z){ return z.id === eid ? Object.assign({}, z, { undone: { at: t, by: by } }) : z; }); if (e.k === 'contract') q.truth.back = 1; });
  else toast(why || 'It could not be undone. Open the job and check it.');
  tell(); return ok;
}); }
function toast(t){ var v = V(); if (v && v.toast) v.toast(t); }

/* ══ what a person sees ══ */
function css(){
  if (D.getElementById('gctr-css')) return; var t = D.createElement('style'); t.id = 'gctr-css';
  t.textContent = '.gctr{margin:10px 0;color:#1c2733;font:14px/1.5 Inter,-apple-system,Arial,sans-serif}.gctr h4{margin:14px 0 4px;font-size:14px;font-weight:700;color:#1c2733}.gctr .top{font-size:15px;font-weight:700}.gctr .l{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:8px 0;border-top:1px solid #ece7dc}.gctr .l>div{flex:1 1 260px;min-width:0;overflow-wrap:anywhere}.gctr small{display:block;color:#5b6672;font-size:12px}.gctr .o{color:#5b6672;text-decoration:line-through}.gctr .u .n{text-decoration:line-through;color:#5b6672}'
   + '.gctr button{min-height:40px;border:1px solid #c9c2b2;border-radius:8px;background:#fff;color:#1c2733;font:600 13px Inter,-apple-system,Arial,sans-serif;padding:0 14px;cursor:pointer}.gctr button.y{background:#166534;border-color:#166534;color:#fff}.gctr button:disabled{opacity:.55;cursor:default}.gctr button:focus-visible{outline:3px solid #f0b429;outline-offset:1px}.gctr details{margin-top:8px}.gctr summary{cursor:pointer;color:#5b6672;min-height:32px}'
   + '#gctr-ov{position:fixed;inset:0;z-index:2147481000;background:rgba(28,39,51,.38);display:flex;justify-content:center;align-items:flex-start;padding:4vh 12px;box-sizing:border-box}#gctr-ov .b{background:#fff;border-radius:14px;max-width:720px;width:100%;max-height:92vh;overflow:auto;padding:18px 20px;box-sizing:border-box}#gctr-ov .h{display:flex;gap:10px;align-items:center}#gctr-ov .h b{flex:1;font:700 18px Inter,Arial,sans-serif;color:#1c2733}#gctr-job{border:1px solid #e2dccd;border-radius:12px;background:#fff;padding:4px 14px 8px;margin:8px 0}';
  D.head.appendChild(t);
}
function ofBatch(b){ return docs().filter(function(d){ return isZip(d) && s(d.zipBatch) === s(b) && d.deleted !== true; }); }
function open1(d){ return arr(d.truth && d.truth.ask).filter(function(q){ return !q.done; }); }
function didRow(d, e, noJob){ return '<div class="l' + (e.undone ? ' u' : '') + '" data-gctr-did="' + esc(e.id) + '"><div>' + (noJob ? '' : esc(jobName(e.pid)) + ': ') + '<span class="n">' + esc(e.t) + ' ' + (e.a ? '<span class="o">' + esc(e.a) + '</span> → ' : '') + '<b>' + esc(e.b) + '</b></span><small>' + esc(nm(d)) + ' · ' + esc(s(e.by)) + ' · ' + esc(day(e.at)) + (e.undone ? ' · undone by ' + esc(s(e.undone.by)) : '') + '</small></div>' + (mayUndo(e) ? '<button type="button" data-gctr-undo="' + esc(d.id) + '|' + esc(e.id) + '">Undo</button>' : '') + '</div>'; }
function askRow(d, q){ return '<div class="l" data-gctr-ask="' + esc(q.id) + '"><div>' + esc(q.text) + '</div><span>' + (q.open || q.open2 || !s(d.ref) ? '' : '<button type="button" data-gctr-see="' + esc(d.id) + '">See the paper</button> ') + '<button type="button" class="y" data-gctr-a="' + esc(d.id) + '|' + esc(q.id) + '|y">' + esc(q.yes) + '</button> <button type="button" data-gctr-a="' + esc(d.id) + '|' + esc(q.id) + '|n">' + esc(q.no) + '</button></span></div>'; }
function plural(n, a, b){ return n + ' ' + (n === 1 ? a : b); }
function twins(L){ var ids = {}; L.forEach(function(d){ ids[s(d.id)] = d; }); return docs().filter(function(d){ return d.docArchived === true && d.deleted !== true && s(d.signedReplacedBy) && (ids[s(d.signedReplacedBy)] || ids[s(d.id)]); }); }
function toRead(d){ return /^sb:crm-files\//.test(s(d.ref)) && (!d.docRead || s(d.docRead.state) === 'reading') && d.docArchived !== true; }
function sumHtml(L){
  var did = [], ask = [], there = [], un = [], wait = 0, rd = 0, pn = 0, tw = twins(L); L.forEach(function(d){ if (!s(d.pid)) return; if (toRead(d) && !d.truth) { wait++; return; } rd++; arr(d.truth && d.truth.did).forEach(function(e){ did.push([d, e]); }); if (d.truth && d.truth.pend) pn++; open1(d).forEach(function(q){ ask.push([d, q]); }); arr2(d.truth && d.truth.there).forEach(function(t){ there.push([d, t]); }); if (d.docRead && s(d.docRead.state) === 'ask' && d.docArchived !== true) un.push(d); });
  var made = did.filter(function(x){ return /^new/.test(x[1].k); }), chg = did.filter(function(x){ return !/^new/.test(x[1].k); }), nq = ask.length + un.length;
  var h = '<div class="top" data-gctr-top role="status">' + (wait ? 'Reading the papers: ' + rd + ' of ' + (rd + wait) + '. You can keep working.' : BUSY || pn ? 'Putting the amounts on the jobs. You can keep working.' : plural(rd, 'paper', 'papers') + ' read · ' + chg.length + ' updated · ' + made.length + ' new · ' + plural(tw.length, 'unsigned copy', 'unsigned copies') + ' replaced · ' + nq + (nq === 1 ? ' question' : ' questions')) + '</div>';
  if (nq) h += '<h4>Needs you (' + nq + ')</h4>' + ask.map(function(x){ return askRow(x[0], x[1]); }).join('') + un.map(function(d){ return '<div class="l"><div>' + esc(nm(d)) + ' on ' + esc(jobName(d.pid)) + ': ' + 'it is not clear whose bill it is.' + ' Answer it on the job.</div><button type="button" data-gctr-job="' + esc(d.pid) + '">Open the job</button></div>'; }).join('');
  if (chg.length) h += '<h4>Updated (' + chg.length + ')</h4>' + chg.map(function(x){ return didRow(x[0], x[1]); }).join('');
  if (made.length) h += '<h4>New (' + made.length + ')</h4>' + made.map(function(x){ return didRow(x[0], x[1]); }).join('');
  if (tw.length) h += '<h4>Unsigned copies replaced by the signed one (' + tw.length + ')</h4>' + tw.map(function(d){ var g = docOf(d.signedReplacedBy); return '<div class="l"><div>' + esc(nm(d)) + '<small>now ' + esc(g ? nm(g) : 'the signed copy') + '</small></div><button type="button" data-gctr-back="' + esc(d.id) + '">Undo</button></div>'; }).join('');
  if (there.length) h += '<details><summary>Already there or left as it was (' + there.length + ')</summary>' + there.map(function(x){ return '<div class="l"><div>' + esc(jobName(x[0].pid)) + ': ' + esc(x[1]) + '<small>' + esc(nm(x[0])) + '</small></div></div>'; }).join('') + '</details>';
  return h;
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-gctr-a],[data-gctr-undo],[data-gctr-see],[data-gctr-x],[data-gctr-go],[data-gctr-back],[data-gctr-job],[data-gctr-again]') : null; if (!b) return; var a;
  if ((a = b.getAttribute('data-gctr-see'))) { var d = docOf(a); if (d) openDoc(d); return; }
  if ((a = b.getAttribute('data-gctr-a'))) { a = a.split('|'); var bs = b.parentNode.querySelectorAll('button'); [].forEach.call(bs, function(x){ x.disabled = true; }); answer(a[0], a[1], a[2] === 'y').then(function(){ [].forEach.call(bs, function(x){ x.disabled = false; }); }); return; }
  if ((a = b.getAttribute('data-gctr-undo'))) { a = a.split('|'); b.disabled = true; undo(a[0], a[1]).then(function(){ b.disabled = false; }); return; }
  if ((a = b.getAttribute('data-gctr-back'))) { b.disabled = true; Promise.resolve(W._gcSignedRep && W._gcSignedRep.restore(a)).then(tell); return; }
  if ((a = b.getAttribute('data-gctr-job'))) { closeOv(); if (W._navToJob) W._navToJob(a); return; }
  if ((a = b.getAttribute('data-gctr-again'))) { openAgain(a.charAt(0) === 'j' ? { pid: a.slice(2) } : { bid: a.slice(2) }); return; }
  if (b.hasAttribute('data-gctr-go')) { b.disabled = true; applyAgain(); return; }
  closeOv();
});
/* the import sheet shows it live; ✅ Approvals opens it; the job page lists what its papers changed */
var OV = '', TT = 0, DONE = [];
function into(){ css(); paint(); }
function paint(){
  resume();
  D.querySelectorAll('#gczi-ov [data-gctr-sum]').forEach(function(h){ css(); put(h, sumHtml(ofBatch(h.getAttribute('data-gctr-sum')))); });
  var o = D.querySelector('#gctr-ov [data-gctr-sum]'); if (o && OV) put(o, sumHtml(OV.slice(0, 4) === 'job:' ? docs().filter(function(d){ return s(d.pid) === OV.slice(4) && d.truth && !gone(d); }) : ofBatch(OV)));
  if (o && o.hasAttribute('data-gctr-done')) put(o, '<p><b>Done.</b></p>' + sumHtml(docs().filter(function(d){ return DONE.indexOf(s(d.id)) >= 0; })));
  var j = D.getElementById('gctr-job'); if (j) job(j.getAttribute('data-pid'));
}
function put(el, h){ if (el.__h === h) return; var op = el.querySelector('details[open]'); el.__h = h; el.innerHTML = h; var x = op && el.querySelector('details'); if (x) x.open = true; }
function tell(){ VER++; if (TT) return; TT = later(function(){ TT = 0; try { paint(); } catch (e) { warn(e); } }, 120); }
function closeOv(){ var o = D.getElementById('gctr-ov'); if (o) o.remove(); OV = ''; if (!AG || !AG.run) AG = null; }
function sheet(title){ css(); closeOv(); var o = D.createElement('div'); o.id = 'gctr-ov'; o.setAttribute('data-gc-keep', '1'); o.innerHTML = '<div class="b" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="h"><b>' + esc(title) + '</b><span class="gctr" style="margin:0"><button type="button" data-gctr-x="1">Close</button></span></div><div class="gctr" data-gctr-sum="1"></div></div>'; D.body.appendChild(o); return o.querySelector('[data-gctr-sum]'); }
function openAsk(bid){ if (!office()) return; sheet('Questions about signed papers'); OV = bid; paint(); }
function job(pid){
  try {
    var cur = D.getElementById('gctr-job'), a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'), L = [];
    if (pid && a && a.parentNode && seesMoney()) docs().forEach(function(d){ if (s(d.pid) === s(pid) && d.truth && !gone(d)) arr(d.truth.did).forEach(function(e){ if (Date.now() - (Date.parse(s(e.at)) || 0) < 30 * DAY) L.push([d, e]); }); });
    if (!L.length) { if (cur) cur.remove(); return; }
    css(); L.sort(function(x, y){ return s(y[1].at).localeCompare(s(x[1].at)); }); if (!cur) { cur = D.createElement('div'); cur.id = 'gctr-job'; cur.className = 'gctr'; cur.setAttribute('data-gc-keep', '1'); cur.setAttribute('data-gcnav-ignore', '1'); }
    if (cur.getAttribute('data-pid') !== s(pid)) cur.__h = ''; cur.setAttribute('data-pid', s(pid)); put(cur, '<details' + (cur.__h || Date.now() - (Date.parse(s(L[0][1].at)) || 0) > DAY ? '' : ' open') + '><summary>From signed papers and our invoices (' + L.length + ')</summary>' + L.slice(0, 12).map(function(x){ return didRow(x[0], x[1], true); }).join('') + '</details>');
    if (cur.parentNode !== a.parentNode) a.parentNode.insertBefore(cur, a.nextSibling);
  } catch (e) { warn(e); }
}
/* ✅ Approvals: one card per import */
var CD = { v: -1, n: -1, l: [] };
function cards(){ if (!office()) return []; var L = docs(); if (CD.v === VER && CD.a === L) return CD.l; var by = {}; L.forEach(function(d){ if (gone(d) || d.docArchived === true || !d.truth) return; var n = open1(d).length; if (!n) return; var k = isZip(d) && s(d.zipBatch) || 'job:' + s(d.pid); var b = by[k] = by[k] || { id: 'ziptruth_' + k, bid: k, n: 0, at: s(d.uploadedAt), by: s(d.by), f: [] }; b.n += n; b.f.push(nm(d)); }); CD = { v: VER, a: L, l: Object.keys(by).map(function(k){ return by[k]; }) }; return CD.l; }
function title(b){ return '📄 ' + plural(b.n, 'question', 'questions') + ' about signed papers' + (/^job:/.test(b.bid) ? ' on ' + jobName(b.bid.slice(4)) : ' from a ZIP'); }
function rows(){ return cards().map(function(b){ return { key: 'ziptruth:' + b.bid, id: b.id, src: 'ziptruth', group: 'zipimp', kind: 'zip_papers', kindL: 'Papers from a ZIP', icon: '📄', title: title(b), pid: '', job: 'Put in by ' + b.by + ' · ' + b.f.slice(0, 3).join(', '), pm: '', step: 'admin', waits: 'Admins or the office', since: Date.parse(b.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: 'the paper is not clear', approve: { l: 'Answer', f: function(){ openAsk(b.bid); } }, open: null, doc: null, edit: null, drop: 'td:' + b.id }; }); }
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(rows);
function fresh(){ try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} }

/* ══ "Check these papers again" (the office and admins; per job or per import): what it will change first, then one press ══ */
var AG = null;
/* a payroll week (or another dated paper) the import had put away as an "older version" of another week: it comes back */
function weeks(o){ var S2 = W.GCDocSuper, SR = W.GCSignedRep; if (!S2 || !S2.otherPeriod || !SR || !SR.ident) return []; var A = docs(); return A.filter(function(d){ return d.docArchived === true && !gone(d) && !s(d.signedReplacedBy) && s(d.supersededByName) && !s(d.restoredAt) && (o.pid ? s(d.pid) === s(o.pid) : s(d.zipBatch) === s(o.bid)) && S2.otherPeriod(nm(d), s(d.supersededByName)) && !A.some(function(x){ return x !== d && s(x.pid) === s(d.pid) && !gone(x) && SR.isSigned(x) && SR.ident(nm(x)).key === SR.ident(nm(d)).key; }); }); }
function scope(o){ return docs().filter(function(d){ return !gone(d) && d.docArchived !== true && s(d.pid) && proj(d.pid) && (o.pid ? s(d.pid) === s(o.pid) : s(d.zipBatch) === s(o.bid)); }); }
/* the papers that can hold an amount and were not checked by these rules yet */
function oldOnes(o){ return scope(o).filter(function(d){ return /^sb:crm-files\//.test(s(d.ref)) && at(d) >= SINCE && !(d.truth && d.truth.v) && !(DU().known && DU().known(d) && !s(d.invId)) && /\.(pdf|jpe?g|png|webp)$/i.test(nm(d)) && (MONEYK.test(s(d.docKind)) || !s(d.docKind) || (s(d.docKind) === 'other' && /contract|change|agreement|\bco\b|invoice|pay\s*app|proposal/i.test(nm(d).replace(/_/g, ' ')))) && !(d.subOnly && /payroll|lien|waiver/i.test(nm(d))) && !/payroll|\bcoi\b|insurance|w-?9\b|photo|schedule|permit|plans?\b/i.test(nm(d).replace(/_/g, ' ')); }).sort(function(a, b){ return at(b) - at(a); }).slice(0, 200); }
/* a sub bill the older reader made from our own paper, without an amount, or twice */
function leftovers(d, r){
  var out = [], m = r.match || {}, all = arr(crm().invoices || crm().invs).filter(function(x){ return isSub(x) && !off(x); });
  all.filter(function(x){ return s(x.source) === 'post-job-files' && s(x.fileRef) === s(d.ref) && s(x.pid) === s(d.pid) && !hasMoney(x) && !/approv|paid/.test(low(x.status)); }).forEach(function(x){
    var ours = m.audience === 'customer' && /^(invoice|pay_app)$/.test(s(m.kind)), tw = all.filter(function(y){ return y !== x && noOf(x) && noEq(noOf(y), noOf(x)) && same(amtOf(y), amtOf(x)) && (s(y.subId) === s(x.subId) || low(y.sub || y.vendor) === low(x.sub || x.vendor)); })[0];
    if (ours) out.push({ k: 'offsub', id: s(x.id), why: 'It is our own invoice' }); else if (!(amtOf(x) > 0)) out.push({ k: 'offsub', id: s(x.id), why: 'No amount' }); else if (tw && !(tw.source === 'post-job-files' && s(tw.id) > s(x.id))) out.push({ k: 'offsub', id: s(x.id), why: 'Counted twice' }); });
  return out;
}
function sayAct(a, d){ return jobName(d.pid) + ': ' + (a.k === 'contract' ? 'contract ' + (a.from > 0 ? money(a.from) : 'empty') + ' → ' + money(a.to) : a.k === 'co' ? a.w + ' ' + money(a.from) + ' ' + low(a.st) + ' → ' + money(a.to) + ' signed' : a.k === 'newco' ? 'new change order ' + a.num + ' ' + money(a.to) + ' (signed)' : a.k === 'sub' ? a.w + ': ' + (a.from > 0 ? money(a.from) + ' → ' : '') + money(a.to) : a.k === 'sent' ? a.w + ' ' + money(a.to) + ': draft → issued' : a.k === 'inv' ? a.w + ' ' + money(a.from) + ' → ' + money(a.to) : a.k === 'move' ? a.w + ' ' + money(a.amt) + ' moves here from ' + jobName(a.fromPid) : a.k === 'twin' ? a.w + ' ' + money(a.amt) + ' is also on ' + jobName(a.fromPid) + ': one is kept, on this job' : a.k === 'offsub' ? 'a sub invoice made from this paper is taken out (' + a.why.toLowerCase() + ')' : 'new ' + a.w + ' ' + money(a.to)); }
var rank = function(x){ var k = s(x.r.match && x.r.match.kind); return BASE.test(k) ? 0 : k === 'change_order' ? 1 : 2; };
function inOrder(L){ return L.sort(function(a, b){ return rank(a) - rank(b) || (rank(a) === 0 ? s(b.r.read.paperDate).localeCompare(s(a.r.read.paperDate)) : nm(a.d).localeCompare(nm(b.d), undefined, { numeric: true })); }); }
function batches(){ var by = {}; docs().forEach(function(d){ if (!isZip(d) || gone(d) || !s(d.zipBatch) || at(d) < SINCE) return; var b = by[s(d.zipBatch)] = by[s(d.zipBatch)] || { id: s(d.zipBatch), n: 0, at: s(d.uploadedAt), by: s(d.by), j: {} }; b.n++; b.j[jobName(d.pid)] = 1; }); return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return b.at.localeCompare(a.at); }); }
function openList(){ if (!office()) return; var B = batches(), el = sheet('Check papers again'); el.innerHTML = B.length ? '<p>Pick an import. You see first what will change.</p>' + B.slice(0, 40).map(function(b){ return '<div class="l"><div>' + esc(day(b.at)) + ' · ' + plural(b.n, 'paper', 'papers') + '<small>' + esc(b.by) + ' · ' + esc(Object.keys(b.j).slice(0, 4).join(', ')) + '</small></div><button type="button" data-gctr-again="b:' + esc(b.id) + '">Check these papers again</button></div>'; }).join('') : '<p>There is no import yet.</p>'; }
async function openAgain(o){
  if (!office() || !o || !(o.pid || o.bid)) return; var L = oldOnes(o), el = sheet('Check these papers again'), SR = W._gcSignedRep; AG = { L: [], run: false, o: o, tw: [], no: [], wk: weeks(o) }; var my = AG, bad1 = [], n = 0;
  var say1 = function(){ if (my === AG) el.innerHTML = '<p role="status">Reading ' + n + ' of ' + L.length + ' papers. Nothing is changed yet.</p>'; }; say1(); await lists(); await ledger();
  if (SR && SR.look) { var ids = {}; scope(o).forEach(function(d){ ids[s(d.id)] = 1; }); try { var lk = await SR.look(ids); my.tw = lk.pairs; my.no = lk.broken; } catch (e) { warn(e); } }
  var outs = {}; my.tw.forEach(function(x){ x.targets.forEach(function(t){ outs[s(t.id)] = 1; }); });
  await pool(L.filter(function(d){ if (!outs[s(d.id)]) return true; n++; return false; }), 3, async function(d){ if (my !== AG) return; var r = await read(d); n++; say1(); if (bad(r)) { bad1.push(nm(d)); return; } if (r.match) { r.match.needsSign = false; r.match.dest = { job: true }; } my.L.push({ d: d, r: r }); });
  if (my !== AG) return; PRE = [];
  inOrder(my.L).forEach(function(x){ var p = plan(x.d, x.r), y = leftovers(x.d, x.r); x.x = y; x.act = y.concat(p.act.filter(function(a){ return !a.quiet && !a.done; })); x.ask = p.ask; if (p.kind === 'contract' && p.sig === 'yes' && p.amount > 0) PRE.push({ pid: s(x.d.pid), docId: s(x.d.id), amount: p.amount, date: p.date, file: nm(x.d) }); }); PRE = [];
  var ch = my.L.filter(function(x){ return x.act.length; }), qs = my.L.filter(function(x){ return x.ask.length && !x.act.length; }), na = ch.reduce(function(t, x){ return t + x.act.length; }, 0), nt = my.tw.reduce(function(t, x){ return t + x.targets.length; }, 0);
  el.innerHTML = '<div class="top" data-gctr-pre>' + plural(nt, 'unsigned copy', 'unsigned copies') + ' replaced · ' + plural(na, 'amount', 'amounts') + ' put right · ' + (my.wk.length ? plural(my.wk.length, 'paper', 'papers') + ' of another week back · ' : '') + plural(qs.length, 'question', 'questions') + (bad1.length ? ' · ' + bad1.length + ' could not be read' : '') + '</div>'
    + (ch.length ? '<h4>This will be changed</h4>' + ch.map(function(x){ return '<div class="l" data-gctr-pv><div>' + x.act.map(function(a){ return esc(sayAct(a, x.d)); }).join('<br>') + '<small>' + esc(nm(x.d)) + '</small></div></div>'; }).join('') : '')
    + (nt ? '<h4>These unsigned copies go to the archive</h4>' + my.tw.map(function(x){ return '<div class="l" data-gctr-tw><div>' + x.targets.map(function(t){ return esc(nm(t)); }).join('<br>') + '<small>signed copy: ' + esc(nm(x.signed)) + '</small></div></div>'; }).join('') : '')
    + (my.wk.length ? '<h4>These were put away as an older version, but are another week: they come back</h4>' + my.wk.map(function(d){ return '<div class="l" data-gctr-wk><div>' + esc(nm(d)) + '</div></div>'; }).join('') : '')
    + (qs.length ? '<h4>This will be asked</h4>' + qs.map(function(x){ return '<div class="l"><div>' + x.ask.map(function(q){ return esc(q.text); }).join('<br>') + '</div></div>'; }).join('') : '')
    + (my.no.length ? '<h4>The signed file does not open: nothing is touched</h4>' + my.no.map(function(d){ return '<div class="l"><div>' + esc(nm(d)) + '</div></div>'; }).join('') : '')
    + (bad1.length ? '<h4>Could not be read just now</h4><div class="l"><div>' + bad1.map(esc).join('<br>') + '</div></div>' : '')
    + (!ch.length && !qs.length && !nt && !my.wk.length ? '<p>Everything on these papers is already right.</p>' : '') + '<div class="l" style="border:0"><button type="button" class="y" data-gctr-go="1">' + (ch.length || qs.length || nt || my.wk.length ? 'Do it' : 'Done') + '</button><div><small>Every new amount and every copy put away has an Undo.' + (my.wk.length ? ' Papers of another week just come back on the job.' : '') + ' Nothing is sent to anyone.</small></div></div>';
}
async function applyAgain(){
  var A = AG; if (!A || A.run) return; A.run = true; var el = D.querySelector('#gctr-ov [data-gctr-sum]'), n = 0, L = inOrder(A.L.slice()), ids = {};
  for (var i = 0; i < L.length; i++) { var x = L[i]; if (el && el.isConnected) el.innerHTML = '<p role="status">Putting right ' + (++n) + ' of ' + L.length + '</p>';
    try { if (!x.d.docRead && !x.x.length && DU().intake && !plan(x.d, x.r).own) await DU().intake(x.d, { again: true, preRead: x.r }); else await settle(x.d, x.r, null, x.x); } catch (e) { warn(e); } }
  for (var w = 0; w < A.wk.length; w++) await setDoc(A.wk[w].id, function(q){ Object.assign(q, W.GCDocSuper.restore(q, { at: now(), by: me() })); });
  A.tw.forEach(function(x){ ids[s(x.signed.id)] = 1; }); if (A.tw.length && W._gcSignedRep.go) await W._gcSignedRep.go(ids);
  A.run = false; await Q; if (el && el.isConnected) { DONE = L.map(function(x){ return s(x.d.id); }).concat(A.tw.map(function(x){ return s(x.signed.id); })); el.setAttribute('data-gctr-done', '1'); paint(); } fresh(); tell();
}
/* the job's Files & Docs tab: the button for this job */
function again(pid){ return office() && pid && docs().some(function(d){ return s(d.pid) === s(pid) && !gone(d) && d.docArchived !== true; }) ? '<div class="gctr" style="margin:4px 0"><button type="button" data-gctr-again="j:' + esc(pid) + '">Check these papers again</button></div>' : ''; }
function hub(panel){
  try { if (!panel || !office() || panel.querySelector('#gc-doctruth-hub')) return; var z = panel.querySelector('#gc-zipimp-hub'); if (!z) return;
    var it = D.createElement('div'); it.id = 'gc-doctruth-hub'; it.className = 'gc-hub-item'; it.setAttribute('data-label', 'Check papers again'); it.style.cssText = z.style.cssText; it.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">🔎</span><span>Check papers again</span>'; it.onclick = function(){ later(openList); }; z.parentNode.insertBefore(it, z.nextSibling); } catch (e) { warn(e); }
}
D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; later(function(){ hub(p); }, 60); later(function(){ hub(p); }, 400); });

W._gcDocTruth = { busy: function(){ return BUSY; }, live: live, takes: takes, run: run, has: function(id){ return !!HANDLED[s(id)]; }, into: into, job: job, rows: rows, openAsk: openAsk, openAgain: openAgain, openList: openList, again: again, oldOnes: oldOnes, plan: plan, settle: settle, answer: answer, undo: undo, relink: relink, unlink: unlink, paint: paint, css: css };
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
