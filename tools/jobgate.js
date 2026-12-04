/* ============================================================================
   GrayCo — START-OF-WORK GATES (patch ESTFLOW part 3).   tools/jobgate.js → the gc-patch-jobgate script

   Owner 12/4:
   • Environmental (lead / asbestos): "there are certain documents they have to sign to do work." The customer signs the state- and
     federally-required forms before work starts. GrayCo never writes that text: an admin uploads each OFFICIAL form once in
     Company documents → ☣️ Environmental required forms (optional EXTRAS — the default forms are the ☣️ Lead & asbestos papers, patch ESTFIX), each
     with "must be signed by the customer before work starts". On every environmental job:
       – the 📄 Paperwork packet lists them (⬇ / 🖨 for a wet signature) and the job's portal gets them to sign with the proposal
         (portal-sign, portal only — nothing e-mailed);
       – "⬆ Signed copy" files a wet-signed copy on the job;
       – until every must-sign form is signed: "⛔ Required environmental forms not signed (2 of 3)" on the job page, "Do not start —
         forms not signed" in GrayCo Field for the crew and super, and the same inline warning when a start date is set or the job
         is moved to active. An admin can override with a reason (logged on the job).
   • New construction: "20% initial deposit due before work commences" — until draw 1 (the 20% deposit) is paid: "⛔ Deposit not
     paid — don't start" (same places, same admin override).
   These gates are separate from the contract: the job turns green when the contract is signed (unchanged).
   Inline only — no popups. Nothing is sent to the customer from here except the portal post (no e-mail / text).
   API: window._gcJobGate = { gates(p), slots(), forms(), mustSign(id), setMust(id, on), override(pid, gate, why), place(),
        postForms(pid), signedWet(pid, slot, file), folderExtra(), status(pid) }
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
if (W.__GC_PATCH_JOBGATE__) return; W.__GC_PATCH_JOBGATE__ = true;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC JOBGATE]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co', KEY = 'gc_env_forms', LS = 'gc_env_forms_v1', SIGN_FN = '/.netlify/functions/portal-sign';

/* ── the slots (titles only — no legal text; the owner uploads the official forms) ── */
var SLOTS = [['envf_rrp', 'EPA lead pamphlet acknowledgment (Renovate Right receipt)'], ['envf_lbp', 'Lead-based paint disclosure'],
  ['envf_asb', 'Asbestos notification / consent'], ['envf_state', 'State notification form']];
var S = { cfg: null, req: {}, busy: {}, log: [], loading: false };
function lsGet(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || SB).replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: SB, k: '' }; } }
function kvRead(){
  var c = creds(), h = c.k ? { apikey: c.k, Authorization: 'Bearer ' + c.k } : {};
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value&key=eq.' + KEY, { headers: h, cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ if (!Array.isArray(rows)) return undefined; var v = rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; });
}
function kvWrite(v){
  var c = creds(), h = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; }
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: KEY, value: v, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
}
function cfg(){ return S.cfg || lsGet(LS) || { mustSign: {}, extra: [] }; }
function load(){ if (S.loading) return; S.loading = true; kvRead().then(function(v){ if (v && typeof v === 'object') { S.cfg = v; lsSet(LS, v); } S.loading = false; place(); }); }

function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var m = myEmail(); return arr(C().users).filter(function(u){ return m && low(u.email) === m; })[0] || null; }
function myName(){ var u = me(); return u ? s(u.name) : myEmail(); }
function myRole(){ if (isAdmin()) return 'admin'; var u = me(); var r = ''; try { r = W._gcEstTpl && W._gcEstTpl.roleOf ? W._gcEstTpl.roleOf(u) : ''; } catch (e) {} if (r === 'owner') return 'admin'; if (/super/i.test(s(u && (u.role + ' ' + (u.title || ''))))) return 'super'; return r || 'other'; }
function proj(pid){ pid = s(pid); return arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || null; }
function kind(p){ try { return W._gcEstTpl && W._gcEstTpl.kindOf ? W._gcEstTpl.kindOf(p, null) : ''; } catch (e) { return ''; } }

function allSlots(){ return SLOTS.map(function(x){ return { id: x[0], title: x[1] }; }).concat(arr(cfg().extra).filter(function(x){ return s(x.id) && s(x.title) && !x.archived; }).map(function(x){ return { id: s(x.id), title: s(x.title) }; })); }
function mustSign(id){ var m = cfg().mustSign || {}; return m[id] !== false; }
/* Company documents → ☣️ Environmental required forms (patch ESTFLOW anchor in the company library's entries()) */
function slots(){ return allSlots().map(function(x){ return { id: x.id, folder: 'envreq', title: x.title, desc: 'Owner to upload the official form.' + (mustSign(x.id) ? ' The customer signs it before work starts on every environmental job.' : ' Given to the customer (no signature needed before the start).'), kind: 'legal', expiry: false, access: 'all', shareGc: false, required: true, envreq: true }; }); }
function libDocs(){ try { var st = W._gcCompanyLib && W._gcCompanyLib.state ? W._gcCompanyLib.state() : null; if (st && st.docs == null && !S.libAsked && W._gcCompanyLib.refresh) { S.libAsked = true; Promise.resolve(W._gcCompanyLib.refresh()).then(function(){ place(); }, function(){}); } return arr(st && st.docs).filter(function(d){ return d.current !== false && !d.removed; }); } catch (e) { return []; } }
/* the uploaded forms (one per slot, the newest) */
function forms(){
  var L = libDocs(); return allSlots().map(function(x){ var d = L.filter(function(r){ return s(r.slot) === x.id; }).sort(function(a, b){ return a.at < b.at ? 1 : -1; })[0]; return d ? { id: x.id, title: x.title, docId: s(d.id), ref: s(d.ref), name: s(d.name) || x.title, must: mustSign(x.id) } : null; }).filter(Boolean);
}
function setMust(id, on){ if (!isAdmin()) return Promise.resolve(false); var c = JSON.parse(JSON.stringify(cfg())); c.mustSign = c.mustSign || {}; c.mustSign[id] = !!on; c.by = myName(); c.updatedAt = nowIso(); S.cfg = c; lsSet(LS, c); return kvWrite(c); }
function addSlot(title){ if (!isAdmin() || !s(title)) return Promise.resolve(false); var c = JSON.parse(JSON.stringify(cfg())); c.extra = arr(c.extra).concat([{ id: 'envf_x' + Date.now().toString(36), title: s(title).slice(0, 120), by: myName(), at: nowIso() }]); S.cfg = c; lsSet(LS, c); return kvWrite(c); }
function folderExtra(){
  var F = forms(), up = F.length;
  var h = '<div class="row" data-jg-folder="1"><div class="t">☣️ Required before work starts on every environmental job</div><div class="w">Upload the OFFICIAL form in each slot below (GrayCo does not write this wording). Ticked forms go into the job\'s 📄 Paperwork and the customer\'s portal to sign; until they are signed the job shows "⛔ Required environmental forms not signed" and GrayCo Field says "Do not start".' + (up ? '' : ' <b>No forms uploaded yet — owner to upload the official forms.</b>') + '</div>';
  h += allSlots().map(function(x){ return '<label style="display:flex;gap:6px;align-items:center;margin:3px 0"><input type="checkbox" data-jg-must="' + esc(x.id) + '"' + (mustSign(x.id) ? ' checked' : '') + (isAdmin() ? '' : ' disabled') + '> ' + esc(x.title) + ' — must be signed by the customer before work starts</label>'; }).join('');
  if (isAdmin()) h += '<div style="display:flex;gap:6px;margin-top:6px"><input type="text" data-jg-newslot placeholder="+ another required form (its name)" aria-label="Another required form" style="flex:1;min-height:36px"><button type="button" data-jg-addslot style="min-height:36px">+ add</button></div>';
  return h + '</div>';
}

/* ── signed? (the portal's sign request, or a wet-signed copy filed on the job) ── */
function call(fn, body){ return W.fetch(fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; }); }
function refOf(pid, slot){ return 'envf_' + s(slot).replace(/^envf_/, '') + '_' + s(pid); }
function reqs(pid){
  var c = S.req[pid]; if (c && Date.now() - c.at < 60e3) return c.items;
  if (!c || !c.asking) { S.req[pid] = { at: c ? c.at : 0, items: c ? c.items : [], asking: true };
    call(SIGN_FN, { action: 'list', projectId: pid }).then(function(j){ S.req[pid] = { at: Date.now(), items: j && j.ok ? arr(j.items) : [] }; place(); }); }
  return c ? c.items : [];
}
function signed(p, f){
  var w = p.envForms && p.envForms[f.id]; if (w && w.signed) return true;
  return reqs(s(p.id)).some(function(r){ return s(r.refId) === refOf(p.id, f.id) && r.status === 'signed'; });
}
/* patch ESTFIX (owner 12/4: "environmental forms should be in here too"): the forms are the CRM's own ☣️ Lead & asbestos papers
   (patch LEADASB — Lead 01 / 02, Asbestos 01 before work starts), tracked on the job's ☣️ Lead & asbestos card with ✓ Given.
   Forms uploaded to Company documents → ☣️ Environmental required forms are extras on top (none needed). */
var LA_FILE = '/company-docs/01667c529f454cf1/', LA_DOCS = { L01: ['Lead 01 — Renovate Right acknowledgment', 'GrayCo_Lead_01_PreRenovation_Pamphlet_Acknowledgment.docx'], L02: ['Lead 02 — Child-occupied facility notice', 'GrayCo_Lead_02_Child_Occupied_Facility_Notice.docx'], A01: ['Asbestos 01 — Disclosure & acknowledgment', 'GrayCo_Asbestos_01_Customer_Disclosure_Acknowledgment.docx'] };
function laPapers(p){ var N = []; try { N = W._gcLeadAsb && W._gcLeadAsb.need ? W._gcLeadAsb.need(p) || [] : []; } catch (e) {} return N.filter(function(x){ return x && LA_DOCS[x.k]; }).map(function(x){ return { id: 'la_' + x.k, title: LA_DOCS[x.k][0], file: LA_FILE + LA_DOCS[x.k][1], must: true, la: true, signed: !!x.given }; }); }
function laFilled(p){ var a = p && p.leadAsb; return !!(a && typeof a === 'object' && (a.yearBuilt || a.leadFound || a.asbFound || a.disturbsPaint != null || a.none)) || !!(p && p.yearBuilt); }
/* ── the gates of a job ── */
function depositPaid(p){ try { return !!(W._gcPropTerms && W._gcPropTerms.depositPaid && W._gcPropTerms.depositPaid(p)); } catch (e) { return false; } }
function gates(p){
  if (!p) return [];
  var out = [], ov = p.gateOverride || {}, k = kind(p);
  if (k === 'environmental') {
    var F = laPapers(p).concat(forms().filter(function(f){ return f.must; }).map(function(f){ return Object.assign({ signed: signed(p, f) }, f); })), n = F.filter(function(f){ return f.signed; }).length;
    if (!F.length) { if (!laFilled(p)) out.push({ id: 'envforms', blocked: false, none: true, text: 'Fill in the ☣️ Lead & asbestos card', forms: [] }); }
    else out.push({ id: 'envforms', blocked: n < F.length && !ov.envforms, over: n < F.length && ov.envforms ? ov.envforms : null, text: '⛔ Required environmental forms not signed (' + (F.length - n) + ' of ' + F.length + ')', field: 'Do not start — forms not signed', forms: F });
  }
  if (p.drawPlan && p.drawPlan.key === 'nc') {
    var paid = depositPaid(p);
    out.push({ id: 'deposit', blocked: !paid && !ov.deposit, over: !paid && ov.deposit ? ov.deposit : null, text: '⛔ Deposit not paid — don\'t start', field: 'Do not start — deposit not paid' });
  }
  return out;
}
function blocked(p){ return gates(p).filter(function(g){ return g.blocked; }); }
function setProj(pid, fn){
  var L = arr(C().projects).map(function(p){ return p && s(p.id) === s(pid) ? fn(Object.assign({}, p)) : p; });
  if (typeof W._setProjects === 'function') W._setProjects(function(l){ return (Array.isArray(l) ? l : []).map(function(p){ return p && s(p.id) === s(pid) ? fn(Object.assign({}, p)) : p; }); });
  try { if (W._gcApplySync) W._gcApplySync('projects', L); } catch (e) {}
  try { if (W._crm) W._crm.projects = L; } catch (e) {}
}
function logTo(x, what, extra){ x.gateLog = arr(x.gateLog).concat([Object.assign({ at: nowIso(), what: what, by: myName() || 'System' }, extra || {})]).slice(-50); return x; }
function override(pid, gate, why){
  if (!isAdmin() || !s(why)) return false;
  setProj(pid, function(x){ x.gateOverride = Object.assign({}, x.gateOverride || {}); x.gateOverride[gate] = { by: myName(), at: nowIso(), why: s(why).slice(0, 300) }; return logTo(x, 'override ' + gate, { why: s(why).slice(0, 300) }); });
  later(place, 30); return true;
}
/* a wet-signed copy (staff upload) */
function signedWet(pid, slot, file){
  if (!file || typeof W._gcStoreFile !== 'function') return Promise.resolve(false);
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: pid, name: file.name })).then(function(m){
    if (!m || !m.ref) return false;
    setProj(pid, function(x){ x.envForms = Object.assign({}, x.envForms || {}); x.envForms[slot] = { signed: true, how: 'wet', ref: m.ref, name: s(file.name), at: nowIso(), by: myName() }; return logTo(x, 'signed copy filed', { slot: slot }); });
    later(place, 30); return true;
  }, function(){ return false; });
}
/* a signed link to an uploaded form (the company library's own docs-url) */
function fileUrl(docId){
  var A = W.__GC_AUTH__; if (!A || typeof A.fresh !== 'function') return Promise.resolve('');
  return Promise.resolve(A.fresh()).then(function(x){ return W.fetch('/.netlify/functions/gc-portal', { method: 'POST', headers: { Authorization: 'Bearer ' + (x && x.access_token), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'docs-url', id: docId }) }); })
    .then(function(r){ return r.json(); }).then(function(j){ return j && j.ok ? s(j.url) : ''; }, function(){ return ''; });
}
/* 📄 Paperwork: the environmental forms of the job (estflow docsFor) */
function packetDocs(p){
  if (!p || kind(p) !== 'environmental') return [];
  return laPapers(p).map(function(f){ return { id: f.id, name: 'Required form — ' + f.title + ' (sign before work starts)', env: true, href: f.file, make: function(){ return Promise.resolve('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(f.title) + '</title></head><body data-gc-envform="' + esc(f.id) + '" style="font:14px Arial;padding:16px"><p>' + esc(f.title) + '</p><p><a href="' + esc(f.file) + '" download>⬇ Download the form (Word)</a></p></body></html>'); } }; }).concat(forms().map(function(f){ return { id: f.id, name: 'Required form — ' + f.title + (f.must ? ' (sign before work starts)' : ''), env: true, make: function(){ return fileUrl(f.docId).then(function(u){ if (!u) return ''; return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(f.title) + '</title><style>html,body{margin:0;height:100%}embed{width:100%;height:100%;border:0}</style></head><body data-gc-envform="' + esc(f.id) + '"><embed src="' + esc(u) + '" type="application/pdf"><p style="font:12px Arial;padding:6px"><a href="' + esc(u) + '">' + esc(f.name) + '</a></p></body></html>'; }); } }; }));
}
/* the forms to the customer's portal (to sign, with the proposal — portal only, nothing e-mailed) */
function postForms(pid){
  var p = proj(pid); if (!p || kind(p) !== 'environmental' || p.portalOff) return Promise.resolve({ ok: false, why: 'not an environmental job' });
  var F = forms().filter(function(f){ return f.must && f.ref; }); if (!F.length) return Promise.resolve({ ok: false, why: 'no forms uploaded' });
  return Promise.all(F.map(function(f){ return call(SIGN_FN, { action: 'request', projectId: s(pid), kind: 'doc', refId: refOf(pid, f.id), title: f.title, docRef: f.ref, docName: f.name, portalOnly: true, note: 'Required before work starts — please read and sign.' }); }))
    .then(function(r){ S.req[pid] = null; S.log.push({ at: nowIso(), pid: s(pid), n: r.length }); return { ok: r.every(function(x){ return x && x.ok; }), n: r.length }; });
}
function wrapPost(){
  var E = W._gcEstFlow; if (!E || typeof E.post !== 'function' || E.post.__gcJG) return;
  var f = E.post, w = function(pid){ var r = f.apply(this, arguments); Promise.resolve(r).then(function(x){ if (x && x.ok && !x.already) postForms(pid); }); return r; }; w.__gcJG = true; E.post = w;
}

/* ── where it shows: the desk job page, GrayCo Field's job page ── */
function css(){ if (D.getElementById('gcjg-css')) return; var x = D.createElement('style'); x.id = 'gcjg-css'; x.textContent = '.gcjg{box-sizing:border-box;max-width:100%;margin:8px 0;padding:10px 12px;border:1px solid #fecaca;border-left:4px solid #b91c1c;border-radius:10px;background:#fef2f2;color:#7f1d1d;font:13px Inter,-apple-system,Arial,sans-serif;overflow-wrap:anywhere}.gcjg.ok{border-color:#bbf7d0;border-left-color:#15803d;background:#f0fdf4;color:#14532d}.gcjg.note{border-color:#fde68a;border-left-color:#b45309;background:#fffbeb;color:#78350f}.gcjg b{display:block}.gcjg .m{font-size:12px;margin-top:4px}.gcjg .a{margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}.gcjg input[type=text]{min-height:36px;border:1px solid #fca5a5;border-radius:8px;padding:4px 8px;flex:1 1 160px;min-width:0}.gcjg button,.gcjg label.up{min-height:36px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:600 12.5px Inter,Arial,sans-serif;padding:4px 10px;cursor:pointer}.gcjg .f{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 0}.gcjg .f span{flex:1 1 160px}[data-gate-warn]{display:block;margin:4px 0;color:#b91c1c;font:600 12.5px Inter,Arial,sans-serif}'; (D.head || D.documentElement).appendChild(x); }
function html(p){
  var G = gates(p); if (!G.length) return '';
  var r = myRole(), staff = ['admin', 'pm', 'office', 'estimator'].indexOf(r) >= 0, out = [];
  G.forEach(function(g){
    if (g.none) { if (staff) out.push('<div class="gcjg note" data-jg="none"><b>☣️ Fill in the Lead &amp; asbestos card</b><div class="m">This is an environmental job — fill in the ☣️ Lead &amp; asbestos card on this job (year built, lead / asbestos found). Its papers (Lead 01, Asbestos 01, …) are the forms the customer signs before work starts.</div></div>'); return; }
    if (!g.blocked && !g.over) return;
    if (!staff) { if (g.blocked) out.push('<div class="gcjg" data-jg="' + g.id + '" data-jg-field="1"><b>⛔ ' + esc(g.field) + '</b></div>'); return; }
    var h = '<div class="gcjg' + (g.over ? ' ok' : '') + '" data-jg="' + g.id + '"><b>' + (g.over ? '✓ ' + esc(g.text.replace(/^⛔ /, '')) + ' — overridden by ' + esc(g.over.by) + ': ' + esc(g.over.why) : esc(g.text)) + '</b>';
    if (g.id === 'envforms') h += g.forms.map(function(f){ return '<div class="f"><span>' + (f.signed ? '✅ ' : '✍️ ') + esc(f.title) + (f.signed ? (f.la ? ' — given' : ' — signed') : (f.la ? ' — not given yet' : ' — not signed')) + '</span>' + (f.la ? (f.signed ? '' : '<a href="' + esc(f.file) + '" download>📄 Form</a>') : f.signed ? '' : '<label class="up">⬆ Signed copy<input type="file" accept="application/pdf,image/*" data-jg-wet="' + esc(f.id) + '" data-jg-pid="' + esc(p.id) + '" hidden></label>') + '</div>'; }).join('') + '<div class="m">Lead / asbestos papers: mark ✓ Given on the ☣️ Lead &amp; asbestos card once signed. Uploaded extra forms go to the customer\'s portal with the proposal; 📄 Paperwork has them all to print.</div>';
    if (g.blocked && r === 'admin') h += '<div class="a"><input type="text" data-jg-why placeholder="Reason to start anyway" aria-label="Reason"><button type="button" data-jg-a="override" data-jg-gate="' + g.id + '" data-jg-pid="' + esc(p.id) + '">Override (admin)</button></div>';
    out.push(h + '</div>');
  });
  return out.join('');
}
function openPid(){ var dash = D.getElementById('_gcJobDash'); if (dash && dash.getAttribute('data-gcef-pid')) return dash.getAttribute('data-gcef-pid'); try { var op = W._gcOpenProject; return op && op.id ? s(op.id) : ''; } catch (e) { return ''; } }
function place(){
  try {
    css(); var pid = openPid(), p = proj(pid), h = p ? html(p) : '', box = D.querySelector('[data-jg-host]');
    if (box && (!h || box.getAttribute('data-jg-host') !== pid)) { box.remove(); box = null; }
    if (!h) return;
    if (!box) { box = D.createElement('div'); box.setAttribute('data-jg-host', pid); box.setAttribute('data-gc-keep', '1'); box.setAttribute('role', 'status'); }
    if (box.__h !== h && !box.contains(D.activeElement)) { box.innerHTML = h; box.__h = h; }
    var dash = D.getElementById('_gcJobDash');
    if (dash && D.body.contains(dash)) { if (box.parentNode !== dash) dash.insertBefore(box, dash.firstChild); }
    else { var a = D.querySelector('main .gc-jobhead') || D.querySelector('.gc-jobhead'); if (a && a.parentNode && a.nextSibling !== box) a.parentNode.insertBefore(box, a.nextSibling); }
  } catch (x) { warn(x); }
}
/* the same warning when a start date is set or the job is moved to active (inline, under the field) */
function warnAt(el, p){
  var B = blocked(p); var nx = el.nextElementSibling && el.nextElementSibling.hasAttribute && el.nextElementSibling.hasAttribute('data-gate-warn') ? el.nextElementSibling : null;
  if (!B.length) { if (nx) nx.remove(); return; }
  if (!nx) { nx = D.createElement('span'); nx.setAttribute('data-gate-warn', '1'); nx.setAttribute('role', 'alert'); el.parentNode.insertBefore(nx, el.nextSibling); }
  nx.textContent = B.map(function(g){ return g.text; }).join(' · ') + (isAdmin() ? ' — override it on the job page with a reason.' : ' — ask an admin.');
}
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var p = proj(openPid()); if (!p) return;
  var nm = low([t.id, t.name, t.getAttribute('aria-label'), t.getAttribute('placeholder')].join(' ')), lab = t.id ? D.querySelector('label[for="' + t.id + '"]') : null; nm += ' ' + low(lab && lab.textContent);
  var isStart = t.type === 'date' && /start/.test(nm), isActive = t.tagName === 'SELECT' && /status|stage/.test(nm + ' ' + low(t.className)) && /active|in.?progress|started|underway/i.test(s(t.value));
  if (isStart || isActive) warnAt(t, p);
  if (t.hasAttribute('data-jg-wet') && t.files && t.files[0]) signedWet(t.getAttribute('data-jg-pid'), t.getAttribute('data-jg-wet'), t.files[0]);
  if (t.hasAttribute('data-jg-must')) setMust(t.getAttribute('data-jg-must'), t.checked).then(function(){ place(); });
}, true);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-jg-a],[data-jg-addslot]') : null; if (!b) return;
  if (b.hasAttribute('data-jg-addslot')) { var inp = D.querySelector('[data-jg-newslot]'); ev.preventDefault(); addSlot(inp && inp.value).then(function(){ if (inp) inp.value = ''; try { if (W._gcCompanyLib && W._gcCompanyLib.render) W._gcCompanyLib.render(); } catch (e) {} }); return; }
  ev.preventDefault();
  var a = b.getAttribute('data-jg-a');
  if (a === 'folder') { try { W._gcOpenCompanyDocuments('envreq'); } catch (e) {} return; }
  if (a === 'override') { var w = b.closest('.gcjg') && b.closest('.gcjg').querySelector('[data-jg-why]'); if (!override(b.getAttribute('data-jg-pid'), b.getAttribute('data-jg-gate'), w && w.value) && w) { w.placeholder = 'A reason is needed'; w.focus(); } }
}, true);

/* rides the CRM's own render (no timer of its own) */
(function(){ var prev = W.__gcCrmBox; W.__gcCrmBox = function(o){ var r = typeof prev === 'function' ? prev(o) : o; try { wrapPost(); later(place, 0); } catch (e) {} return r; }; })();
later(function(){ wrapPost(); load(); }, 1500);
W._gcJobGate = { packetDocs: packetDocs, fileUrl: fileUrl, gates: gates, blocked: blocked, slots: slots, forms: forms, mustSign: mustSign, setMust: setMust, addSlot: addSlot, override: override, place: place, postForms: postForms, signedWet: signedWet, folderExtra: folderExtra, refOf: refOf, SLOTS: SLOTS, html: html, load: load };
try { console.log('[GC] ⛔ Start-of-work gates — environmental required forms, new-construction deposit (patch ESTFLOW) — _gcJobGate'); } catch (e) {}
})();
