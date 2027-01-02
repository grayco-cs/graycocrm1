/* ============================================================================
   GrayCo — SIGNED FIRST, the page (patch SIGNFIRST, owner 12/28). The rule: /signfirst-core.js. Desk and phone.
     1. every door to Active (Projects list, Edit Project, a new job, the phone's Job info and Update status, voice, imports, schedule and progress) and
        to Completed asks the rule. Not signed: the job stays where it is, the rest of what was typed is saved, and a small sheet says what is missing
        with the buttons that do it: Send to sign, Add signed paper, Add PO (small jobs), Ask an Admin to start it;
     2. the ask is one card on Approvals for the Admins (in the app only). An Admin starts it there or on the job, with a short reason kept on the job;
     3. a job that is Active already keeps going: a quiet "Not signed yet" line for its PM, the office and the Admins;
     4. a bid marked Won: its job goes to Approved by itself;
     5. a signed paper somebody adds: the CRM's own paper reader looks for the signature. It sees none: the office or an Admin looks at the paper (one card),
        the job waits as it is. The office's and an Admin's own "yes, it is signed" counts;
     6. an approved change order the customer has not signed: its own "Waiting for signature" tile, not in the total.
   By role, never by a name. No amounts on the sheet. Local only: no call of its own to the cloud.
   API: window._gcSignFirst = { need(job | id, to[, from]), say(job | id), sheet(job | id, to, then), start(id, reason), ask(id), look(id, doc) } */
(function(W){
'use strict';
if (!W || !W.document || W._gcSignFirst || !W._gcSignFirstCore) return;
var SF = W._gcSignFirstCore, D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC signfirst]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
function later(f, ms){ return ST.call(W, f, ms || 0); }
function C(){ return W._crm || {}; }
function proj(x){ return x && typeof x === 'object' ? x : arr(C().projects).filter(function(p){ return s(p.id) === s(x); })[0] || null; }

/* ── who ── */
function email(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){
  var e = email(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0] || {}, role = '', adm = false;
  try { role = W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (x) {} role = low(role || u.role); if (!/admin|owner/.test(role)) role = role || low(u.role);
  try { var v = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; adm = v && v.admin && v.viewAs ? /^admin/i.test(s(v.viewAs)) : !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) || u.admin === true || /^(admin|administrator|owner)\b/.test(low(u.role)); } catch (x) {}
  var office = u.office === true || /office/.test(role) || low(u.profile) === 'office';
  return { id: s(u.id), name: s(u.name) || e, email: e, admin: adm, office: office, pm: /project manager|\bpm\b/.test(role) && !/assistant|\bapm\b/.test(role), field: /superint|\bsuper\b|field|crew|labor|tech|foreman/.test(role) };
}
/* the job's PM: whoever the job names (an Assistant PM on the jobs he or she is PM of), never a superintendent or the field */
function mine(m, p){ return !m.field && (low(p.pmEmail) === m.email || (!!s(p.pm) && low(p.pm) === low(m.name)) || (W._gcSamePM ? !!W._gcSamePM(p.pm, { name: m.name, email: m.email }, p) : false)); }
function sees(m, p){ return m.admin || m.office || mine(m, p); }

/* ── the lists, looked at once for all jobs until one of them changes ── */
function both(a, b){ var o = {}, L = []; arr(a).concat(arr(b)).forEach(function(x){ var k = s(x.id); if (k && o[k] !== undefined) { if (s(x.updatedAt) > s(L[o[k]].updatedAt)) L[o[k]] = x; return; } if (k) o[k] = L.length; L.push(x); }); return L; }
function reqs(){ try { return W._gcAuto5 && W._gcAuto5.requests ? arr(W._gcAuto5.requests()) : []; } catch (e) { return []; } }
var IX = { at: 0, x: null };
function idx(){ if (IX.x && Date.now() - IX.at < 1500) return IX.x; var L = []; try { L = W._gcLaLeads ? arr(W._gcLaLeads()) : []; } catch (e) {} var c = C();
  IX = { at: Date.now(), x: SF.index({ projects: c.projects, leads: L.length ? L : c.leads, estimates: both(c.estimates, W._gcEstimatesState), docs: both(c.projectDocs, W._gcProjectDocs), reqs: reqs() }) }; return IX.x; }
function bump(){ IX.x = null; }
function ready(){ return !!(W.__gcPulledOkAt || W.__GC_SF_READY__) && arr(C().projects).length > 0; }

/* ── the rule, asked ── */
/* what a job was when it was put on hold on this page (the job keeps it too, as holdFrom) */
var HELD = {};
function heldNow(p, to){ if (p && SF.isPause(to) && !SF.isPause(p.status) && s(p.status)) return HELD[s(p.id)] = SF.seenAs(p); return ''; }
function hold(p, to, from){ p = proj(p); if (!p || !ready()) return null; return SF.holdOf(from === undefined ? SF.seenAs(proj(p.id) || p) : s(from), Object.assign({}, p, { status: s(to) }), idx(), { held: HELD }); }
function need(p, to, from){ return !!hold(p, to, from); }
function saveJob(pid, patch, why){ bump(); return typeof PJ === 'function' ? Promise.resolve(PJ.call(W, s(pid), patch, why)).then(function(ok){ bump(); refresh(); return ok; }) : Promise.resolve(false); }
function refresh(){ later(function(){ LAST = ''; paint(); ['_gcApprovalsRefresh', '_gcApprovalSetFresh'].forEach(function(k){ try { if (W[k]) W[k](); } catch (e) {} }); }, 250); }
function logOf(p, to, why, by){ return arr(p.statusLog).concat([{ from: s(p.status), to: to, at: nowIso(), why: why, by: by }]).slice(-30); }

/* the job starts now: signed, a small job with its PO, or an Admin's yes. The dates are asked as before; an Admin's start is one tap, the PM gets the dates To-Do */
function go(pid, extra, why){
  var p = proj(pid), AD = W._gcAD; if (!p) return Promise.resolve(false); var ad = !!(extra && extra.adminOk);
  var dates = !AD ? Promise.resolve({ patch: {} }) : ad ? Promise.resolve({ patch: {} }) : askFor0.call(AD, Object.assign({}, p, extra || {}), 'active');
  return dates.then(function(r){ if (!r) return false; var q = proj(pid) || p;
    return saveJob(pid, Object.assign({}, r.patch, extra || {}, { status: 'active', statusChangedAt: nowIso(), statusLog: logOf(q, 'active', why, me().name), signHold: null }), 'job started').then(function(ok){ if (ok) { toast('“' + s(q.name) + '” is Active.'); try { if (ad && AD && AD.needs(q)) AD.pmTodo(q, 'Started by an Admin.'); if (W._gcSchedBack) W._gcSchedBack(pid); } catch (e) { warn(e); } } return ok; }); });
}
/* an Admin's yes, with the reason, on the job. k: 'start' (makes it Active) or 'done' (it can be turned in) */
function adminYes(pid, k, reason){
  var p = proj(pid), m = me(); if (!p || !m.admin) return Promise.resolve(false); reason = s(reason).slice(0, 300); if (!reason && !(k === 'start' && SF.isEmergency(p))) return Promise.resolve(false);
  var at = nowIso(), ok = Object.assign({}, obj(p.adminOk)), x = {}; ok[k] = { at: at, role: 'admin', by: m.name, byEmail: m.email, byId: m.id, reason: reason || 'Emergency work' }; x.adminOk = ok; if (p.signAsk && !p.signAsk.done) x.signAsk = Object.assign({}, p.signAsk, { done: { at: at, by: m.name, ok: true } });
  return k === 'start' ? go(pid, x, 'started by an Admin before the signature: ' + ok[k].reason) : saveJob(pid, x, 'may be turned in');
}
function ask(pid, k){ var p = proj(pid), m = me(); if (!p) return Promise.resolve(false); if (p.signAsk && !p.signAsk.done && p.signAsk.kind === (k || 'start')) return Promise.resolve(true); return saveJob(pid, { signAsk: { kind: k || 'start', at: nowIso(), by: m.name, byEmail: m.email } }, 'asked an Admin'); }
function notYet(pid){ var p = proj(pid), m = me(); if (!p || !m.admin || !p.signAsk) return Promise.resolve(false); return saveJob(pid, { signAsk: Object.assign({}, p.signAsk, { done: { at: nowIso(), by: m.name, ok: false } }) }, 'an Admin said not yet'); }

/* ── a paper on the job ── */
function pick(cam, then){
  var i = D.createElement('input'); i.type = 'file'; i.accept = 'image/*,.heic,.heif,application/pdf,.pdf,.eml,.msg'; if (cam) i.setAttribute('capture', 'environment'); i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; ['data-gc-keep', 'data-bp-pick', 'data-gsf-file'].forEach(function(a){ i.setAttribute(a, '1'); });
  i.onchange = function(){ var f = i.files && i.files[0]; i.remove(); if (f) then(f); }; D.body.appendChild(i); i.click();
}
function store(p, file, extra){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('Reload the page and try again.'));
  var sh = W._gcPhoneFile && W._gcPhoneFile.shrink ? Promise.resolve(W._gcPhoneFile.shrink(file)).catch(function(){ return file; }) : Promise.resolve(file);
  return sh.then(function(f){ return Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: s(p.id), name: s(f.name) || 'paper.jpg' })).then(function(r){
    if (!r || !r.ref) throw new Error('The paper did not save. Try again when you have signal.');
    var t = nowIso(), rec = Object.assign({ id: 'sf_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: s(p.id), projectId: s(p.id), type: s(r.type || f.type), size: r.size || f.size || 0, ref: r.ref, hash: s(r.hash), uploaded: W._gcDay ? W._gcDay() : t.slice(0, 10), uploadedAt: t, by: me().name, source: 'signfirst', portalShare: false, savedAt: t, updatedAt: t }, extra);
    var add = (W._gcAut && W._gcAut.addJobDoc) || (W._gcFP && W._gcFP.addJobDoc); if (!add) throw new Error('Reload the page and try again.'); return Promise.resolve(add(rec)).then(function(){ bump(); return rec; }); }); });
}
function ext(f){ return /pdf/i.test(s(f.type) + s(f.name)) ? '.pdf' : /\.(eml|msg)$/i.test(s(f.name)) ? s(f.name).slice(-4) : '.jpg'; }
/* is the customer's signature on it? The CRM's own paper reader is asked (the one Post job files uses): 'yes' · 'unclear' · 'no' (it saw none, could not read it,
   it is another paper, or its own name says it is not signed) */
var NOTSIGNED = /\bunsigned\b|\bnot[\s_-]*(yet[\s_-]*)?signed\b|\bto[\s_-]*(be[\s_-]*)?sign(ed)?\b|\bfor[\s_-]*signature\b|\bplease[\s_-]*sign\b|\bdraft\b|\bblank\b/i;
function readSig(p, d, own){
  if (NOTSIGNED.test(own.replace(/_/g, ' '))) return Promise.resolve({ sig: 'no', why: 'its name says it is not signed' });
  var ask = Promise.resolve().then(function(){ return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'read', pid: s(p.id), items: [{ ref: d.ref, name: own, mime: d.type }] }) }); }).then(function(r){ return r.json(); }).then(function(j){
    var x = arr(j && j.items)[0], rd = x && x.ok && x.read; if (!rd) return null; var de = null; try { de = W._gcPaperSigned.decide(p, x.match, rd, own); } catch (e) {}
    var m = obj(x.match), jb = obj(m.job), ink = s(rd.handSig) === 'yes' || rd.signed === true || obj(rd.fill).signed === true, k = low(rd.kind);
    var other = m.audience === 'sub' || (jb.certain && s(jb.pid) && s(jb.pid) !== s(p.id)), fits = !other && (/^(contract|proposal|purchase_order)$/.test(k) || (SF.isIns(p) && /^(|other|claim|work_order)$/.test(k)));
    return { sig: ink && fits ? 'yes' : s(rd.handSig) === 'unclear' && fits ? 'unclear' : 'no', why: other ? 'it reads as a paper of another job or a sub' : ink ? 'it does not read as this job’s contract' : 'no signature was seen on it', amount: de && de.act === 'mark' ? de.amount : null }; }).catch(function(){ return null; });
  return Promise.race([ask, new Promise(function(ok){ later(function(){ ok(null); }, 25000); })]).then(function(v){ return v || { sig: 'no', why: 'it could not be read' }; });
}
function mayMark(){ var m = me(); return m.admin || m.office; }
/* → true: signed · 'look': the office looks at it first */
function signedPaper(p, f, k){
  var e = SF.bestEst(SF.estsOf(p, idx())), ins = SF.isIns(p) && !e, own = s(f.name) || 'paper' + ext(f), nm = (ins ? 'Signed authorization' : 'Signed ' + (e ? 'estimate' : 'contract')) + ' - ' + s(p.name) + ext(f);
  return store(p, f, { name: own, cat: 'Contracts', docKind: ins ? 'authorization' : 'contract' }).then(function(d){
    return readSig(p, d, own).then(function(v){
      if (v.sig === 'no' && !(mayMark() && !NOTSIGNED.test(own.replace(/_/g, ' ')))) return look(p.id, d, v.why, k);
      return markPaper(p, d, v.sig === 'yes' ? 'signature read on it, put in by ' + me().name : me().name + ' says the customer signed it', v.sig !== 'yes', v.amount, nm, e); }); });
}
function markPaper(p, d, why, said, amount, nm, e){
  return Promise.resolve(W._gcPostDoc && W._gcPostDoc._setDoc && nm ? W._gcPostDoc._setDoc(d.id, function(q){ q.name = nm; if (e) q.signedEstId = s(e.id); }) : null).catch(warn).then(function(){
    return W._gcPaperSigned.mark(s(p.id), 'contract', { docId: s(d.id), file: nm || d.name, ref: d.ref, amount: amount || null, why: why, confirmed: said }); }).then(function(r){ bump(); if (!r || !r.ok) throw new Error('The paper is on the job. It could not be marked signed. Try again.'); return true; });
}
/* the office and the Admins look at the paper: one card on Approvals. The job stays where it is until then */
function look(pid, d, why, k){ var p = proj(pid), m = me(); if (!p || !d) return Promise.resolve(false);
  return saveJob(pid, { signLook: { docId: s(d.id), ref: s(d.ref), name: s(d.name), type: s(d.type), why: s(why).slice(0, 120), kind: k || 'start', at: nowIso(), by: m.name, byEmail: m.email } }, 'a signed paper to look at').then(function(ok){ if (ok === false) throw new Error('The paper is on the job. The office was not told. Try again.'); return 'look'; }); }
function looking(p){ var k = obj(p && p.signLook); return s(k.at) && !k.done ? k : null; }
function lookAnswer(pid, yes){
  var p = proj(pid), k = looking(p), m = me(); if (!k || !mayMark()) return Promise.resolve(false); var done = { signLook: Object.assign({}, k, { done: { at: nowIso(), by: m.name, ok: !!yes } }) };
  if (!yes) return saveJob(pid, done, 'the paper is not signed'); var d = arr(C().projectDocs).concat(arr(W._gcProjectDocs)).filter(function(x){ return s(x.id) === k.docId; })[0] || { id: k.docId, ref: k.ref, name: k.name };
  return markPaper(p, d, m.name + ' looked at it: the customer signed it', true).then(function(){ return saveJob(pid, done, 'the paper is signed'); }).then(function(){ var q = proj(pid); if (k.kind !== 'done' && q && !SF.isWork(q.status) && !SF.isDone(q.status)) return go(pid, null, 'signed'); toast('Marked signed.'); return true; });
}
function poPaper(p, po, f, how){ return store(p, f, { name: (how === 'email' ? 'Customer e-mail with PO ' : 'Customer PO ') + po + ext(f), cat: 'Purchase order', docKind: 'purchase order', poProof: how, poNumber: po, internal: true }).then(function(){ return s(p.customerPO) === po ? true : saveJob(p.id, { customerPO: po }, 'their PO / job #'); }).then(function(){ bump(); return true; }); }

/* ── the sheet ── */
var SH = null;
function css(){
  if (D.getElementById('gc-signfirst-css')) return; var c = D.createElement('style'); c.id = 'gc-signfirst-css';
  c.textContent = '#gc-sf{position:fixed;inset:0;z-index:2147483250;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:15px/1.4 Inter,-apple-system,Arial,sans-serif;color:#1f2937}'
    + '#gc-sf .bx{background:#fff;border-radius:16px;width:100%;max-width:440px;max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.28)}#gc-sf h3{margin:0;font-size:19px;color:#111827}#gc-sf .jb{font-weight:600;color:#4b5563;margin:2px 0 10px;overflow-wrap:anywhere}#gc-sf .tx{margin:0 0 12px}'
    + '#gc-sf button{display:block;width:100%;min-height:46px;margin:8px 0 0;padding:10px 14px;border-radius:11px;border:1px solid #d1d5db;background:#fff;color:#1f2937;font:600 15px Inter,-apple-system,Arial,sans-serif;cursor:pointer;text-align:center}#gc-sf button.go{background:#15803d;border-color:#15803d;color:#fff}#gc-sf button.x{border:0;color:#6b7280;min-height:40px}#gc-sf button:disabled{opacity:.55;cursor:default}'
    + '#gc-sf .adm,#gc-sf .po{border-top:1px solid #e5e7eb;margin-top:14px;padding-top:12px}#gc-sf label{display:block;font-weight:600}#gc-sf input{width:100%;box-sizing:border-box;min-height:44px;margin-top:5px;padding:9px 11px;border:1px solid #cbd5e1;border-radius:10px;font:16px Inter,-apple-system,Arial,sans-serif;background:#fff;color:#111827}#gc-sf .nt{color:#6b7280;font-size:13.5px;margin-top:8px}#gc-sf .er{color:#b91c1c;font-size:13.5px;min-height:18px;margin-top:8px}#gc-sf .ok{background:#ecfdf5;color:#065f46;border-radius:10px;padding:10px 12px;margin-top:10px;font-weight:600}'
    + '#gc-sf .two{display:flex;gap:8px}#gc-sf .two button{flex:1}@media(max-width:520px){#gc-sf{align-items:flex-end;padding:0}#gc-sf .bx{max-width:none;border-radius:18px 18px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom))}}'
    + '#gc-sf-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:8px 0;padding:7px 11px;border-radius:9px;background:#f9fafb;border:1px solid #e5e7eb;color:#4b5563;font:13.5px/1.4 Inter,-apple-system,Arial,sans-serif;box-sizing:border-box;max-width:100%}#gc-sf-line b{color:#92400e;font-weight:600}#gc-sf-line button{border:0;background:none;padding:4px 0;color:#15803d;font:600 13.5px Inter,-apple-system,Arial,sans-serif;text-decoration:underline;cursor:pointer;min-height:28px}.gcfp-shell>.gcfp-body>#gc-sf-line{order:-3}body:has(#gc-sf) #gc-fs-tback{display:none!important}';
  (D.head || D.documentElement).appendChild(c);
}
function shut(){ if (!SH) return; try { SH.el.remove(); } catch (e) {} D.removeEventListener('keydown', key, true); SH = null; }
function key(e){ if (e.key === 'Escape' && SH) { e.stopPropagation(); shut(); } }
function sheet(x, to, then){
  var p = proj(x); if (!p || p.id == null) return null;
  if (to && SF.isDone(to)) { var JT = W._gcJobTrail; try { if (JT && JT.ready() && JT.canSee(p)) { shut(); return JT.openOn(p.id) ? D.getElementById('gc-jt-co') : JT.closeout(p.id); } } catch (e) { warn(e); } }   /* patch JOBTRAIL: finishing a job has one screen: "Close out job" shows the signature with everything else that is missing */
  shut(); css(); try { if (W._gcAuto5 && W._gcAuto5.refresh) W._gcAuto5.refresh(); } catch (e) {}
  var el = D.createElement('div'); el.id = 'gc-sf'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(a){ el.setAttribute(a, '1'); }); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Not signed yet'); el.setAttribute('data-pid', s(p.id));
  SH = { el: el, pid: s(p.id), to: to && SF.isDone(to) ? 'done' : to ? 'start' : SF.isWork(p.status) ? 'done' : 'start', then: then, po: false, busy: false, msg: '', bad: false }; if (!to) SH.look = true;
  D.body.appendChild(el); D.addEventListener('keydown', key, true); el.addEventListener('click', onClick); el.addEventListener('keydown', function(e){ e.stopPropagation(); }); draw(); return el;
}
function btn(a, l, c){ return '<button type="button" data-gsf="' + a + '"' + (c ? ' class="' + c + '"' : '') + (SH.busy ? ' disabled' : '') + '>' + l + '</button>'; }
function draw(){
  if (!SH) return; var p = proj(SH.pid), m = me(), r = p && (SH.to === 'done' ? SF.canFinish(p, idx()) : SF.canStart(p, idx())), P = p && SF.papers(p, idx()); if (!p) return shut();
  var lk = looking(p), nl = obj(obj(p.signLook).done), act = sees(m, p) || m.admin, asked = p.signAsk && !p.signAsk.done && p.signAsk.kind === SH.to, em = SH.to === 'start' && SF.isEmergency(p), old = SH.el.querySelector('[data-gsf-reason]'), rv = old ? old.value : '', o2 = SH.el.querySelector('[data-gsf-pono]'), pv = o2 ? o2.value : s(P.po);
  var verb = SH.to === 'done' ? 'turn it in' : 'start it', w = r.how === 'admin' ? obj(obj(p.adminOk)[SH.to]) : null, h = '<div class="bx"><h3>' + (P.ok ? 'Signed' : 'Not signed yet') + '</h3><div class="jb">' + esc(p.name) + '</div>';
  if (P.ok) h += '<div class="ok">' + (P.how === 'po' ? 'PO ' + esc(P.po) + ' and its paper are on the job.' : 'The signed paper is on the job.') + '</div>' + (SH.look ? '' : btn('go', SH.to === 'done' ? 'Go on' : 'Make it Active', 'go'));
  else if (SH.q) { var po = SH.q.a !== 'paper';
    h += '<p class="tx" data-gsf-q="1"><b>' + esc(SH.q.f.name || 'The paper') + '</b><br>' + (po ? 'Is this the customer’s own ' + (SH.q.a === 'pomail' ? 'e-mail' : 'PO paper') + ' with PO ' + esc(SH.q.n) + ' on it? A picture of a text message does not count.' : 'Is the customer’s signature on this paper?') + '</p>' + btn('qyes', po ? 'Yes, it is' : 'Yes, the customer signed it', 'go') + btn('qno', po ? 'No' : 'No, not signed yet');
  } else {
    if (lk) h += '<div class="ok" data-gsf-look="1">' + esc(lk.name) + ' is on the job. ' + (mayMark() ? '' : 'The office checks the signature.') + '</div>' + (mayMark() ? '<div class="two">' + btn('lookyes', 'It is signed') + btn('lookno', 'Not signed') + '</div>' + btn('lookopen', 'Open the paper') : '');
    else if (s(nl.at) && !nl.ok) h += '<div class="nt">' + esc(p.signLook.name) + ' has no signature on it.</div>';
    h += '<p class="tx">' + esc(s(P.say || r.say).replace(/^Not signed yet[.,]\s*(and no)?/, function(m, no){ return no ? 'No' : ''; }) || (P.small ? 'It needs a signature, or the customer’s PO with its paper.' : P.ins ? 'It needs the signed work authorization or contract.' : 'It needs the signed estimate, proposal or contract.')) + '</p>';
    if (act || !m.field) { h += (act ? btn('send', 'Send to sign', 'go') : '') + btn('paper', 'Add signed paper');
      if (P.small) h += SH.po ? '<div class="po"><label>Customer’s PO number<input data-gsf-pono maxlength="40" autocomplete="off" value="' + esc(pv) + '"></label><div class="two">' + btn('popaper', 'Add the PO paper') + btn('pomail', 'Add their e-mail') + '</div><div class="nt">A text message or a call does not count.</div></div>' : btn('po', 'Add PO'); }
    if (w && s(w.at)) h += '<div class="nt">' + esc(w.by) + ' said yes without it: ' + esc(w.reason) + '</div>';
    else if (m.admin) h += '<div class="adm">' + (em ? '' : '<label>Why without a signature?<input data-gsf-reason maxlength="200" autocomplete="off" placeholder="Short reason" value="' + esc(rv) + '"></label>') + btn('yes', em ? 'Start it now (emergency)' : SH.to === 'done' ? 'Let it be turned in' : 'Start it') + '</div>';
    else h += asked ? '<div class="ok" data-gsf-asked="1">Asked. The Admins have it in Approvals.</div>' : btn('ask', 'Ask an Admin to ' + verb);
  }
  h += '<div class="' + (SH.bad ? 'er' : 'nt') + '" role="status" data-gsf-msg="1">' + esc(SH.msg) + '</div>' + btn('x', 'Close', 'x') + '</div>'; SH.el.innerHTML = h;
}
function openPaper(p){ var k = looking(p); if (!k) return; if (W._gcViewer && W._gcViewer.open) W._gcViewer.open({ ref: k.ref, name: k.name, type: k.type }); else openJob(s(p.id)); }
function openJob(id){ var p = proj(id); if (!p) return; if (W._openJobDetail) W._openJobDetail(p); if (W._setView) W._setView('projects'); }
function note(t, bad){ if (!SH) { if (t) toast(t, bad); return; } SH.msg = t || ''; SH.bad = !!bad; draw(); }
function busy(t){ if (SH) { SH.busy = true; note(t); } }
function free(t, bad){ if (SH) SH.busy = false; note(t, bad); }
function next(){ var S = SH; if (!S) return; var pid = S.pid, to = S.to, then = S.then; shut(); if (S.look) return; if (then) { then(); return; } if (to === 'start') go(pid, null, 'signed'); else toast('It can be turned in now.'); }
function onClick(e){
  e.stopPropagation(); if (e.target === SH.el) { shut(); return; } var b = e.target.closest && e.target.closest('[data-gsf]'); if (!b || SH.busy) return; var a = b.getAttribute('data-gsf'), pid = SH.pid, p = proj(pid); if (!p) return;
  if (a === 'x') return shut();
  if (a === 'send') { shut(); if (W._gcAuto5 && W._gcAuto5.openSign) W._gcAuto5.openSign(pid); return; }
  if (a === 'go') return next();
  if (a === 'po') { SH.po = true; draw(); var f0 = SH.el.querySelector('[data-gsf-pono]'); if (f0) f0.focus(); return; }
  var bad = function(x){ free(s(x && x.message) || 'It did not save. Try again.', true); };
  if (a === 'qno') { SH.q = null; return note('Nothing was added.'); }
  if (a === 'qyes') { var q = SH.q; SH.q = null; busy(q.a === 'paper' ? 'Reading the paper…' : 'Saving…');
    return (q.a === 'paper' ? signedPaper(p, q.f, SH.to) : poPaper(p, q.n, q.f, q.a === 'pomail' ? 'email' : 'paper')).then(function(r){ if (r === 'look') return free(''); SH && (SH.busy = false); next(); }, bad); }
  if (a === 'lookyes' || a === 'lookno') { var yes = a === 'lookyes'; busy('Saving…'); return lookAnswer(pid, yes).then(function(ok){ if (ok === false && !yes) return free('It did not save. Try again.', true); if (yes) shut(); else free(''); }, bad); }
  if (a === 'lookopen') { openPaper(p); return; }
  if (a === 'paper') return pick(false, function(f){ if (!SH) return; SH.q = { a: a, f: f }; note(''); });
  if (a === 'popaper' || a === 'pomail') { var n = s((SH.el.querySelector('[data-gsf-pono]') || {}).value); if (!SF.poNo(n)) return note('Type the PO number first.', true); return pick(false, function(f){ if (!SH) return; if (/\btexts?\b|\bsms\b|imessage|screen.?shot/i.test(s(f.name).replace(/_/g, ' '))) return note('A picture of a text message does not count. Add the PO paper or their e-mail.', true); SH.q = { a: a, f: f, n: n }; note(''); }); }
  if (a === 'ask') { busy('Asking…'); return ask(pid, SH.to).then(function(ok){ free(ok ? '' : 'It did not save. Try again.', !ok); }, bad); }
  if (a === 'yes') { var rs = s((SH.el.querySelector('[data-gsf-reason]') || {}).value), k = SH.to, th = SH.then, em = k === 'start' && SF.isEmergency(p); if (!rs && !em) return note('Type a short reason first.', true);
    busy('Saving…'); return adminYes(pid, k, rs).then(function(ok){ if (!ok) return free('It did not save. Try again.', true); shut(); if (k === 'done') { if (th) th(); else toast('It can be turned in now.'); } }, bad); }
}
function toast(t, bad, act, f){
  var el = D.getElementById('gc-sf-toast'); if (el) el.remove(); el = D.createElement('div'); el.id = 'gc-sf-toast'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483260;max-width:min(520px,calc(100vw - 28px));box-sizing:border-box;padding:11px 15px;border-radius:12px;font:600 14px/1.4 Inter,-apple-system,Arial,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.2);' + (bad ? 'background:#fffbeb;color:#92400e;border:1px solid #fcd34d' : 'background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7'); el.textContent = t;
  if (act) { var b = D.createElement('button'); b.type = 'button'; b.textContent = act; b.style.cssText = 'margin-left:10px;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;min-height:30px'; b.onclick = function(){ el.remove(); f(); }; el.appendChild(b); }
  D.body.appendChild(el); later(function(){ el.remove(); }, act ? 9000 : 5000);
}

/* ═════ 1 · the doors ═════ */
var LASTIN = 0, SHOWN = {};
['pointerdown', 'keydown', 'change'].forEach(function(t){ D.addEventListener(t, function(e){ if (e.isTrusted) LASTIN = Date.now(); }, true); });
function human(){ return Date.now() - LASTIN < 12000; }
/* a person's own press that did not make it Active: the sheet, once */
function tell(pid, to){ if (SH && SH.pid === s(pid)) return; var k = s(pid) + '|' + to; if (SHOWN[k] && Date.now() - SHOWN[k] < 4000) return; SHOWN[k] = Date.now(); if (human()) later(function(){ if (proj(pid)) sheet(pid, to); }, 60); }

var AD = W._gcAD, askFor0 = AD && AD.askFor;
if (AD && !AD.__sf) {
  AD.__sf = true; var block0 = AD.block, form0 = AD.form, fresh0 = AD.fresh;
  AD.block = function(p, nx, replay, opts){ var from = opts && opts.prevStatus; if (!p || p.id == null || !need(p, nx, from)) return block0.apply(AD, arguments);
    try { if (opts && opts.onCancel) opts.onCancel(); } catch (e) { warn(e); } sheet(p.id, nx); return true; };
  AD.form = function(orig, f, setForm, ev){
    if (f && ready() && SF.isWork(f.status) || f && orig && SF.isDone(f.status)) {
      var bt = ev && (ev.currentTarget || ev.target), again = function(){ later(function(){ try { if (bt && bt.isConnected) bt.click(); } catch (e) { warn(e); } }, 90); };
      var was = orig ? SF.seenAs(orig) : ''; if (orig && need(Object.assign({}, orig, f), f.status, was)) { var want = f.status; setForm({ status: was === 'account' ? 'approved' : orig.status }); again(); later(function(){ sheet(orig.id, want); }, 700); return true; }   /* everything else he typed is saved */
      if (!orig && !SF.canStart(f, idx()).ok) { setForm({ status: 'approved' }); again(); later(function(){ toast('Saved as Approved. It can be Active as soon as it is signed.'); }, 900); return true; }
    }
    if (f && orig) heldNow(orig, f.status);
    return form0.apply(AD, arguments); };
  AD.askFor = function(p, nx, prev){ if (!p || !ready()) return askFor0.apply(AD, arguments); if (p.id == null) return SF.isWork(nx) && !SF.canStart(p, idx()).ok ? Promise.resolve({ patch: {} }) : askFor0.apply(AD, arguments);
    if (!need(p, nx, prev)) return askFor0.apply(AD, arguments); sheet(p.id, nx); return Promise.resolve(null); };
  AD.fresh = function(k, ps, ev){ var m = /^est:(.+)$/.exec(s(k)); return ready() && ps && !SF.canStart(m ? Object.assign({ estimateId: m[1] }, ps) : Object.assign({}, ps, { estimateId: ps.estimateId || ps.estId }), idx()).ok ? false : fresh0.apply(AD, arguments); };   /* it is made as Approved: no dates to ask */
}
/* the status of a job that is being made right now */
function startStatus(p, est){ if (!ready()) return 'approved'; var x = idx(), e = est && typeof est === 'object' ? est : null; if (e && (e.customerSigned === true || s(e.signedAt) || s(e.contractSignedAt))) return 'active'; return SF.canStart(Object.assign({}, p, est ? { estimateId: s(e ? e.id : est) } : {}), x).ok ? 'active' : 'approved'; }

function wrap(name, pidOf){
  var f = W[name]; if (typeof f !== 'function' || f.__sf) return;
  var w = function(){ var self = this, a = arguments, pid = pidOf.apply(null, a); if (!pid || !need(pid, 'completed')) return f.apply(self, a); sheet(pid, 'completed', function(){ f.apply(self, a); }); };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; }); w.__sf = true; W[name] = w;
}
wrap('_gcMarkJobCompleted', function(pid){ return pid; });
wrap('_cjMarkComplete', function(pid, owed, silent){ return silent ? '' : pid; });
wrap('_gcJobDoneApprove', function(id){ try { return s((JSON.parse(W.localStorage.getItem('gc_office_tasks') || '[]').filter(function(t){ return t && t.id === id; })[0] || {}).pid); } catch (e) { return ''; } });
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest('[data-ji-st],[data-ji-a="active"]'), f = b && b.closest('[data-pid]'), pid = f ? f.getAttribute('data-pid') : '', to = b ? b.getAttribute('data-ji-st') || 'active' : '';
  if (!b) { b = t.closest('[data-pmco="complete"],[data-pmco="force"],[data-pmco="waiveok"]'); f = b && b.closest('[data-pmco-card]'); pid = f ? f.getAttribute('data-pmco-card') : ''; to = 'completed'; }
  if (b && to === 'completed' && f && f.querySelector('[data-pmco-nocharge]')) { var wy = s((f.querySelector('[data-pmco-why]') || {}).value); if (wy.length < 3) return; var p9 = proj(pid); if (p9 && SF.isFree(Object.assign({}, p9, { pmCloseout: { noCharge: wy } }), idx())) return; }   /* no charge: the closeout asks for the reason itself; warranty work has nothing to sign */
  if (!b || !pid || !need(pid, to)) return; e.preventDefault(); e.stopImmediatePropagation(); sheet(pid, to, to === 'completed' ? function(){ if (b.isConnected) b.click(); } : null);
}, true);

/* the CRM's job writer: the status waits, everything else in the same save goes through */
var PJ = null;
function hookPatch(){
  var f = W._gcxPatchJob; if (typeof f !== 'function' || f.__sf) return; PJ = PJ || f; var raw = f;
  var w = function(pid, patch, why){
    try { var p = patch && patch.status != null ? proj(pid) : null, hf = p && heldNow(p, patch.status), h = p && ready() ? SF.holdOf(SF.seenAs(p), Object.assign({}, p, patch), idx(), { held: HELD }) : null;
      if (hf) return raw.call(this, pid, Object.assign({ holdFrom: hf }, patch), why);
      if (h) { var r = Object.assign({}, patch); ['status', 'stage', 'statusLog', 'statusChangedAt', 'fieldStage', 'completedAt', 'completionDate', 'completedBy', 'completedByRole', 'completedById', 'pmCloseout'].forEach(function(k){ delete r[k]; }); tell(pid, patch.status); return (Object.keys(r).length ? Promise.resolve(raw.call(W, pid, r, why)) : Promise.resolve()).then(function(){ return false; }); }
      if (p && (SF.isWork(patch.status) || SF.isDone(patch.status))) bump();
    } catch (e) { warn(e); }
    return raw.apply(this, arguments); };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__sf = true; W._gcxPatchJob = w; PJ = raw;
}
hookPatch();

/* the last net: every save of the jobs list, whatever made it. A job that comes from another computer says itself how it was started (signedStart) */
var PREV = {}, SEED = false;
function seed(L){ arr(L).forEach(function(p){ if (p.id != null && PREV[s(p.id)] === undefined) PREV[s(p.id)] = SF.seenAs(p); }); SEED = true; }
function isNew(p){ var t = Date.parse(s(p.createdAt)); if (isFinite(t)) return Math.abs(Date.now() - t) < 9e5; return !!s(p.created) && s(p.created).slice(0, 10) === (W._gcDay ? W._gcDay() : ''); }
function net(value, via){
  var str = typeof value === 'string', L = value; if (str) { try { L = JSON.parse(value); } catch (e) { return value; } } if (!Array.isArray(L)) return value; if (!SEED) { if (!arr(C().projects).length) return value; seed(C().projects); }
  if (!ready() || (via === 'idbSet' && !human())) { L.forEach(function(p){ if (p && p.id != null && (SF.isWork(p.status) === SF.isWork(PREV[s(p.id)]) || PREV[s(p.id)] === undefined && !isNew(p))) PREV[s(p.id)] = SF.seenAs(p); }); return value; }
  var held = [], ch = false, x = null, at = nowIso();
  var out = L.map(function(p){
    if (!p || p.id == null) return p; var id = s(p.id), was = PREV[id], st = SF.seenAs(p);
    if (SF.isPause(st) && was && was !== st && !SF.isPause(was)) { PREV[id] = st; HELD[id] = was; if (s(p.holdFrom) === was) return p; ch = true; return Object.assign({}, p, { holdFrom: was }); }
    if (was === st || !(SF.isWork(st) || st === 'account' || SF.isDone(st)) || (was !== 'account' && p.signedStart && s(p.signedStart.at) && s(p.signedStart.how) !== 'account' && SF.isWork(st))) { PREV[id] = st; return p; }
    x = x || idx(); var h = SF.holdOf(was, p, x, { isNew: isNew, held: HELD }); if (h) { held.push(h); ch = true; PREV[id] = h.to; return SF.putBack(p, h, { now: at, by: me().name }); }
    PREV[id] = st; if (SF.isWork(p.status) && (was !== undefined || isNew(p)) && !SF.isWork(was)) { ch = true; return Object.assign({}, p, { signedStart: { at: at, how: SF.canStart(p, x).how || 'before' } }); } return p; });
  if (held.length) {
    var to = {}; held.forEach(function(h){ to[h.id] = h; });
    later(function(){ var fix = function(l){ return (l || []).map(function(p){ var h = p && to[s(p.id)]; return h && s(p.status) === h.wanted ? SF.putBack(p, h, { now: at, by: me().name }) : p; }); };
      try { if (W._setProjects) W._setProjects(fix); } catch (e) { warn(e); } try { if (W._crm) W._crm.projects = fix(W._crm.projects); } catch (e) {} bump(); }, 0);
    if (held.length === 1 && held[0].from) tell(held[0].id, held[0].wanted); else if (human()) later(function(){ toast(held.length === 1 ? 'Saved as Approved. It can be Active as soon as it is signed.' : held.length + ' jobs are saved as Approved. They can be Active as soon as they are signed.'); }, 300);
  }
  return ch ? (str ? JSON.stringify(out) : out) : value;
}
var WT = null, KEYS = { projects: 1, leads: 1, estimates: 1, projectDocs: 1, gc_sign_requests: 1 };
function hook(name){
  var f = W[name]; if (typeof f !== 'function' || f.__sf) return;
  var w = function(k, v){ var a = [].slice.call(arguments); if (k === 'projects') { try { a[1] = net(v, name); } catch (e) { warn(e); } } if (KEYS[k]) { bump(); if (!WT) WT = later(function(){ WT = null; won(); paint(); }, 1500); } return f.apply(this, a); };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} }); w.__sf = true; W[name] = w;
}
function hooks(){ ['_gcApplySync', '_supaUpsert', '_supaUpsertNow', 'idbSet'].forEach(hook); hookPatch(); }
hooks(); later(hooks, 3500); later(hooks, 13000);
try { if (W.idbGet) Promise.resolve(W.idbGet('projects')).then(function(l){ if (!SEED && arr(l).length) seed(l); }, function(){}); } catch (e) {}

/* ═════ 4 · Won → Approved ═════ */
function won(){
  if (!ready() || typeof PJ !== 'function') return 0; var m = me(); if (!(m.admin || m.office || m.pm)) return 0; var c = C(), L = []; try { L = W._gcLaLeads ? arr(W._gcLaLeads()) : []; } catch (e) {}
  var M = SF.wonMoves({ projects: c.projects, leads: both(L, c.leads) }); M.slice(0, 20).forEach(function(x){ var p = proj(x.id); if (p) saveJob(x.id, SF.wonPatch(p, x, nowIso()), 'the bid was won'); }); return M.length;
}

/* ═════ 2 · the Admins' card ═════ */
function rows(sc){ return askRows(sc).concat(lookRows(sc)); }
/* a paper somebody put in as signed, and no signature was seen on it: the office or an Admin looks */
function lookRows(sc){
  if (!mayMark() || (sc && sc.kind && !/^(admin|office)$/.test(sc.kind)) || !ready()) return [];
  return arr(C().projects).filter(function(p){ return looking(p) && !SF.gone(p) && !SF.signOf(p, idx()); }).map(function(p){ var k = p.signLook, id = s(p.id);
    return { key: 'signlook:' + id, id: id, src: 'signfirst', group: 'other', kind: 'sign_look', kindL: 'Signed paper', icon: '✍️', title: 'Did the customer sign it? ' + s(p.name) + ' · ' + s(k.name), pid: id, job: s(p.name), pm: s(p.pm), step: 'office', waits: 'Office', since: s(k.at), clock: '', amount: 0, mine: true, escalated: false,
      chain: s(k.by) ? 'Put in by ' + s(k.by) : '',
      approve: { l: '✅ It is signed', f: function(){ return lookAnswer(id, true); } }, edit: { l: 'Not signed', f: function(){ return lookAnswer(id, false); } }, doc: { l: 'Open the paper', f: function(){ openPaper(proj(id)); } }, open: null }; });
}
function askRows(sc){
  if (!me().admin || (sc && sc.kind && sc.kind !== 'admin') || !ready()) return [];
  return arr(C().projects).filter(function(p){ return p.signAsk && !p.signAsk.done && !SF.gone(p); }).filter(function(p){ var d = p.signAsk.kind === 'done'; return !(d ? SF.isDone(p.status) : SF.isWork(p.status) || SF.isDone(p.status)) && !(d ? SF.canFinish(p, idx()) : SF.canStart(p, idx())).ok; }).map(function(p){
    var d = p.signAsk.kind === 'done', id = s(p.id), em = !d && SF.isEmergency(p);
    return { key: 'signfirst:' + id, id: id, src: 'signfirst', group: 'other', kind: 'sign_first', kindL: d ? 'Turn in, not signed' : 'Start, not signed', icon: '✍️', title: (d ? 'Turn in without a signature? ' : 'Start without a signature? ') + s(p.name), pid: id, job: s(p.name), pm: s(p.pm), step: 'admin', waits: 'Admin', since: s(p.signAsk.at), clock: '', amount: 0, mine: true, escalated: false,
      chain: s(p.signAsk.by) ? 'Asked by ' + s(p.signAsk.by) : '',
      approve: { l: em ? '✅ Start it (emergency)' : d ? '✅ Let it be turned in' : '✅ Start it', f: function(){ if (em) return adminYes(id, 'start', ''); sheet(id, d ? 'completed' : 'active'); return true; } }, edit: { l: 'Not yet', f: function(){ return notYet(id); } }, doc: { l: 'Open the job', f: function(){ openJob(id); } }, open: null }; });
}
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(rows);

/* ═════ 3 · the quiet line on a job that is Active without it ═════ */
var LAST = '';
function openPid(){ try { var cj = W._gcCurrentJob; if (D.getElementById('_gcJobDash') && cj) return s(cj.id || cj); } catch (e) {} try { var o = W._gcOpenProject; if (o && o.id) return s(o.id); } catch (e) {} return ''; }
function spot(){ var d = D.getElementById('_gcJobDash'); if (d) { var b = d.querySelector('.gcfp-body') || d.children[1]; return b ? { par: b, before: b.firstChild } : null; } var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); return a && a.parentNode ? { par: a.parentNode, before: a.nextSibling } : null; }
function lineOf(p){
  var m = me(); if (!p || !ready() || !sees(m, p) || SF.gone(p) || SF.isDone(p.status)) return null; if (p.acctJob === true && !(SF.ownMoney(p) > 0) && SF.isWork(p.status)) return null; var a = p.signAsk && !p.signAsk.done; if (!SF.isWork(p.status) && !(a || (p.signHold && !SF.isEarly(p.status)))) return null;
  if (SF.papers(p, idx()).ok) return null; var w = obj(obj(p.adminOk).start); return { t: SF.isWork(p.status) && s(w.at) ? 'Started by ' + s(w.by) + ': ' + s(w.reason) : looking(p) ? 'The office checks the signed paper.' : a ? 'An Admin was asked.' : '' };
}
function paint(){
  try {
    if (D.hidden) return; var pid = openPid(), p = pid && proj(pid), cur = D.getElementById('gc-sf-line'), l = p && lineOf(p); if (!l) { if (cur) cur.remove(); LAST = ''; return; }
    var a = spot(); if (!a) return; var sig = pid + '|' + l.t; if (cur && sig === LAST && cur.parentNode === a.par) return; css(); LAST = sig; if (!cur) { cur = D.createElement('div'); cur.id = 'gc-sf-line'; cur.className = 'gc-fs-show'; cur.setAttribute('data-gc-keep', '1'); cur.setAttribute('data-gcnav-ignore', '1'); cur.addEventListener('click', function(e){ if (e.target.closest('button')) sheet(cur.getAttribute('data-pid')); }); }
    cur.setAttribute('data-pid', pid); cur.innerHTML = '<span><b>Not signed yet</b>' + (l.t ? ' · ' + esc(l.t) : '') + '</span><button type="button">What is missing</button>'; a.par.insertBefore(cur, a.before === cur ? cur.nextSibling : a.before);
  } catch (e) { warn(e); }
}
SI.call(W, paint, 1500);

/* ═════ 5 · change orders waiting for the customer's signature: their own tile (the money tiles are only drawn for people who may see money) ═════ */
function waiting(pid){ var c = C(), iv = arr(c.invoices).length ? c.invoices : arr(c.invs); return SF.coSums(pid, both(c.changeOrders, c.cos), { invs: iv, job: proj(pid) }); }
function tiles(){
  var f = W._gcJobMoneyTiles; if (typeof f !== 'function' || f.__sf) return;
  var w = function(j, kt, ue){ var t = f.apply(this, arguments); try { var x = j && Array.isArray(t) && !t.some(function(q){ return q && q.gcCoWait; }) ? waiting(j.id) : null; if (x && x.nWaits) { var i = -1; t.forEach(function(q, n){ if (i < 0 && q && /^contract/i.test(s(q.l))) i = n; }); t.splice(i + 1, 0, { l: 'Waiting for signature', v: typeof ue === 'function' ? ue(x.waits) : '$' + x.waits.toFixed(2), h: x.nWaits + ' change order' + (x.nWaits === 1 ? '' : 's') + ', not in the total', c: '#b45309', gcCoWait: true }); } } catch (e) { warn(e); } return t; };
  for (var k in f) w[k] = f[k]; w.__sf = true; W._gcJobMoneyTiles = w;
}
tiles(); later(tiles, 3500); later(function(){ tiles(); won(); }, 13000);

W._gcSignFirst = { need: need, hold: hold, say: function(p){ p = proj(p); return p ? s(SF.canStart(p, idx()).say) : ''; }, papers: function(p){ return SF.papers(proj(p), idx()); }, sheet: sheet, start: function(pid, why){ return adminYes(pid, 'start', why); }, adminYes: adminYes, ask: ask, notYet: notYet, look: function(pid, d, why){ return look(pid, d, why); }, lookAnswer: lookAnswer, mayMark: mayMark, startStatus: startStatus, rows: rows, won: won, waiting: waiting, paint: paint, core: SF, _net: net };
})(typeof window !== 'undefined' ? window : null);
