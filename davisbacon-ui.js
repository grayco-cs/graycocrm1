/* davisbacon-ui.js — patch DAVIS (owner 12/23): Davis-Bacon / certified payroll in the staff CRM. Loaded by index.html (tools/patch_DAVISBACON.py)
   after davisbacon-core.js (window.GCDavis = the rules, shared with the portal and the server).

   Owner 12/28: all of it only on PUBLIC jobs (C.showFor in davisbacon-core.js), never on private ones.
   1. ✏️ Edit Project → "Davis-Bacon (certified payroll)": On / Off (On by itself for public work; a person's pick always wins), contract no.,
      wage determination no., who we send it to, classifications with rate + fringe (a blank rate = "Needs info", never a guess).
      Admins, the office and PMs (by role).
   2. The job page (office / admins): "Davis-Bacon payroll" — every sub's weeks and where each stands, 👁 Check → the numbers, what looks wrong, the
      PDF, OK / Send back with a note. #davis=<packet> (the ✅ Approvals card) opens the same check.
   4. No paperwork, no pay: _gcDavis.payHold(bill) → what is missing ('' = nothing) for the Friday list, the sub check run, Pay now and a check marked
      written; _gcDavis.stop(billId) opens the box that names the weeks, links to them, and lets an ADMIN release one with a reason (kept).
   5. Our own payroll for the week (time clock + payroll rates; the office picks classifications and types the deductions, an ADMIN signs).
   6. The send screen of an invoice / pay app: what goes along, what is missing, the choice; a packet to hand in on a payer's own site.
   7. One button "Send week ending …": what is in, what is missing and from whom, who it goes to, ONE green Send (_lib/davisweek.js). The job's PM
      presses it too: it waits in Approvals. 8. Every Davis-Bacon job with its week, at the top of Invoices. What a sub has saved so far shows in 2.
   3. Files each signed PDF on the job (📁 category "Certified Payroll", never shown to the customer by itself; a corrected one archives the old).
      It is workers' pay: the documents list holds a stand-in address and _gcDavisBlob asks the server for the file (office / admins only). */
(function(){
'use strict';
var W = window, D = document;
if (W._gcDavis) return;
var C = W.GCDavis; if (!C) return;
var s = C.s, arr = C.arr; function txt(v){ return Array.isArray(v) ? v : []; }   /* arr() keeps records only: a list of words goes through txt() */
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} var e2 = ''; try { e2 = low(localStorage.getItem('grayco_user')); } catch (x) {} return arr(crm().users).filter(function(u){ return e2 && (low(u.email) === e2 || low(u.name) === e2); })[0] || {}; }
function isAdmin(){ var u = me(); return /^admin/i.test(s(u.role)) || low(u.payType) === 'owner'; }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/i.test(s(me().role)); }
function isPm(){ try { return !!(W._gcSubReview && W._gcSubReview.pmRole()); } catch (e) { return false; } }
function canSet(){ return isAdmin() || isOffice() || isPm(); }
function bpJobs(){ try { return (W._gcSys && W._gcSys.bp && W._gcSys.bp.jobs()) || []; } catch (e) { return []; } }
function ctxOf(p){ var K = crm(); return { bids: C.bidsOf(p, { bids: arr(K.bids), leads: arr(K.leads), jobs: arr(bpJobs()) }), customer: C.customerOf(p, K.customers) }; }
function stateOf(p){ return C.isOn(p, ctxOf(p)); }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }

/* payroll weeks or papers are on this job (what this page knows: the weeks it read, the pay-hold list, the filed PDFs) */
function hasPapers(pid){ pid = s(pid); if (!pid) return false; var J = S.jobs[pid], h = H.v && H.v[pid];
  var P = proj(pid), sv = J && J.on ? J : h; if (sv && P && C.cfgOf(P).on !== false && (s(sv.first) || !stateOf(P).on)) return true;   /* the server says it is on (weeks were opened, or it knows a bid this page does not): a bill can be held for it */
  return !!(J && (arr(J.packets).length || arr(J.files).length)) || !!(h && Object.keys(h.subs || {}).some(function(k){ return arr(h.subs[k].weeks).length; })) || arr(crm().projectDocs).concat(arr(W._gcProjectDocs)).some(function(x){ return !!x.davisPacket && s(x.pid) === pid; }); }
/* owner 12/28: Davis-Bacon only on public jobs (davisbacon-core.js showFor: the words, or the lead it came from); a job that is on or has papers always shows it */
function shows(p){ var x = lookCtx(p); x.papers = hasPapers(p && p.id) || stateOf(p).on; return C.showFor(p, x); }
function looks(p){ return C.looksPublic(p, lookCtx(p)); }
/* the job's customer was changed but the link (customerId) still names the old one: for what is SHOWN the record with the name on the job counts */
function lookCtx(p){ var x = ctxOf(p), c = x.customer, n = low(p && p.client); if (c && n && low(c.name) !== n && low(c.company) !== n) x.customer = C.customerOf({ client: p.client }, crm().customers) || c; return x; }
/* the Type of a job that is already here is changed (Edit Project; any other screen through _gcxPatchJob) */
W._gcDavisRetype = C.retype;
W._gcDavisType = function(z, type){ return C.retype(z, type, proj(z && z.id)); };
W._gcDavisPatch = function(pid, patch){ var p = proj(pid); if (!p || patch.davisBacon || s(p.type) === s(patch.type)) return patch; var r = C.retype(p, patch.type, p); return r.davisBacon === p.davisBacon ? patch : Object.assign({}, patch, { davisBacon: r.davisBacon || {} }); };
var ASKED = {};

/* ── 1. the setup in ✏️ Edit Project (React: e = jsx, re = the page's labelled field, z = the form's values, De = set them, R = input style) ── */
W._gcDavisField = function(e, re, z, De, R){
  try {
    if (!e || !z || !canSet()) return null;
    var saved = proj(z.id), d = C.cfgOf(z); if (saved && s(z.customerId) && low(saved.client) !== low(z.client)) z = Object.assign({}, z, { customerId: '' });   /* another customer typed: the old link says nothing (the form keeps its own values) */
      /* saved: turned on by a person = the box stays while they turn it off */
    if (!shows(z) && !(saved && C.cfgOf(saved).on === true)) {
      if (z.id && !ASKED[z.id] && d.on !== false && (s(d.contractNo) || s(d.wdNo) || s(d.firstWeek) || arr(d.classes).length)) { ASKED[z.id] = 1; if (sees() || jobPm(z.id)) load(z.id).then(function(){ if (hasPapers(z.id)) De(function(St){ return Object.assign({}, St); }); }); }   /* it was set up once: are weeks open? then the box comes back */
      return null;
    }
    var st = stateOf(z), lk = st.on || st.by !== 'auto' ? null : looks(z), el = function(t, p, kids){ p = Object.assign({}, p || {}); if (kids !== undefined) p.children = kids; return Array.isArray(p.children) ? e.jsxs(t, p) : e.jsx(t, p); };
    var set = function(ch){ De(function(St){ var was = C.cfgOf(St); return Object.assign({}, St, { davisBacon: Object.assign({}, was, ch) }); }); };
    var pick = function(v){ set({ on: v, by: s(me().name) || s(me().email), at: new Date().toISOString() }); };
    var bt = function(on, v, txt){ return el('button', { type: 'button', 'data-db-on': v ? '1' : '0', 'aria-pressed': on ? 'true' : 'false', onClick: function(){ pick(v); }, style: { padding: '7px 16px', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, border: '1px solid ' + (on ? '#166534' : '#cbd5e1'), background: on ? '#166534' : '#fff', color: on ? '#fff' : '#334155' } }, txt); };
    var inp = function(k, v, on, ph, type){ return el('input', { 'data-db': k, style: Object.assign({}, R, { minWidth: 0 }), value: v == null ? '' : v, placeholder: ph || '', type: type || 'text', onChange: function(G){ on(G.target.value); } }); };
    var lab = function(l, kid){ return el('label', { style: { display: 'block', fontSize: 11, color: '#64748b', minWidth: 0 } }, [el('span', { style: { display: 'block', marginBottom: 3 } }, l), kid]); };
    var kids = [
      el('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } }, [
        el('b', { style: { fontSize: 13 } }, 'Davis-Bacon (certified payroll)'), el('span', { style: { display: 'inline-flex', gap: 8 } }, [bt(st.on, true, 'On'), bt(!st.on, false, 'Off')]),
        el('span', { 'data-db-why': '1', style: { fontSize: 12, color: '#64748b' } }, (st.on ? 'On' : 'Off') + (lk && lk.on ? ' — it looks like a public job (' + lk.why + '). Turn it on if this job needs certified payroll' : st.by === 'auto' ? ' by itself — ' + st.why : ' — ' + st.why)) ])];
    if (st.on) {
      var cl = Array.isArray(d.classes) ? d.classes : [], need = C.needs(d), t = d.sendTo || {};
      var setC = function(i, k, v){ De(function(St){ var was = C.cfgOf(St), L = (Array.isArray(was.classes) ? was.classes : []).slice(); L[i] = Object.assign({}, L[i]); L[i][k] = v; return Object.assign({}, St, { davisBacon: Object.assign({}, was, { classes: L }) }); }); };
      kids.push(el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 8, marginTop: 10 } }, [
        lab('Contract / procurement no.', inp('contractNo', d.contractNo, function(v){ set({ contractNo: v }); }, 'from the contract')),
        lab('Wage determination no.', inp('wdNo', d.wdNo, function(v){ set({ wdNo: v }); }, 'e.g. TN20260001')),
        lab('Project name on the forms', inp('project', d.project, function(v){ set({ project: v }); }, 'blank = the job address')),
        lab('First payroll week ending', inp('firstWeek', d.firstWeek, function(v){ set({ firstWeek: v ? C.weekEnd(v) : '' }); }, '', 'date')),
        lab('Send the payroll papers to (name)', inp('sendName', t.name, function(v){ set({ sendTo: Object.assign({}, t, { name: v }) }); }, 'agency, school or GC')),
        lab('Their e-mail', inp('sendEmail', t.email, function(v){ set({ sendTo: Object.assign({}, t, { email: v }) }); }, 'payroll@example.gov', 'email')) ]));
      kids.push(el('div', { style: { marginTop: 10, fontSize: 12, fontWeight: 700 } }, 'Work classifications (from the wage determination)'));
      cl.forEach(function(c, i){ c = c || {};
        kids.push(el('div', { 'data-db-class': String(i), style: { display: 'grid', gridTemplateColumns: 'minmax(120px,2fr) minmax(70px,1fr) minmax(70px,1fr) auto', gap: 6, marginTop: 6, alignItems: 'center' } }, [
          inp('cname', c.name, function(v){ setC(i, 'name', v); }, 'e.g. Laborer: common'), inp('crate', c.rate, function(v){ setC(i, 'rate', v); }, 'Rate — Needs info'), inp('cfringe', c.fringe, function(v){ setC(i, 'fringe', v); }, 'Fringe — Needs info'),
          el('button', { type: 'button', 'data-db-cdel': String(i), 'aria-label': 'Take this classification off', onClick: function(){ set({ classes: cl.filter(function(x, k){ return k !== i; }) }); }, style: { border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, padding: '7px 10px', cursor: 'pointer' } }, '✕') ])); });
      kids.push(el('button', { type: 'button', 'data-db-cadd': '1', onClick: function(){ set({ classes: cl.concat([{ name: '', rate: '', fringe: '' }]) }); }, style: { marginTop: 8, border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 12, fontWeight: 700 } }, '+ Add a classification'));
      if (need.length) kids.push(el('div', { 'data-db-need': '1', style: { marginTop: 8, fontSize: 12, color: '#92400E' } }, 'Needs info: ' + need.join(' · ')));
    }
    return el('div', { 'data-gc-davis-field': '1', style: { gridColumn: '1 / -1', boxSizing: 'border-box', width: '100%', maxWidth: 'calc(100vw - 62px)' /* the form's columns run off a phone's edge: this box does not */, border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 } }, kids);
  } catch (x) { return null; }
};

/* ── the server ── */
var FN = '/.netlify/functions/davis-bacon', ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, S = { jobs: {}, busy: {}, at: {}, admin: false };
function ask(b){ return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer (' + r.status + ')' }; }); }, function(){ return { ok: false, error: 'No internet — try again.' }; }); }
function toast(t){ try { if (W._gcToast) return W._gcToast(t); } catch (e) {} }
function sees(){ return isAdmin() || isOffice(); }
function load(pid, force){
  pid = s(pid); if (!(sees() || jobPm(pid)) || S.busy[pid]) return S.busy[pid] || Promise.resolve(null); if (!force && S.jobs[pid] && Date.now() - S.at[pid] < 60000) return Promise.resolve(S.jobs[pid]);
  return S.busy[pid] = ask({ op: 'state', pid: pid }).then(function(j){ delete S.busy[pid]; S.at[pid] = Date.now(); if (j && j.ok) { S.admin = !!j.admin; S.today = j.today; if (!arr(j.jobs).length) j.on = false; S.jobs[pid] = j.on === false ? { on: false } : Object.assign({ on: true }, j.jobs[0]); if (j.on !== false) fileDocs(j.jobs[0]); } paint(); if (S.wk && S.wk.pid === pid) S.wk.again(); if (force && D.getElementById('gcdb-week')) loadWeek(true); return S.jobs[pid]; });
}
/* the job's own PM (by role): who and how far, no pay */
function jobPm(pid){ try { var p = proj(pid); return !!p && isPm() && W._gcSubReview.isJobPm(p); } catch (e) { return false; } }
/* what a sub saves in the portal is on the server at once; the page looks again when somebody looks: the job is opened, the page comes back to
   the front, or the CRM's own refresh runs (never a timer of our own) */
function again(ms){ if (D.hidden) return; var now = Date.now(), seen = {}; Array.prototype.forEach.call(D.querySelectorAll('.gcdb-box[data-pid]'), function(b){ var pid = b.getAttribute('data-pid'); if (seen[pid] || !(b.getClientRects().length || b.parentNode.hasAttribute('data-gcf') && b.parentNode.getClientRects().length)) return;   /* patch JOBFOLD: a closed row still says what is missing */
    seen[pid] = 1; if (S.at[pid] && now - S.at[pid] > ms) load(pid, true); }); if (O.v && D.getElementById('gcdb-week') && now - O.at > ms) loadWeek(true); }
/* every Davis-Bacon job at once (the list; and once after sign-in so signed papers are filed) */
function loadAll(){ return ask({ op: 'state' }).then(function(j){ if (!j || !j.ok) return j; S.admin = !!j.admin; S.today = j.today; arr(j.jobs).forEach(function(x){ S.jobs[x.pid] = Object.assign({ on: true }, x); S.at[x.pid] = Date.now(); fileDocs(x); }); paint(); return j; }); }

/* ── 3. file the signed PDFs on the job ── */
function fileDocs(J){
  var F = arr(J && J.files); if (!F.length) return Promise.resolve(0);
  return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(all){
    if (!Array.isArray(all)) all = arr(crm().projectDocs || W._gcProjectDocs).slice(); var at = new Date().toISOString(), n = 0;
    var apply = function(list){ var out = list.slice(); F.forEach(function(f){ var k = out.findIndex(function(d){ return d && d.id === f.id; }), cur = out[k];
        if (k < 0) { n++; out.push({ id: f.id, pid: s(f.pid), name: f.name, cat: 'Certified Payroll', type: f.type || 'application/pdf', size: f.size, ref: f.ref, hash: s(f.ref).slice(13, 77), uploaded: s(f.at).slice(0, 10), uploadedAt: f.at, by: f.by, portalShare: false, source: 'davis-bacon', davisPacket: f.packet, week: f.week, docArchived: f.archived === true || undefined, archivedAt: f.archived ? at : undefined, archivedWhy: f.archived ? 'replaced by a corrected payroll' : undefined, savedAt: at, updatedAt: at }); }
        else if (f.archived && cur.docArchived !== true) { n++; out[k] = Object.assign({}, cur, { docArchived: true, archivedAt: at, archivedBy: 'CRM', archivedWhy: 'replaced by a corrected payroll', savedAt: at, updatedAt: at }); } });
      return out; };
    var next = apply(all); if (!n) return 0;
    try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? apply(prev) : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    try { W.__GC_MANUAL_SAVE__ = true; if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} ST(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);   /* saved like a signed paper from the portal (fileSigned) */
    try { if (W._gcManualNow) W._gcManualNow('payroll papers'); } catch (e) {}
    return n; });
}
/* the page's file reader asks here first (index.html fileBlob): a payroll paper's stand-in address → the real file, office / admins only */
W._gcDavisBlob = function(ref){
  var d = arr(crm().projectDocs).concat(arr(W._gcProjectDocs)).filter(function(x){ return x.davisPacket && x.ref === ref; })[0], f = d ? { packet: d.davisPacket, id: d.id } : null;
  if (!f) Object.keys(S.jobs).some(function(k){ var z = arr(S.jobs[k].files).filter(function(x){ return x.ref === ref; })[0]; if (z) f = z; return !!z; });
  if (!f) return null; if (!sees()) return Promise.reject(new Error('Payroll papers are for the office and admins.'));
  return ask({ op: 'doc', id: f.packet, doc: f.id }).then(function(j){ if (!j || !j.ok) throw new Error((j && j.error) || 'The file did not open.'); return W.fetch(j.url).then(function(r){ if (!r.ok) throw new Error('The file did not open (' + r.status + ').'); return r.blob(); }); });
};

/* ── 2. the job page ── */
var B = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:5px 11px;font-weight:700;cursor:pointer;font-size:12px', G = 'border:1px solid #166534;background:#166534;color:#fff;border-radius:8px;padding:6px 13px;font-weight:700;cursor:pointer;font-size:12px';
var CHIP = { open: ['Not filled out', '#FEF3C7', '#92400E'], draft: ['Started', '#FEF3C7', '#92400E'], back: ['Sent back', '#FEE2E2', '#991B1B'], signed: ['Check it', '#DBEAFE', '#1E40AF'], ok: ['OK’d', '#DCFCE7', '#166534'], nowork: ['No work', '#F1F5F9', '#475569'] };
function prog(p, pm){
  var g = p.prog, h = '<span style="flex-basis:100%;color:#475569;font-size:12px" data-db-prog="1">';
  if (!g) return p.address && !pm ? h + 'Their payroll says the address is ' + esc(p.address.theirs) + '. The CRM has ' + esc(p.address.crm || 'none') + '.</span>' : '';
  var L = [g.workers + (g.workers === 1 ? ' worker' : ' workers'), g.hours + ' hours']; if (g.db3Of) L.push('DB-3 ' + g.db3 + ' of ' + g.db3Of + ' signed'); if (g.photos) L.push(g.photos + (g.photos === 1 ? ' photo' : ' photos')); if (g.at) L.push('saved ' + when(g.at));
  return h + esc(L.join(' · ')) + '<br><span style="color:#92400E">Still missing: ' + esc(txt(g.missing).slice(0, 4).join(' ')) + (txt(g.missing).length + g.more > 4 ? ' and ' + (g.missing.length + g.more - 4) + ' more' : '') + '</span></span>';
}
function when(t){ return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
/* the last payroll week that is over */
function lastWeek(){ var t = s(S.today) || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), w = C.weekEnd(t); return w === t ? w : C.addDays(w, -7); }
function sentLine(z){ return !z ? '' : (z.state === 'sent' ? '<span data-db-handed="1" style="color:#166534;font-weight:700">Handed in ' + esc(C.mdy(z.at)) + ' by ' + esc(z.by) + (z.bill ? ' with ' + esc(z.bill) : '') + '</span>' : '') + (z.askedBy ? ' <span data-db-asked="1" style="color:#92400E">Waits in Approvals (asked by ' + esc(z.askedBy) + ')</span>' : '') + (z.error ? ' <span style="color:#991B1B">' + esc(z.error) + '</span>' : ''); }
function sendBtn(pid, w, main, again){ return '<button type="button" data-db-week="' + esc(w) + '" data-pid="' + esc(pid) + '" style="' + (main ? G : B) + '">' + (again ? 'Look at' : 'Send') + ' week ending ' + esc(C.mdy(w)) + '</button>'; }
function chip(x, pm){ var c = CHIP[x.status] || CHIP.open; if (pm && x.status === 'signed') c = ['With the office', c[1], c[2]]; return '<span style="background:' + c[1] + ';color:' + c[2] + ';border-radius:999px;padding:2px 9px;font-weight:700;font-size:11px;white-space:nowrap">' + c[0] + '</span>'; }
function rowsHtml(J, pm){
  var last = lastWeek(), wks = J.weeks || {}; if (arr(J.packets).length && !arr(J.packets).some(function(p){ return p.week === last; }) && (!J.first || last >= J.first)) J = Object.assign({}, J, { packets: J.packets.concat([{ week: last, none: true }]) });
  var weeks = {}; arr(J.packets).forEach(function(p){ (weeks[p.week] = weeks[p.week] || []).push(p); });
  return Object.keys(weeks).sort().reverse().slice(0, 8).map(function(w){ return '<div data-db-wk="' + w + '" style="border-top:1px solid #e5e7eb;padding:7px 0"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Week ending ' + esc(C.mdy(w)) + '</b>' + sentLine(wks[w]) + '<span style="flex:1"></span>' + (w <= last ? sendBtn(J.pid, w, w === last && !(wks[w] && wks[w].state === 'sent'), wks[w] && wks[w].state === 'sent') : '') + '</div>' + weeks[w].filter(function(p){ return !p.none; }).sort(function(a, b){ return (b.subId === 'OWN') - (a.subId === 'OWN') || (a.sub < b.sub ? -1 : 1); }).map(function(p){
    if (p.subId === 'OWN') return '<div data-db-pk="' + esc(p.id) + '" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:4px 0"><span style="min-width:min(180px,100%)"><b>Our own payroll</b></span>' + chip(p.status === 'ok' ? p : { status: p.status === 'draft' ? 'draft' : 'open' }) + (pm ? '</div>' : '<button type="button" data-db-own="' + esc(p.id) + '" style="' + (p.status === 'ok' ? B : G) + '">' + (p.status === 'ok' ? 'See it' : 'Fill it out') + '</button></div>');
    return '<div data-db-pk="' + esc(p.id) + '" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:4px 0">' + '<span style="min-width:min(180px,100%)">' + esc(p.sub) + '</span>' + chip(p, pm) + (p.released ? '<span style="color:#92400E;font-size:12px">Pay released by ' + esc(p.released.by) + ' — ' + esc(p.released.why) + '</span>' : '') + (p.status === 'back' ? '<span style="color:#64748b;font-size:12px">' + esc(p.note) + '</span>' : '') +
      (pm ? '' : p.v && !p.prog ? '<button type="button" data-db-review="' + esc(p.id) + '" style="' + (p.status === 'signed' ? G : B) + '">' + (p.status === 'signed' ? 'Check it' : 'See it') + '</button>' : p.prog ? '<button type="button" data-db-review="' + esc(p.id) + '" data-draft="1" style="' + B + '">See it so far</button>' : '') + (S.admin && !C.DONE[p.status] && !p.released ? '<button type="button" data-db-rel="' + esc(p.id) + '" data-name="' + esc(p.sub) + '" style="' + B + '">Release pay…</button>' : '') + prog(p, pm) + '</div>'; }).join('') + '</div>'; }).join('') || '<div style="color:#64748b;padding:6px 0">No week is open yet. Every Saturday at 9 AM the week opens in each sub’s portal by itself.</div>';
}
function panel(pid){
  var J = S.jobs[pid], pm = !sees(); if (!J || !J.on) return '';
  return '<div style="border:1px solid #d1d5db;border-left:4px solid #166534;background:#fff;color:#1f2937;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:13px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:14px">Davis-Bacon payroll</b><span style="color:#64748b">On — ' + esc(J.why) + '</span><span style="flex:1"></span>' +
    (!pm ? '<button type="button" data-db-openwk="' + esc(pid) + '" style="' + B + '">Open a week now</button>' : '') + (!pm && arr(J.packets).length ? '<button type="button" data-db-pack="' + esc(pid) + '" style="' + B + '">Packet to hand in</button>' : '') + '</div>' +
    (!pm && txt(J.needs).length ? '<div data-db-needs="1" style="color:#92400E;margin-top:4px">Needs info (✏️ Edit Project → Davis-Bacon): ' + esc(J.needs.join(' · ')) + '</div>' : '') + rowsHtml(J, pm) + (arr(J.sends).length ? '<div data-db-sends="1" style="border-top:1px solid #e5e7eb;padding-top:7px;color:#475569;font-size:12px"><b>Handed in</b>' + arr(J.sends).slice(0, 4).map(function(z){ return '<div>' + esc(C.mdy(z.at)) + ' to ' + esc(z.to) + (z.bill ? ' with ' + esc(z.bill) : '') + ' · ' + z.n + (z.n === 1 ? ' paper' : ' papers') + (z.by ? ', by ' + esc(z.by) : '') + (z.ref ? ' <button type="button" data-db-sentf="' + esc(z.ref) + '" data-pid="' + esc(pid) + '" style="border:0;background:none;color:#166534;font-weight:700;cursor:pointer;text-decoration:underline;font-size:12px">Open</button>' : '') + '</div>'; }).join('') + '</div>' : '') + '</div>';
}
/* the job was just opened (its row is new on the page): read it now, not what was read minutes ago */
function fresh(row, pid){ if (S.busy[pid]) return; if (!S.at[pid]) { row.__gcdb = 1; return load(pid); } if (row.__gcdb) return; row.__gcdb = 1; if (Date.now() - S.at[pid] > 8000) load(pid, true); }
function asks(p){ var d = C.cfgOf(p); return d.on !== true && d.on !== false && !stateOf(p).on && looks(p).on; }
function paint(){
  if (D.hidden) return; try { weekCard(); } catch (e) {} var seen = {}, old = [];
  Array.prototype.forEach.call(D.querySelectorAll('main .gcsub-row[data-pid]'), function(row){
    var pid = s(row.getAttribute('data-pid')); if (!pid || seen[pid]) return; seen[pid] = 1; var p = proj(pid), mine = null;
    Array.prototype.forEach.call(row.parentNode.children, function(x){ if (!x.classList.contains('gcdb-box')) return; if (!mine && x.getAttribute('data-pid') === pid) mine = x; else old.push(x); });   /* other lines stand between the row and the box: one box per job, the last job's goes */
    if (p && !sees() && isPm() && W._gcSubReview.isJobPm(p) && stateOf(p).on) { if (!H.v && !H.busy && !H.bad) loadHolds(true); fresh(row, pid); var ph = pmPanel(pid) + panel(pid); if (!ph) { if (mine) mine.remove(); return; } if (mine && mine.__html === ph) return; var pe = D.createElement('div'); pe.className = 'gcdb-box'; pe.setAttribute('data-pid', pid); pe.innerHTML = ph; pe.__html = ph; if (mine) mine.replaceWith(pe); else row.parentNode.insertBefore(pe, row.nextSibling); return; }
    /* a public job that is not on by itself (it was here before this started; its lead is a government lead): the office says yes or no once (owner 12/23, 12/28) */
    if (p && sees() && !(S.jobs[pid] && S.jobs[pid].on) && asks(p)) {
      if (mine && mine.__ask) return; if (mine) mine.remove(); var q = D.createElement('div'); q.className = 'gcdb-box'; q.__ask = 1; q.setAttribute('data-pid', pid);
      q.innerHTML = '<div data-db-askrow="1" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:10px;padding:7px 12px;margin:8px 0;font-size:13px"><span style="flex:1 1 240px"><b>Davis-Bacon is off.</b> This looks like a public job.</span><button type="button" data-db-ask="1" style="' + G + '">Turn on</button><button type="button" data-db-ask="0" style="' + B + '">Not needed</button></div>';
      q.addEventListener('click', function(ev){ var b = ev.target.closest && ev.target.closest('[data-db-ask]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); var on = b.getAttribute('data-db-ask') === '1', bs = q.querySelectorAll('button'); bs[0].disabled = bs[1].disabled = true;
        Promise.resolve(W._gcxPatchJob(pid, { davisBacon: Object.assign({}, C.cfgOf(proj(pid)), { on: on, by: s(me().name) || s(me().email), at: new Date().toISOString() }) }, 'Davis-Bacon')).then(function(ok){ if (ok === false) throw 0; q.remove(); paint(); }).catch(function(){ bs[0].disabled = bs[1].disabled = false; toast('It did not save — press it again.'); }); });
      row.parentNode.insertBefore(q, row.nextSibling); return;
    }
    if (!p || !sees() || !(stateOf(p).on || (S.jobs[pid] && S.jobs[pid].on)) || C.cfgOf(p).on === false) { if (mine) mine.remove(); return; }
    fresh(row, pid);
    var html = panel(pid); if (!html) { if (mine) mine.remove(); return; } if (mine && mine.__html === html) return;
    var el = D.createElement('div'); el.className = 'gcdb-box'; el.setAttribute('data-pid', pid); el.innerHTML = html; el.__html = html; if (mine) mine.replaceWith(el); else row.parentNode.insertBefore(el, row.nextSibling);
  });
  old.forEach(function(x){ x.remove(); });
}
/* ── a sheet on top (‹ Back / ✕ / Esc) ── */
function modal(title, wide){
  var ov = D.createElement('div'); ov.setAttribute('data-gcdb-modal', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title); ov.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.55);z-index:2147483605;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto';
  ov.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;max-width:' + (wide ? 1080 : 480) + 'px;width:100%;padding:16px;font:14px/1.45 Arial,sans-serif;box-sizing:border-box"><div style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><b style="font-size:16px;flex:1">' + esc(title) + '</b><button type="button" data-x aria-label="Close" style="' + B + '">✕ Close</button></div><div data-b></div></div>';
  var close = function(){ ov.remove(); D.removeEventListener('keydown', k, true); }, k = function(e){ if (e.key === 'Escape') { e.stopPropagation(); close(); } }; D.addEventListener('keydown', k, true); ov.querySelector('[data-x]').onclick = close; D.body.appendChild(ov); return { el: ov, body: ov.querySelector('[data-b]'), close: close };
}
var TD = 'padding:5px 7px;border:1px solid #e5e7eb;text-align:right;white-space:nowrap', TL = 'padding:5px 7px;border:1px solid #e5e7eb;text-align:left';
function sheetTable(rows, days){
  return '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:12px;width:100%"><thead><tr style="background:#f3f4f6">' + ['Worker', 'Class', ''].concat(days.map(function(d, i){ return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i] + '<br>' + C.md(d); }), ['Hours', 'Rate', 'Gross job / all', 'Deductions', 'Net']).map(function(h, i){ return '<th style="' + (i < 2 ? TL : TD) + '">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function(r){
    var low_ = r.min != null && r.rate < r.min; return '<tr><td rowspan="2" style="' + TL + '"><b>' + esc(r.name) + '</b><br>xxx-xx-' + esc(r.last4) + ' · ' + esc(r.kind === 'w2' ? 'employee' : r.kind) + '</td><td rowspan="2" style="' + TL + '">' + esc(r.cls) + '</td><td style="' + TD + '">O</td>' + r.ot.map(function(h){ return '<td style="' + TD + '">' + (h || '') + '</td>'; }).join('') + '<td style="' + TD + '">' + (r.otHours || '') + '</td><td style="' + TD + '">' + (r.otHours ? C.usd(r.otRate) : '') + '</td><td rowspan="2" style="' + TD + '">' + (r.rate ? C.usd(r.gross) + '<br>' + C.usd(r.grossAll) : 'Needs info') + '</td><td rowspan="2" style="' + TD + '">' + (r.needDed ? 'Needs info' : C.usd(r.ded)) + '</td><td rowspan="2" style="' + TD + '"><b>' + (r.net == null ? '' : C.usd(r.net)) + '</b></td></tr>' +
      '<tr><td style="' + TD + '">S</td>' + r.st.map(function(h){ return '<td style="' + TD + '">' + (h || '') + '</td>'; }).join('') + '<td style="' + TD + '"><b>' + (r.stHours || '') + '</b></td><td style="' + TD + (low_ ? ';color:#991B1B;font-weight:700' : '') + '">' + (r.rate ? C.usd(r.rate) : 'Needs info') + (r.min != null ? '<br><span style="color:#64748b">min ' + C.usd(r.min) + '</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
}
function review(id, draft){
  if (/\|OWN\|/.test(s(id))) return ownForm(id);
  if (!sees()) return toast('Payroll papers are for the office and admins.');
  var m = modal('Certified payroll', true); m.body.innerHTML = '<div style="color:#64748b">Opening…</div>';
  ask(draft ? { op: 'packet', id: id, draft: true } : { op: 'packet', id: id }).then(function(p){
    if (!p || !p.ok) { m.body.innerHTML = '<div style="color:#991B1B">' + esc((p && p.error) || 'It did not open.') + '</div>'; return; }
    if (p.draft) return soFar(m, p);
    var days = C.weekDays(p.week), J = proj(p.pid) || {}, flags = [];
    arr(p.rows).forEach(function(r){ if (r.min != null && r.rate < r.min) flags.push(r.name + ' is paid less than the required ' + C.usd(r.min)); if (r.min == null) flags.push(r.name + ': no required rate on file for “' + r.cls + '”'); if (r.weekHours > 60) flags.push(r.name + ': ' + r.weekHours + ' hours this week'); });
    if (p.upload) flags.push('Filled out by hand — check every line on the photo: last 4, both signatures, dates, the fringe box'); if (p.nowork && p.status === 'signed') flags.push('They say nobody worked, but the schedule has them on this job that week');
    m.body.innerHTML = '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:10px"><div><b>' + esc(p.sub) + '</b><br>' + esc(J.name || '') + '</div><div>Week ending <b>' + esc(C.mdy(p.week)) + '</b><br>Payroll no. ' + esc(p.payrollNo || '—') + '</div><div>' + chip(p) + (p.v > 1 ? ' <span style="color:#64748b">corrected copy, version ' + p.v + '</span>' : '') + '<br>' + (p.at ? 'Came in ' + esc(new Date(p.at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : '') + '</div></div>' +
      (flags.length ? '<div data-db-flags="1" style="background:#FEF3C7;border:1px solid #D97706;color:#78350F;border-radius:8px;padding:8px 10px;margin-bottom:10px"><b>Look at this:</b> ' + flags.map(esc).join(' · ') + '</div>' : '') + (arr(p.rows).length ? sheetTable(p.rows, days) : '') +
      (p.upload || p.nowork ? '' : '<div style="margin-top:10px">Fringe: <b>' + (p.fringe === 'plan' ? 'paid to a plan (' + esc(p.plan) + ')' : 'paid in cash') + '</b> · Lien waiver for <b>' + C.usd(p.waiverAmt) + '</b> · Signed by <b>' + esc(p.signer) + '</b>' + (p.remarks ? ' · Remarks: ' + esc(p.remarks) : '') + (p.exceptions ? ' · Exceptions: ' + esc(p.exceptions) : '') + '</div>') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' + arr(p.files).map(function(f, i){ return '<button type="button" data-f="' + i + '" style="' + B + '">Open ' + (arr(p.files).length > 1 ? 'page ' + (i + 1) : 'the signed papers (PDF)') + '</button>'; }).join('') + '</div>' +
      (p.status === 'signed' || C.DONE[p.status] ? (C.DONE[p.status] ? '<div style="margin-top:12px;color:#64748b">OK’d by ' + esc(p.by) + (p.sent ? ' · Sent ' + esc(C.mdy(p.sent.at)) + ' to ' + esc(p.sent.to) : '') + '</div>' : '') + '<div style="border-top:1px solid #e5e7eb;margin-top:14px;padding-top:12px"><textarea data-note rows="2" placeholder="What to fix (the sub sees this)" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:14px Arial"></textarea><div data-err style="color:#991B1B;min-height:18px"></div><div style="display:flex;gap:8px">' + (p.status === 'signed' ? '<button type="button" data-ok style="' + G + ';font-size:14px;padding:10px 22px">OK</button>' : '') + '<button type="button" data-back style="' + B + ';font-size:14px;padding:10px 18px">Send back with the note</button></div></div>' : p.by ? '<div style="margin-top:12px;color:#64748b">' + (p.status === 'back' ? 'Sent back by ' : 'OK’d by ') + esc(p.by) + (p.note ? ' — ' + esc(p.note) : '') + '</div>' : '');
    Array.prototype.forEach.call(m.body.querySelectorAll('[data-f]'), function(b){ b.onclick = function(){ var f = p.files[+b.getAttribute('data-f')]; S.jobs['~'] = { files: [f] }; if (W._gcOpenRef) W._gcOpenRef(f.ref, f.name); }; });
    var act = function(op){ var note = s((m.body.querySelector('[data-note]') || {}).value), er = m.body.querySelector('[data-err]'); if (op === 'back' && note.length < 3) { er.textContent = 'Write what to fix — the sub sees it.'; return; } er.textContent = '';
      ask({ op: op, id: id, v: p.v, note: note }).then(function(j){ if (!j || !j.ok) { er.textContent = (j && j.error) || 'Not saved — try again.'; return; } m.close(); toast(op === 'ok' ? 'OK’d — ' + p.sub + ', week ending ' + C.mdy(p.week) : 'Sent back — ' + p.sub + ' sees your note'); load(p.pid, true); }); };
    var y = m.body.querySelector('[data-ok]'), n = m.body.querySelector('[data-back]'); if (y) y.onclick = function(){ act('ok'); }; if (n) n.onclick = function(){ act('back'); };
  });
}
/* a week they have not signed yet, as it stands in their portal */
function soFar(m, p){
  var J = proj(p.pid) || {}; m.body.innerHTML = '<div style="margin-bottom:10px"><b>' + esc(p.sub) + '</b>, week ending <b>' + esc(C.mdy(p.week)) + '</b><br>' + esc(J.name || '') + '</div><div data-db-sofar="1" style="background:#F1F5F9;border-radius:8px;padding:8px 10px;margin-bottom:10px">Not signed yet. This is what is saved in their portal right now.<br>' + prog(p) + '</div>' + (arr(p.rows).length ? sheetTable(p.rows, C.weekDays(p.week)) : '') +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' + (arr(p.rows).length ? '<button type="button" data-pdf style="' + B + '">Open it as a PDF</button>' : '') + arr(p.files).map(function(f, i){ return '<button type="button" data-f="' + i + '" style="' + B + '">Open photo ' + (i + 1) + '</button>'; }).join('') + '</div>';
  var y = m.body.querySelector('[data-pdf]'); if (y) y.onclick = function(){ ask({ op: 'draft-pdf', id: p.id }).then(function(j){ if (j && j.ok) W.open(j.url, '_blank', 'noopener'); else toast((j && j.error) || 'It did not open.'); }); };
  Array.prototype.forEach.call(m.body.querySelectorAll('[data-f]'), function(b){ b.onclick = function(){ var f = p.files[+b.getAttribute('data-f')]; S.jobs['~'] = { files: [f] }; if (W._gcOpenRef) W._gcOpenRef(f.ref, f.name); }; });
}
/* ── 7. one button: everything that week needs (owner 12/23) ── */
function weekBox(pid, week){
  if (!sees() && !jobPm(pid)) return toast('Payroll papers are for the office, admins and the job’s PM.');
  var pm = !sees(), m = modal('Send week ending ' + C.mdy(week)), V = { to: null, why: '', bill: true, msg: '' }, P = null, dead = function(){ return !D.body.contains(m.el); };
  m.body.innerHTML = '<div style="color:#64748b">Looking at what is in…</div>';
  var look = function(msg){ if (dead()) { S.wk = null; return; } ask({ op: 'week-plan', pid: pid, week: week }).then(function(j){ if (dead()) return; if (!j || !j.ok) { m.body.innerHTML = '<div style="color:#991B1B">' + esc((j && j.error) || 'It did not open — try again.') + '</div>'; return; } V.msg = msg || ''; P = j; draw(); }); };
  S.wk = { pid: s(pid), again: function(){ if (dead()) { S.wk = null; return; } if (!V.busy) { keep(); look(V.msg); } } };
  function keep(){ var t = m.body.querySelector('[data-to]'), y = m.body.querySelector('[data-why]'), b = m.body.querySelector('[data-bill]'); if (t) V.to = t.value; if (y) V.why = y.value; if (b) V.bill = b.checked; }
  function mark(st){ return '<span aria-hidden="true" style="flex:0 0 20px;font-weight:700;color:' + (st === 'missing' ? '#B45309' : st === 'none' ? '#64748b' : '#166534') + '">' + (st === 'missing' ? '✕' : st === 'none' ? '–' : '✓') + '</span>'; }
  function draw(){
    var miss = P.items.filter(function(x){ return x.state === 'missing'; }), ready = P.items.filter(function(x){ return x.state === 'ready'; }), to = V.to == null ? P.to.email : V.to, any = ready.length || (P.bill && miss.length), waits = P.handed && P.handed.askedBy;
    m.body.innerHTML = '<div style="margin-bottom:8px;color:#475569">' + esc([P.po, P.name].filter(Boolean).join(' ')) + '</div>' + (P.handed ? '<div style="margin-bottom:8px">' + sentLine(P.handed) + '</div>' : '') + '<div data-wk-list="1">' + P.items.map(function(x){
      return '<div data-wk-item="' + esc(x.id || 'own') + '" data-state="' + x.state + '" style="display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e5e7eb;padding:8px 0">' + mark(x.state) + '<span style="flex:1 1 auto;min-width:0"><b>' + esc(x.who) + '</b><br><span style="font-size:12px;color:' + (x.state === 'missing' ? '#92400E' : '#64748b') + '">' + esc(x.state === 'missing' ? 'Missing: ' + x.why : x.what) + (x.ask ? '. Asked again ' + esc(C.mdy(x.ask.at)) : '') + '</span></span>' +
        (x.state !== 'missing' ? '' : x.own ? (pm ? '' : '<button type="button" data-wk-own="' + esc(x.id) + '" data-st="' + esc(x.status) + '" style="' + B + '">Fill it out</button>') : x.status === 'signed' ? (pm ? '' : '<button type="button" data-db-review="' + esc(x.id) + '" style="' + B + '">Check it</button>') : '<button type="button" data-wk-ask="' + esc(x.id) + '"' + (V['a' + x.id] ? ' disabled' : '') + ' style="' + B + '">' + (V['a' + x.id] ? 'Asked' : 'Ask them again') + '</button>') + '</div>'; }).join('') +
      (P.bill ? '<label data-wk-bill="1" style="display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e5e7eb;padding:8px 0;cursor:pointer"><input type="checkbox" data-bill' + (V.bill ? ' checked' : '') + ' style="flex:0 0 18px;width:18px;height:18px;margin:1px 2px 0 0"><span><b>' + esc(P.bill.name) + '</b><br><span style="font-size:12px;color:#64748b">In the same e-mail, to ' + esc(txt(P.bill.to).join(', ') || 'nobody yet') + '</span>' + (P.bill.error ? '<br><span style="font-size:12px;color:#991B1B">' + esc(P.bill.error) + '</span>' : '') + '</span></label>'
        : '<div style="display:flex;gap:8px;border-top:1px solid #e5e7eb;padding:8px 0">' + mark(P.billSent ? 'sent' : 'none') + '<span style="font-size:13px;color:#64748b">' + (P.billSent ? esc(P.billSent.name) + (P.billSent.out ? ' went out ' + esc(C.mdy(P.billSent.at)) : ' is on its way') : 'No invoice or pay application waits for this week. The papers go by themselves.') + '</span></div>') + '</div>' +
      (any && !waits ? '<label style="display:block;border-top:1px solid #e5e7eb;padding-top:10px;font-size:12px;color:#475569">' + (P.bill && V.bill ? 'Copy with the payroll papers to' : 'Goes to') + '<input data-to type="email" value="' + esc(to) + '" placeholder="payroll@example.gov" style="' + IN + ';font-size:16px;margin-top:3px"></label>' + (P.to.email ? '' : '<div data-wk-needto="1" style="font-size:12px;color:#92400E;margin-top:3px">No address is saved on this job. Type it once; it is kept.</div>') +
        (miss.length ? '<label data-wk-without="1" style="display:block;margin-top:10px;font-size:12px;color:#92400E">Send without ' + esc(miss.map(function(x){ return x.who; }).join(', ')) + '? Say why (kept on the job)<textarea data-why rows="2" style="' + IN + ';font-size:16px;margin-top:3px">' + esc(V.why) + '</textarea></label>' : '') : '') +
      '<div data-err role="alert" style="color:#991B1B;min-height:20px;margin-top:8px">' + esc(V.msg) + '</div>' + (waits ? '<div>It waits for the office in Approvals.</div>' : !any ? '<div style="color:#64748b">' + (P.handed && P.handed.state === 'sent' && !miss.length ? 'Everything for this week was handed in.' : 'Nothing is ready to send yet.') + '</div>' : '<button type="button" data-send style="' + G + ';font-size:16px;padding:13px 18px;width:100%">' + (pm ? 'Send to the office for approval' : miss.length ? 'Send without them' : 'Send') + '</button>');
    Array.prototype.forEach.call(m.body.querySelectorAll('[data-wk-ask]'), function(b){ b.onclick = function(){ var id = b.getAttribute('data-wk-ask'); b.disabled = true; b.textContent = 'Asking…'; ask({ op: 'week-ask', pid: pid, id: id }).then(function(j){ if (!j || !j.ok) { b.disabled = false; b.textContent = 'Ask them again'; m.body.querySelector('[data-err]').textContent = (j && j.error) || 'Not asked — try again.'; return; } V['a' + id] = 1; b.textContent = 'Asked'; toast('It shows in their portal. No text and no e-mail.'); }); }; });
    Array.prototype.forEach.call(m.body.querySelectorAll('[data-wk-own]'), function(b){ b.onclick = function(){ var id = b.getAttribute('data-wk-own'); if (b.getAttribute('data-st') !== 'none') return ownForm(id); ask({ op: 'open', pid: pid, subId: 'OWN', week: week }).then(function(j){ if (!j || !j.ok) { m.body.querySelector('[data-err]').textContent = (j && j.error) || 'Not opened — try again.'; return; } ownForm(id); }); }; });
    var bc = m.body.querySelector('[data-bill]'); if (bc) bc.onchange = function(){ keep(); draw(); };
    var go = m.body.querySelector('[data-send]'); if (go) go.onclick = function(){
      keep(); var er = m.body.querySelector('[data-err]'), t2 = low(V.to), why = s(V.why); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t2)) { er.textContent = 'Type the e-mail address it goes to.'; return; } if (miss.length && why.length < 3) { er.textContent = 'Say why it goes without them.'; return; }
      go.disabled = true; go.textContent = 'Sending…'; er.textContent = ''; V.busy = true;
      ask({ op: 'week-send', pid: pid, week: week, to: t2, why: why, bill: P.bill ? V.bill : false, seen: miss.map(function(x){ return x.id; }) }).then(function(j){
        V.busy = false; if (!j || !j.ok) { if (j && j.changed) { look(j.error); return; } go.disabled = false; go.textContent = 'Try again'; er.textContent = (j && j.error) || 'Not sent — try again.'; return; }
        S.wk = null; m.close(); toast(j.waiting ? 'The office has it in Approvals now' : j.already ? 'This week was handed in already' : 'Sent. Week ending ' + C.mdy(week) + ' is handed in'); load(pid, true); }); };
  }
  look();
}
/* ── 8. every Davis-Bacon job, one week: a card at the top of Invoices (office / admins) ── */
var O = { v: null, at: 0, busy: null, week: '', bad: '' }, OCH = { waiting: ['Waiting', '#FEF3C7', '#92400E'], ready: ['All in', '#DCFCE7', '#166534'], asked: ['In Approvals', '#DBEAFE', '#1E40AF'], handed: ['Handed in', '#DCFCE7', '#166534'], none: ['Nothing yet', '#F1F5F9', '#475569'] };
function loadWeek(force){ if (O.busy || !sees() || (!force && O.at && Date.now() - O.at < 60000)) return O.busy; O.busy = ask({ op: 'week-list', week: O.week || undefined }).then(function(j){ O.busy = null; O.at = Date.now(); if (j && j.ok) { O.v = j; O.bad = ''; } else O.bad = (j && j.error) || 'It did not load.'; weekCard(); }); return O.busy; }
function weekCard(){
  var el = D.getElementById('gcdb-week'), h1 = Array.prototype.filter.call(D.querySelectorAll('main h1'), function(h){ return s(h.textContent) === 'Invoices' && h.getClientRects().length; })[0], host = h1 && h1.parentNode && h1.parentNode.parentNode;
  if (!host || !host.parentNode || !sees() || !arr(crm().projects).some(function(p){ return stateOf(p).on; })) { if (el) el.remove(); return; }
  if (!el || el.parentNode !== host.parentNode) { if (el) el.remove(); el = D.createElement('div'); el.id = 'gcdb-week'; host.parentNode.insertBefore(el, host.nextSibling); if (!O.busy && Date.now() - O.at > 15000) loadWeek(true); }
  if (!O.v) { if (O.bad && !el.__html) { el.__html = 'x'; el.innerHTML = '<div style="color:#991B1B;font-size:13px;padding:6px 0">Davis-Bacon payroll: ' + esc(O.bad) + '</div>'; } return; }
  var w = O.v.week, html = '<div style="border:1px solid #d1d5db;border-left:4px solid #166534;background:#fff;color:#1f2937;border-radius:10px;padding:10px 12px;margin:10px 0;font-size:13px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:14px">Davis-Bacon payroll, week ending ' + esc(C.mdy(w)) + '</b><span style="flex:1"></span><button type="button" data-db-ow="' + C.addDays(w, -7) + '" style="' + B + '">‹ Week before</button>' + (w < O.v.last ? '<button type="button" data-db-ow="' + C.addDays(w, 7) + '" style="' + B + '">Week after ›</button>' : '') + '</div>' +
    (arr(O.v.jobs).map(function(j){ var c = OCH[j.state] || OCH.none; return '<div data-db-ojob="' + esc(j.pid) + '" data-state="' + esc(j.state) + '" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-top:1px solid #e5e7eb;padding:8px 0"><span style="flex:1 1 220px;min-width:0"><b>' + esc([j.po, j.name].filter(Boolean).join(' ')) + '</b><br><span style="font-size:12px;color:' + (j.state === 'waiting' ? '#92400E' : '#64748b') + '">' + (j.waiting.length ? 'Waiting on ' + esc(j.waiting.map(function(x){ return x.who + ' (' + x.why + ')'; }).join(', ')) : j.state === 'ready' ? 'Everything is in' : j.state === 'none' ? 'Nothing for this week' : '') + (j.handed ? (j.waiting.length ? '<br>' : '') + sentLine(j.handed) : '') + '</span></span><span style="background:' + c[1] + ';color:' + c[2] + ';border-radius:999px;padding:2px 9px;font-weight:700;font-size:11px;white-space:nowrap">' + c[0] + '</span>' + (j.state === 'none' ? '' : sendBtn(j.pid, w, j.state === 'ready', j.state === 'handed' || j.state === 'asked')) + '</div>'; }).join('') || '<div style="color:#64748b;padding:8px 0">No Davis-Bacon job is active.</div>') + '</div>';
  if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
}
/* ── 5. our own payroll ── */
function pad(){   /* sign with a finger or the mouse: 600×200 */
  var c = D.createElement('canvas'), st = [], cur = null, g; c.width = 600; c.height = 200; c.style.cssText = 'width:100%;max-width:600px;aspect-ratio:3/1;border:1px solid #cbd5e1;border-radius:8px;background:#fff;touch-action:none;display:block'; c.setAttribute('data-own-pad', '1'); g = c.getContext('2d'); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = '#111827';
  var at = function(e){ var r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 6000 / r.width) / 10, Math.round((e.clientY - r.top) * 2000 / r.height) / 10]; };
  c.addEventListener('pointerdown', function(e){ e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) {} cur = [at(e)]; st.push(cur); }); c.addEventListener('pointermove', function(e){ if (!cur) return; var p = at(e), q = cur[cur.length - 1]; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0], p[1]); g.stroke(); cur.push(p); }); ['pointerup', 'pointercancel'].forEach(function(k){ c.addEventListener(k, function(){ cur = null; }); });
  return { el: c, strokes: function(){ return st; }, clear: function(){ st = []; cur = null; g.clearRect(0, 0, 600, 200); } };
}
var IN = 'width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:7px;padding:7px 8px;font:13px Arial;background:#fff;color:#1f2937', LB = 'display:block;font-size:11px;color:#64748b';
function ownForm(id){
  if (!sees()) return toast('Payroll papers are for the office and admins.');
  var m = modal('Our own payroll', true), pid = s(id).split('|').slice(0, -2).join('|'); m.body.innerHTML = '<div style="color:#64748b">Reading the time clock…</div>'; ask({ op: 'own-get', id: id }).then(draw);
  function openPdf(){ ask({ op: 'packet', id: id }).then(function(p){ var f = arr(p && p.files)[0]; if (!f) return toast('The PDF is not there.'); S.jobs['~'] = { files: [f] }; if (W._gcOpenRef) W._gcOpenRef(f.ref, f.name); }); }
  function draw(o){
    if (!o || !o.ok) { m.body.innerHTML = '<div style="color:#991B1B">' + esc((o && o.error) || 'It did not open — try again.') + '</div>'; return; }
    var J = proj(o.pid) || {}, done = o.status === 'ok', fld = function(w, f, label, mode){ return '<label style="' + LB + '">' + label + '<input data-own="' + f + '" value="' + esc(w[f]) + '" inputmode="' + mode + '"' + (f === 'last4' ? ' maxlength="4"' : '') + ' style="' + IN + '"></label>'; };
    var h = '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:10px"><div><b>' + esc(o.company) + '</b><br>' + esc(J.name || '') + '</div><div>Week ending <b>' + esc(C.mdy(o.week)) + '</b><br>Payroll no. ' + esc(o.payrollNo) + '</div><div>' + chip(o) + (done ? '<br>Signed by ' + esc(o.signer) : '') + '</div></div>' + sheetTable(arr(o.rows).map(function(r){ return r.cls ? r : Object.assign({}, r, { cls: 'Needs info' }); }), o.days);
    if (done) { m.body.innerHTML = h + '<div style="display:flex;gap:8px;margin-top:12px"><button type="button" data-pdf style="' + B + '">Open the signed papers (PDF)</button>' + (o.admin ? '<button type="button" data-redo style="' + B + '">Correct it</button>' : '') + '</div>'; m.body.querySelector('[data-pdf]').onclick = openPdf; var rd = m.body.querySelector('[data-redo]'); if (rd) rd.onclick = function(){ ask({ op: 'own-redo', id: id }).then(function(j){ if (!j || !j.ok) return toast((j && j.error) || 'Not opened — try again.'); load(pid, true); ask({ op: 'own-get', id: id }).then(draw); }); }; return; }
    h += txt(o.notes).map(function(n){ return '<div style="color:#475569;font-size:12px;margin-top:6px">' + esc(n) + '</div>'; }).join('') + arr(o.workers).map(function(w){ var r = arr(o.rows).filter(function(x){ return x.key === w.key; })[0] || {}; return '<div data-own-w="' + esc(w.key) + '" style="border-top:1px solid #e5e7eb;margin-top:10px;padding-top:8px"><b>' + esc(r.name) + '</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-top:4px"><label style="' + LB + '">Classification<select data-own="cls" style="' + IN + '"><option value="">Pick one</option>' + txt(o.classes).map(function(c){ return '<option' + (c === w.cls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' + fld(w, 'last4', 'Last 4 of SSN', 'numeric') + (w.kind === 'w2' ? fld(w, 'exempt', 'Exemptions', 'numeric') : '') + fld(w, 'fica', 'FICA (ADP)', 'decimal') + fld(w, 'wh', 'Withholding (ADP)', 'decimal') + fld(w, 'other', 'Other deduction', 'decimal') + fld(w, 'otherWhat', 'What is it?', 'text') + '</div></div>'; }).join('') +
      '<div style="border-top:1px solid #e5e7eb;margin-top:10px;padding-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px"><label style="' + LB + '">Fringe benefits<select data-ownf="fringe" style="' + IN + '"><option value="">Pick one</option><option value="cash"' + (o.fringe === 'cash' ? ' selected' : '') + '>Paid in cash, in the hourly rate</option><option value="plan"' + (o.fringe === 'plan' ? ' selected' : '') + '>Paid to an approved plan</option></select></label>' + [['plan', 'Name of the plan'], ['exceptions', 'Exceptions'], ['remarks', 'Remarks'], ['payrollNo', 'Payroll no.']].map(function(f){ return '<label style="' + LB + '">' + f[1] + '<input data-ownf="' + f[0] + '" value="' + esc(o[f[0]]) + '" style="' + IN + '"></label>'; }).join('') + '</div>' +
      (txt(o.problems).length ? '<div data-own-left="1" style="background:#FEF3C7;border:1px solid #D97706;color:#78350F;border-radius:8px;padding:8px 10px;margin-top:12px"><b>Still missing (' + o.problems.length + ')</b>' + o.problems.map(function(x){ return '<div>' + esc(x) + '</div>'; }).join('') + '</div>' : '') +
      '<div data-err style="color:#991B1B;min-height:18px;margin-top:6px"></div><button type="button" data-save style="' + G + '">Save</button>' +
      (txt(o.problems).length ? '' : !o.admin ? '<p style="color:#64748b">Everything is filled in. An admin signs it.</p>' : '<div data-own-sign="1" style="border-top:1px solid #e5e7eb;margin-top:12px;padding-top:10px"><b>Sign</b><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0"><label style="' + LB + '">Your full name<input data-n style="' + IN + '" value="' + esc(me().name) + '"></label><label style="' + LB + '">Your title<input data-t style="' + IN + '"></label></div>' + (o.approved ? '' : '<label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-hrs> Payroll for this week is not approved yet. I checked these hours.</label>') + '<label style="display:flex;gap:8px;margin:6px 0;line-height:1.4"><input type="checkbox" data-ag> I pay or supervise the pay of these people. Everyone was paid the full wages earned with no money given back and no deductions except the ones shown; the payroll is correct and complete, the rates are not less than the wage determination, and the classifications match the work done.</label><div data-pad></div><div style="display:flex;gap:8px;margin-top:8px"><button type="button" data-clear style="' + B + '">Clear</button><button type="button" data-sign style="' + G + '">Sign and file it on the job</button></div></div>');
    m.body.innerHTML = h; var er = m.body.querySelector('[data-err]'), P = null, dirty = false; m.body.oninput = function(){ dirty = true; };
    var read = function(){ var b = { op: 'own-save', id: id, people: {} }; Array.prototype.forEach.call(m.body.querySelectorAll('[data-own-w]'), function(x){ var e = b.people[x.getAttribute('data-own-w')] = {}; Array.prototype.forEach.call(x.querySelectorAll('[data-own]'), function(i){ e[i.getAttribute('data-own')] = i.value; }); }); Array.prototype.forEach.call(m.body.querySelectorAll('[data-ownf]'), function(i){ b[i.getAttribute('data-ownf')] = i.value; }); return b; };
    m.body.querySelector('[data-save]').onclick = function(){ er.textContent = 'Saving…'; ask(read()).then(function(j){ if (!j || !j.ok) { er.textContent = (j && j.error) || 'Not saved — try again.'; return; } draw(j); load(pid, true); }); };
    var sb = m.body.querySelector('[data-sign]'); if (!sb) return; P = pad(); m.body.querySelector('[data-pad]').appendChild(P.el); m.body.querySelector('[data-clear]').onclick = P.clear; Array.prototype.forEach.call(m.body.querySelectorAll('[data-own-sign] input'), function(i){ i.addEventListener('input', function(e){ e.stopPropagation(); }); });
    sb.onclick = function(){ if (dirty) { er.textContent = 'Press Save first — something was changed.'; er.scrollIntoView({ block: 'center' }); return; } var hk = m.body.querySelector('[data-hrs]'); sb.disabled = true;
      ask({ op: 'own-sign', id: id, name: m.body.querySelector('[data-n]').value, title: m.body.querySelector('[data-t]').value, agree: m.body.querySelector('[data-ag]').checked, hoursOk: hk ? hk.checked : undefined, strokes: P.strokes() }).then(function(j){ sb.disabled = false; if (!j || !j.ok) { er.textContent = (j && j.error) || 'Not signed — try again.'; er.scrollIntoView({ block: 'center' }); return; } m.close(); toast('Signed and filed on the job'); load(pid, true); }); };
  }
}
/* ── 6. goes with the money ── */
function wk(L, key){ return arr(L).map(function(x){ return '<div style="padding:2px 0">Week ending ' + esc(C.mdy(x.week)) + ' — <b>' + esc(x.who) + '</b> <span style="color:#64748b">' + esc(x[key]) + '</span></div>'; }).join(''); }
/* on the send screen of an invoice / pay app (index.html openPreview): what goes along, what is missing, and the choice */
function sendBox(host, x){
  if (!host || !x || !/^(invoice|final_invoice|pay_app|gcp_payapp_invoice)$/.test(s(x.kind))) return; var p = proj(x.jobId); if (p && !stateOf(p).on && C.cfgOf(p).on === false) return;
  var draw = function(j){
    if (!j || !j.ok) { host.innerHTML = p && stateOf(p).on ? '<div style="margin-top:10px;font-size:13px;color:#991B1B">Certified payroll could not be checked just now. It is checked again when this is sent.</div>' : ''; return; } if (!j.on) { host.innerHTML = ''; return; }
    var go = j.choice && j.choice.go, open = x.status === 'waiting', none = go === 'none', b = function(k, t, on){ return '<button type="button" data-dv-go="' + k + '" style="' + (on ? G : B) + ';font-size:13px;padding:9px 13px">' + t + '</button>'; };
    host.innerHTML = '<div data-dv-send="1" style="margin-top:12px;border:1px solid ' + (j.block ? '#D97706' : '#86a98f') + ';border-left:4px solid ' + (j.block ? '#D97706' : '#166534') + ';background:#fff;color:#1f2937;border-radius:10px;padding:10px 12px;font-size:13px"><b>Certified payroll (Davis-Bacon), weeks up to ' + esc(C.mdy(j.upTo)) + '</b>' +
      (none ? '<div style="margin-top:4px">This goes <b>without</b> the payroll papers — picked by ' + esc(j.choice.by) + '.</div>' : j.ready.length ? '<div style="margin-top:4px">Goes with this e-mail as one PDF' + (j.cc ? ' (copy to ' + esc(j.cc) + ')' : '') + ':</div>' + wk(j.ready, 'what') : '<div style="margin-top:4px;color:#64748b">' + (j.missing.length ? 'Nothing is ready to go with it.' : 'Everything has been handed in already.') + '</div>') +
      (j.missing.length ? '<div data-dv-miss="1" style="margin-top:8px;color:#92400E"><b>Missing</b>' + wk(j.missing, 'why') + '</div>' + (j.block ? '<div style="margin-top:6px"><b>It is not sent until you pick:</b></div>' : '<div style="margin-top:6px;color:#64748b">Picked by ' + esc(j.choice.by) + '</div>') : '') +
      (open && j.canPick && (j.missing.length || j.ready.length) ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' + (j.ready.length && (j.missing.length || none) ? b('ready', j.missing.length ? 'Send with the ones we have' : 'Send them with it', go === 'ready') : '') + b('none', 'Send without the payroll papers', none) + '</div>' : j.block ? '<div style="color:#64748b">The office or an admin picks.</div>' : '') + '<div data-err style="color:#991B1B"></div></div>';
    Array.prototype.forEach.call(host.querySelectorAll('[data-dv-go]'), function(t){ t.onclick = function(){ t.disabled = true; ask({ op: 'send-choice', card: x.id, go: t.getAttribute('data-dv-go') }).then(function(r){ if (!r || !r.ok) { t.disabled = false; host.querySelector('[data-err]').textContent = (r && r.error) || 'Not saved — try again.'; return; } r.canPick = true; draw(r); }); }; });
  };
  ask({ op: 'send-plan', card: x.id }).then(draw);
}
/* a payer with their own website: open the packet, hand it in there, mark it */
function packBox(pid){
  var m = modal('Packet to hand in'); m.body.innerHTML = '<div style="color:#64748b">Putting it together…</div>';
  ask({ op: 'pack', pid: pid }).then(function(j){
    j = j || {}; var miss = arr(j.missing).length ? '<div style="margin-top:8px;color:#92400E"><b>Missing</b>' + wk(j.missing, 'why') + '</div>' : ''; if (!j.ok) { m.body.innerHTML = '<div>' + esc(j.error || 'It did not open — try again.') + '</div>' + miss; return; }
    m.body.innerHTML = '<div>For a payer with their own website. It also goes by itself with the next invoice or pay app you send.</div><div style="margin-top:8px"><b>In it</b>' + wk(j.ready, 'what') + '</div>' + miss + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><a href="' + esc(j.url) + '" target="_blank" rel="noopener" style="' + G + ';text-decoration:none">Open the packet (PDF)</a>' + arr(j.more).map(function(f){ return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener" style="' + B + ';text-decoration:none">' + esc(f.name) + '</a>'; }).join('') + '</div><label style="display:block">Handed it in? Who did it go to?<input data-to style="' + IN + '"></label><div data-err style="color:#991B1B;min-height:18px"></div><button type="button" data-mark style="' + B + '">Mark as handed in</button>';
    m.body.querySelector('[data-mark]').onclick = function(){ var to = s(m.body.querySelector('[data-to]').value), er = m.body.querySelector('[data-err]'); if (to.length < 3) { er.textContent = 'Type who it went to.'; return; } ask({ op: 'pack-sent', pid: pid, to: to, ids: j.ready.map(function(x){ return x.id; }) }).then(function(r){ if (!r || !r.ok) { er.textContent = (r && r.error) || 'Not saved — try again.'; return; } m.close(); toast('Marked as handed in'); load(pid, true); }); };
  });
}
function openWeek(pid){
  var J = S.jobs[pid]; if (!J) return; var m = modal('Open a payroll week'), we = C.weekEnd(S.today || new Date().toISOString().slice(0, 10));
  m.body.innerHTML = '<p style="margin:0 0 10px;color:#475569">A sub’s week shows in their portal at once. No text and no e-mail goes out.</p><label style="display:block;margin-bottom:8px">Sub<br><select data-s style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px">' + arr(J.subs).concat([{ id: 'OWN', name: 'Our own people' }]).map(function(x){ return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label><label style="display:block;margin-bottom:8px">Any day in the week<br><input type="date" data-w value="' + we + '" max="' + we + '" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #cbd5e1;border-radius:8px"></label><div data-err style="color:#991B1B;min-height:18px"></div><button type="button" data-go style="' + G + '">Open it</button>';
  m.body.querySelector('[data-go]').onclick = function(){ ask({ op: 'open', pid: pid, subId: m.body.querySelector('[data-s]').value, week: m.body.querySelector('[data-w]').value }).then(function(j){ if (!j || !j.ok) { m.body.querySelector('[data-err]').textContent = (j && j.error) || 'Not opened — try again.'; return; } m.close(); toast(j.made ? 'Opened in their portal' : 'That week is open already'); load(pid, true); }); };
}
/* ── 4. no paperwork, no pay ── */
var H = { v: null, at: 0, busy: null, bad: false, can: false, today: '' };
function invsAll(){ return arr(crm().invs).concat(arr(crm().invoices)); }
function invById(id){ return invsAll().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function openBill(iv){ return !!iv && iv.type === 'sub' && iv.deleted !== true && !/^(paid|rejected|void|voided)$/i.test(s(iv.status)); }
function wanted(){ var jobs = {}; arr(crm().projects).forEach(function(p){ if (stateOf(p).on) jobs[s(p.id)] = 1; }); return invsAll().some(function(iv){ return openBill(iv) && jobs[s(iv.pid)]; }); }
/* the server's list (names, weeks, where each stands — no pay): read when a pay list is opened, at most every 2 minutes */
function loadHolds(force){
  if (H.busy) return H.busy; if (!(sees() || isPm()) || (!force && (!wanted() || (H.v && Date.now() - H.at < 120000)))) return Promise.resolve(H);
  return H.busy = ask({ op: 'holds' }).then(function(j){ H.busy = null; H.at = Date.now(); if (j && j.ok) { H.v = j.holds || {}; H.can = !!j.canRelease; H.today = j.today; H.bad = false; } else H.bad = true; paint(); return H; });
}
function supplier(iv){ try { return !!(W._gcIsSupplierInv && W._gcIsSupplierInv(iv)); } catch (e) { return false; } }
/* → [{ week, status, id }] | null (still reading / unreadable) — 'notlisted' = their name is not on the job's Subs list */
function weeksOf(iv){
  var pid = s(iv && iv.pid), p = proj(pid); if (!pid || !iv || supplier(iv)) return []; if (!H.v) { if (!p || !stateOf(p).on) return []; loadHolds(); return null; }
  var J = H.v[pid]; if (!J) return []; var n = low(iv.sub || iv.vendor), id = s(iv.subId), k = J.subs[id] ? id : Object.keys(J.subs).filter(function(x){ return n && low(J.subs[x].name) === n; })[0], me = k && J.subs[k], date = C.ymd(iv.recvDate || iv.date) || H.today;
  if (!me) return J.first && date >= J.first ? [{ week: '', status: 'notlisted', id: '' }] : [];
  return C.billHold({ packets: me.weeks, first: me.first, date: date, today: H.today }).map(function(w){ return { week: w.week, status: w.status, id: pid + '|' + k + '|' + w.week }; });
}
function weekLine(x){ return x.status === 'notlisted' ? 'they are not on this job’s Subs list, so no payroll was asked' : 'week ending ' + C.mdy(x.week) + ' (' + C.statusWord(x.status) + ')'; }
function payHold(iv){ if (!openBill(iv)) return ''; var L = weeksOf(iv); if (!L) return H.bad ? 'certified payroll could not be checked — reload the page' : 'checking the certified payroll…'; return L.length ? 'certified payroll: ' + L.slice(0, 4).map(weekLine).join(', ') + (L.length > 4 ? ' and ' + (L.length - 4) + ' more' : '') : ''; }
/* a pay button on a held bill: true = stopped (the box says why) */
function stop(id){
  var iv = invById(id), why = payHold(iv); if (!why) return false; var L = weeksOf(iv) || [], m = modal('Pay is on hold — ' + s(iv.sub || iv.vendor));
  m.body.innerHTML = '<p style="margin:0 0 8px">Davis-Bacon job: this bill can’t be paid until the payroll papers are in and OK’d.</p>' + (L.length ? L.map(function(x){ return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid #e5e7eb;padding:7px 0"><span style="flex:1">' + esc(weekLine(x)) + '</span>' + (x.status === 'signed' ? '<button type="button" data-db-review="' + esc(x.id) + '" style="' + G + '">Check it</button>' : '') + (H.can && x.id ? '<button type="button" data-db-rel="' + esc(x.id) + '" data-name="' + esc(s(iv.sub || iv.vendor)) + '" style="' + B + '">Release…</button>' : '') + '</div>'; }).join('') : '<p>' + esc(why) + '</p>') +
    '<p style="color:#64748b;margin:8px 0 0">' + (H.can ? 'An admin can release a week without the papers; the reason is kept.' : 'The sub sees the same in their portal. Only an admin can release it without the papers.') + '</p>'; return true;
}
function releaseBox(id, name){
  var m = modal('Release pay without the payroll papers?'), w = s(id).split('|').pop();
  m.body.innerHTML = '<p style="margin:0 0 8px"><b>' + esc(name) + '</b>, week ending ' + esc(C.mdy(w)) + '. Your name, the time and the reason are kept on the job.</p><textarea data-why rows="3" placeholder="Reason" style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:8px;font:14px Arial"></textarea><div data-err style="color:#991B1B;min-height:18px"></div><button type="button" data-y style="' + G + '">Release this week</button>';
  m.body.querySelector('[data-y]').onclick = function(){ var why = s(m.body.querySelector('[data-why]').value), er = m.body.querySelector('[data-err]'); if (why.length < 3) { er.textContent = 'Type a short reason — it is kept.'; return; }
    ask({ op: 'release', id: id, why: why }).then(function(j){ if (!j || !j.ok) { er.textContent = (j && j.error) || 'Not saved — try again.'; return; } Array.prototype.forEach.call(D.querySelectorAll('[data-gcdb-modal]'), function(x){ x.remove(); }); toast('Released — the reason is on the job'); loadHolds(true); load(s(id).split('|').slice(0, -2).join('|'), true); }); };
}
/* a PM sees which subs' pay waits on his job (no pay numbers) */
function pmPanel(pid){ var J = H.v && H.v[pid]; if (!J) return ''; var L = []; Object.keys(J.subs).forEach(function(k){ var x = J.subs[k], w = C.billHold({ packets: x.weeks, first: x.first, date: H.today, today: H.today }); if (w.length) L.push('<div><b>' + esc(x.name) + '</b>: ' + w.map(function(y){ return esc(weekLine(y)); }).join(', ') + '</div>'); });
  return L.length ? '<div style="border:1px solid #D97706;background:#FFFBEB;color:#78350F;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:13px"><b>Davis-Bacon payroll still to come in — these subs can’t be paid until it is</b>' + L.join('') + '</div>' : ''; }

D.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('[data-db-review],[data-db-openwk],[data-db-stop],[data-db-rel],[data-db-own],[data-db-pack],[data-db-sentf],[data-db-week],[data-db-ow]') : null; if (!t) return; ev.preventDefault(); ev.stopPropagation(); if (t.hasAttribute('data-db-week')) weekBox(t.getAttribute('data-pid'), t.getAttribute('data-db-week')); else if (t.hasAttribute('data-db-ow')) { O.week = t.getAttribute('data-db-ow'); t.disabled = true; loadWeek(true); } else if (t.hasAttribute('data-db-pack')) packBox(t.getAttribute('data-db-pack')); else if (t.hasAttribute('data-db-sentf')) ask({ op: 'sent-file', pid: t.getAttribute('data-pid'), ref: t.getAttribute('data-db-sentf') }).then(function(j){ if (j && j.ok) W.open(j.url, '_blank', 'noopener'); else toast((j && j.error) || 'It did not open.'); }); else if (t.hasAttribute('data-db-own')) ownForm(t.getAttribute('data-db-own')); else if (t.hasAttribute('data-db-stop')) stop(t.getAttribute('data-db-stop')); else if (t.hasAttribute('data-db-rel')) releaseBox(t.getAttribute('data-db-rel'), t.getAttribute('data-name')); else if (t.hasAttribute('data-db-review')) review(t.getAttribute('data-db-review'), t.hasAttribute('data-draft')); else openWeek(t.getAttribute('data-db-openwk')); }, true);
function hash(){ var k = /[#&]davisweek=([^&]+)/.exec(s(W.location.hash)); if (k) { var q = ''; try { q = decodeURIComponent(k[1]); } catch (e) {} try { W.history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} if (/\|\d{4}-\d\d-\d\d$/.test(q)) weekBox(q.slice(0, q.lastIndexOf('|')), q.slice(q.lastIndexOf('|') + 1)); return; }
  var m = /[#&]davis=([^&]+)/.exec(s(W.location.hash)); if (!m) return; var id = ''; try { id = decodeURIComponent(m[1]); } catch (e) {} try { W.history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} if (id) review(id); }
W.addEventListener('hashchange', hash);
D.addEventListener('visibilitychange', function(){ again(5000); }); W.addEventListener('focus', function(){ again(15000); }); W.addEventListener('gc-sync-updated', function(){ again(45000); });
var pend = false; function NMO(){ var M = W.MutationObserver, g = new M(function(){}), N = g._n && g._n.constructor; return typeof N === 'function' ? N : M; }   /* the browser's own: the page's wrapped one stands still while its "typing" flag is up, and the box stayed away */
try { new (NMO())(function(){ if (pend) return; pend = true; ST.call(W, function(){ pend = false; try { paint(); } catch (e) {} }, 400); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) {}
/* once after sign-in: is anything Davis-Bacon? then one read (files what was signed since) */
var tries = 0; (function first(){ if (!arr(crm().projects).length || !s(me().email)) { if (++tries < 40) ST.call(W, first, 3000); return; } hash(); if (sees() && arr(crm().projects).some(function(p){ return stateOf(p).on; })) ST.call(W, loadAll, 9000); })();

W._gcDavis = { shows: shows, sendBox: sendBox, packBox: packBox, on: function(p){ return !!p && stateOf(p).on; }, stateOf: stateOf, canSet: canSet, proj: proj, ask: ask, load: load, loadAll: loadAll, loadWeek: loadWeek, weekBox: weekBox, review: review, modal: modal, sheetTable: sheetTable, paint: paint, esc: esc, payHold: payHold, stop: stop, loadHolds: loadHolds, isAdmin: isAdmin, isOffice: isOffice, sees: sees, toast: toast, S: S, css: { B: B, G: G } };
try { console.log('[GC] Davis-Bacon payroll papers (patch DAVIS): _gcDavis'); } catch (e) {}
})();
