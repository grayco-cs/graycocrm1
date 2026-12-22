/* __GC_PATCH_STATELIC__ — patch STATELIC (owner 12/11: "when making estimate in CRM make sure we have the correct license number for the
   correct state we are doing work in and the auto 3.5% contractor tax for MS jobs"; clarified: "the template in CRM will have all 3").
   The rules are /statelic-core.js (window.GCStateLic, shared with netlify/functions/_lib/statetax.js). This part is the page:

   • LICENSES BY STATE — ONE table per company (gc_kv "gc_state_licenses"; ⚙ Admin settings → 🪪 Licenses by state & MS tax; admins
     edit, everyone reads). GrayCo Construction starts with TN #85034 BCB · AR #0486990627 · MS #27769; Mitigation / Environmental
     start empty (their numbers are entered by an admin, never made up). The old "Licenses by state" list in ⚙ Proposal rules reads it.
   • THE WORK STATE — from the job's / lead's job-site address (state field, else the address, else the ZIP). The Estimate Builder's
     state follows it when an estimate is opened or started for a job (it used to stay at whatever the last estimate had, TN by
     default, and an address without "MS" — a ZIP only, a city — never turned the tax on). A person can override it per estimate
     (chips under the address); an override that disagrees shows "⚠ Job address is in X". Unknown → nothing is said or asked (patch STATEQUIET).
   • PAPERS — the letterhead (window._gcDocHeader / _gcPdfLogo) of a job's paper prints the job's state license FIRST, bold
     ("Mississippi License #27769 · TN #85034 BCB · AR #0486990627"); company-wide papers keep the usual line. No license on
     file for the job's state / unknown state → the usual line and a staff-only notice (never printed).
   • MS CONTRACTOR TAX — window._gcMsTax.forJob(job) → { state, msPct, applies, mode, reason } for every estimator (Estimate
     Builder, PlanBuilder, plans-to-bid drafts, 3D estimates, change orders, pay apps). Setting: every MS job (default) or only
     contracts over $75,000, or only non-residential contracts over $10,000 (the rule the contract paper cites; residential / insurance =
     _lib/bidkinds.js isResidential) — an estimate the setting leaves out carries settings.msTaxWaived = true, and the contract paper's
     wording follows the mode (_gcMsTax.contractNote). The staff notice is an in-page banner (#gc-statelic-warn), never a dialog.
   No dialogs (no alert / confirm / prompt). */
(function(W){
'use strict';
if (W.__GC_PATCH_STATELIC__) return; W.__GC_PATCH_STATELIC__ = true;
var C = W.GCStateLic, D = W.document;
if (!C) { try { console.warn('[GC] patch STATELIC: statelic-core.js did not load'); } catch (e) {} return; }
var LK = 'gc_state_licenses_v1';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function lsGet(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function today(){ try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function meName(){ try { var m = W._gcMeNow || {}; return s(m.name || m.email); } catch (e) { return ''; } }

/* ── the table ── */
var T = C.normTable(lsGet(LK));
function creds(){ try { return { u: s(localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''), k: s(localStorage.getItem('grayco_sb_key')) }; } catch (e) { return { u: '', k: '' }; } }
function pull(){
  var c = creds(); if (!c.u || !c.k || !W.fetch) return Promise.resolve(null);
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value&key=eq.' + C.KV_KEY, { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }).then(function(rows){ if (!Array.isArray(rows) || !rows[0]) return null; var v = rows[0].value;
      if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      if (v && typeof v === 'object' && v.companies) { T = C.normTable(v); lsSet(LK, v); repaint(); } return v; }).catch(function(){ return null; });
}
function canEdit(){ try { return !!(W._gcCo && typeof W._gcCo.canEdit === 'function' && W._gcCo.canEdit()); } catch (e) { return false; } }
function save(next){
  if (!canEdit()) return Promise.resolve({ ok: false, why: 'Only an admin can change the licenses.' });
  var v = C.normTable(next); v.updatedAt = new Date().toISOString(); v.by = meName();
  T = v; lsSet(LK, v); repaint();
  var c = creds(); if (!c.u || !c.k || !W.fetch) return Promise.resolve({ ok: false, why: 'Saved on this computer only (not signed in to the database).' });
  var was = W.__GC_MANUAL_SAVE__; try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key: C.KV_KEY, value: v, updated_at: v.updatedAt }) })
    .then(function(r){ return { ok: !!(r && r.ok), why: r && r.ok ? '' : 'The database did not take it — try again.' }; }, function(){ return { ok: false, why: 'No connection — try again.' }; })
    .then(function(x){ try { W.__GC_MANUAL_SAVE__ = was; } catch (e) {} return x; });
}

/* ── jobs ── */
function crm(){ return W._crm || {}; }
function find(list, id){ id = s(id); if (!id) return null; var l = arr(list); for (var i = 0; i < l.length; i++) if (l[i] && s(l[i].id) === id) return l[i]; return null; }
function companyOf(job){ try { if (job && typeof job === 'object' && W._gcCo) { if (job.companyId && W._gcCo.valid && W._gcCo.valid(job.companyId)) return job.companyId; if (W._gcCo.ofJob) return W._gcCo.ofJob(job); } } catch (e) {} return 'construction'; }
/* the job of an estimate (its job, else its lead, else its own address); the estimate's override wins */
function jobOfEst(est){
  if (!est) return null;
  var p = find(crm().projects, est.pid || est.projectId || est.jobId) || find(crm().leads, est.leadId);
  if (!p) { try { p = W._gcEstTpl && W._gcEstTpl.jobOfEst ? W._gcEstTpl.jobOfEst(est) : null; } catch (e) { p = null; } }
  var ov = C.code(est.jobStateOverride);
  if (p) return ov ? Object.assign({}, p, { siteState: ov }) : p;
  var o = { address: s(est.address || est.projAddress || est.location), companyId: est.companyId }; if (ov) o.siteState = ov;
  return o;
}
function lineFor(job, o){ o = o || {}; return C.lineFor(job, { table: T, company: o.company || companyOf(job), today: today() }); }
function rewrite(html, job, o){
  o = o || {}; if (typeof html !== 'string' || !html || !job) return html;
  var L = lineFor(job, o); staffWarn(L);
  return C.rewrite(html, job, { table: T, company: L.company, line: L, html: o.html !== false });
}

/* ── staff-only notice (in the CRM, never on the paper) ── */
var lastWarn = {};
function staffWarn(L){
  if (!L || !L.warning || L.level === 'unknown') return;   /* patch STATEQUIET: no state on the address = nothing to say */
  var sd = D.getElementById('ej-state-display'); if (!sd || !sd.offsetParent) return;   /* only while an estimate is on screen — never over another page */
  var k = L.warning, t = Date.now(); if (lastWarn[k] && t - lastWarn[k] < 30000) return; lastWarn[k] = t;
  try { console.warn('[GC STATELIC] ' + L.warning); } catch (e) {}
  try {
    var box = D.getElementById('gc-statelic-warn');
    if (!box) { box = D.createElement('div'); box.id = 'gc-statelic-warn'; box.setAttribute('role', 'status'); box.style.cssText = 'position:fixed;right:16px;bottom:calc(' + (W.innerWidth < 700 ? 96 : 16) + 'px + env(safe-area-inset-bottom,0px));z-index:2147483000;max-width:360px;background:#FEF3C7;color:#78350F;border:1px solid #D97706;border-radius:10px;padding:10px 12px;font:600 13px/1.4 Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.18)'; (D.body || D.documentElement).appendChild(box); }
    box.innerHTML = '⚠ ' + esc(L.warning) + '<div style="font-weight:400;font-size:11px;margin-top:3px">Staff only — not printed on the paper. <a href="#" data-gcsl-open="1" style="color:#92400E">Licenses by state</a> · <a href="#" data-gcsl-x="1" style="color:#92400E">dismiss</a></div>';
    box.style.display = 'block'; clearTimeout(box._t); box._t = setTimeout(function(){ box.style.display = 'none'; }, 14000);
  } catch (e) {}
}
D.addEventListener('click', function(ev){
  var a = ev.target && ev.target.closest ? ev.target.closest('[data-gcsl-open],[data-gcsl-x]') : null; if (!a) return;
  ev.preventDefault(); var b = D.getElementById('gc-statelic-warn'); if (b) b.style.display = 'none';
  if (a.hasAttribute('data-gcsl-open')) openSettings();
}, true);

/* ── the paper being made right now (a job's paper sets it; the letterhead reads it) ── */
var CTX = null;
function setDocJob(job, ms){ CTX = job ? { job: job, until: Date.now() + (ms || 5000) } : null; }
function docJob(){ return CTX && CTX.until > Date.now() ? CTX.job : null; }
/* the letterhead's license line (HTML) for a job, or null to keep the usual line */
function headLine(job){ job = job || docJob(); if (!job) return null; var L = lineFor(job); staffWarn(L); return L.hasLicense ? L.html : null; }
function pdfLine(job){ job = job || docJob(); if (!job) return null; var L = lineFor(job); staffWarn(L); return L.hasLicense ? L.text : null; }
function rewriteDoc(html){ var j = docJob(); return j ? rewrite(html, j, { html: true }) : html; }
/* 📚 Forms & Docs (window.gcDocLib.generate(docId, job, filled) / generate(docId, filled)): the job of the paper being made */
function wrapDocLib(){
  var L = W.gcDocLib; if (!L || typeof L.generate !== 'function') return false; if (L.generate.__gcsl) return true;
  var o = L.generate;
  L.generate = function(docId, proj, filled){
    var p = proj && typeof proj === 'object' ? proj : null, f = p ? (filled === undefined ? true : !!filled) : !!proj;
    if (!p && f) { try { p = (L.selectedProject && L.selectedProject()) || (crm().openProject) || null; } catch (e) { p = null; } }
    setDocJob(f ? p : null, 10000);
    var r; try { r = o.apply(this, arguments); } catch (e) { setDocJob(null); throw e; }
    if (r && typeof r.then === 'function') r.then(function(){ setDocJob(null); }, function(){ setDocJob(null); }); else setDocJob(null);
    return r;
  };
  L.generate.__gcsl = true; return true;
}
/* other patches wrap generate too (DL3 / DL5): keep this one outermost for a minute after load */
wrapDocLib(); var dlT = 0, dlI = setInterval(function(){ wrapDocLib(); if (++dlT > 120) clearInterval(dlI); }, 500);

/* ── the Mississippi contractor tax ── */
function mode(){ return C.MODES.indexOf(T.msTaxMode) >= 0 ? T.msTaxMode : 'all'; }
var MsTax = W._gcMsTax = {
  forJob: function(job, o){ o = o || {}; var r = C.msTax(job, { table: T, mode: o.mode, pct: o.pct, amount: o.amount, residential: o.residential }); return r; },
  contractNote: function(job, amount){ return C.contractNote(job, { table: T, amount: amount || null }); },
  forEst: function(est, o){ o = o || {}; est = est || {}; var j = jobOfEst(est); return C.msTax(j, { table: T, pct: est.settings && est.settings.msContractorTax, amount: o.amount, residential: C.isResidential(j) || C.isResidential({ type: est.jobType }) }); },
  stateOf: function(job){ return C.stateOfJob(job).state; },
  settingsFor: function(st, job, o){ o = o || {}; return C.settingsFor(st, job, { table: T, amount: o.amount, override: o.override }); },
  includedIn: C.includedIn, mode: mode, THRESHOLD: C.THRESHOLD
};

/* ── the Estimate Builder ── */
function bOk(){ try { return typeof settings !== 'undefined' && typeof openSlots !== 'undefined' && typeof activeSlot !== 'undefined'; } catch (e) { return false; } }
function bSlot(){ try { return openSlots[activeSlot] || null; } catch (e) { return null; } }
function val(id){ var e = D.getElementById(id); return e ? s(e.value) : ''; }
function savedEst(sl){ try { var id = sl && sl._savedEstId; return id ? arr(estimates).filter(function(e){ return e && e.id === id; })[0] || null : null; } catch (e) { return null; } }
/* the job this builder tab is for: the tab's job, its saved estimate's job / lead, else the job its PO / name matches */
function bLinked(sl){
  var pid = sl && (sl.pid || sl._pid || (sl.fields && sl.fields.pid)), p = find(crm().projects, pid);
  if (!p) { var e = savedEst(sl); if (e) p = find(crm().projects, e.pid || e.projectId || e.jobId) || find(crm().leads, e.leadId); }
  if (!p && sl && sl._gcLeadId) p = find(crm().leads, sl._gcLeadId);
  if (!p) { try { p = typeof _gcLinkedProject === 'function' ? _gcLinkedProject() : null; } catch (e) { p = null; } }
  return p || null;
}
function bOverride(sl){ sl = sl || bSlot(); if (!sl) return ''; if (sl.stateOverride === undefined) { var e = savedEst(sl); if (e && C.code(e.jobStateOverride)) sl.stateOverride = C.code(e.jobStateOverride); } return C.code(sl.stateOverride); }
/* what the builder decided last: { state, det, ov, job, mismatch } */
var BLAST = null;
function bJob(){ var b = BLAST || {}; var j = b.job ? Object.assign({}, b.job) : { address: val('ej-address') }; if (b.state) j.siteState = b.state; else { delete j.siteState; delete j.state; delete j.jobState; } return j; }
/* residential (the _lib/bidkinds.js rule): the tab's job, else the builder's Job type */
function bResidential(){ var j = BLAST && BLAST.job; if (j && (j.projectType || j.type || j.jobType) && C.isResidential(j)) return true; if (j && (j.projectType || j.type || j.jobType)) return false; return C.isResidential({ type: val('ej-type') }); }
function preTax(){
  try { var was = settings.msTaxWaived; settings.msTaxWaived = true; var t = 0; arr(lines).forEach(function(l){ t += lineCharge(l); }); settings.msTaxWaived = was; return t; } catch (e) { return 0; }
}
function updWaiver(){
  if (!bOk()) return;
  if (settings.jobState !== 'MS' || mode() === 'all') { settings.msTaxWaived = false; if (BLAST) BLAST.why = ''; return; }
  var was = !!settings.msTaxWaived, pt = preTax(), r = C.msTax('MS', { mode: mode(), amount: pt > 0 ? pt : null, residential: bResidential() });
  settings.msTaxWaived = !r.applies; if (BLAST) BLAST.why = r.applies ? '' : r.reason;
  if (was !== settings.msTaxWaived && BLAST && BLAST.state === 'MS') { try { paint(BLAST); if (settings.msTaxWaived) removeMsBanner(); else addMsBanner(); } catch (e) {} }
}
var CHIP = 'display:inline-block;margin:2px 3px 0 0;padding:1px 8px;border-radius:999px;border:1px solid var(--bdr2,#bbb);background:var(--bg,#fff);color:var(--text,#222);font-size:11px;font-weight:700;cursor:pointer';
function chips(cur){
  var opts = Object.keys(C.NAMES).filter(function(k){ return ['TN', 'MS', 'AR'].indexOf(k) < 0; }).map(function(k){ return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + k + ' — ' + esc(C.NAMES[k]) + '</option>'; }).join('');
  return '<span data-gcsl-chips="1" style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:0">' + ['TN', 'MS', 'AR'].map(function(k){ return '<button type="button" data-gcsl-pick="' + k + '" style="' + CHIP + (cur === k ? ';outline:2px solid var(--amber,#b45309)' : '') + '">' + k + '</button>'; }).join('')
    + '<select data-gcsl-other="1" style="font-size:11px;margin:2px 3px 0 0;max-width:110px"><option value="">Other…</option>' + opts + '</select>'
    + (cur ? '<button type="button" data-gcsl-pick="" style="' + CHIP + '">Auto</button>' : '') + '</span>';
}
function paint(b){
  var disp = D.getElementById('ej-state-display'); if (!disp) return;
  var fin = b.state, ws = settings.msTaxWaived, L = fin ? lineFor(fin, { company: companyOf(b.job) }) : null, srcTxt = b.ov ? 'override' : ({ field: 'job', address: 'job address', zip: 'ZIP', city: 'city' })[b.det.source] || '';
  var h = '', bg = '', bd = '';
  if (fin) {   /* patch STATEQUIET: not known → the line is not there, nobody is asked to pick */
    if (fin === 'MS' && !ws) { h = '<span style="color:var(--amber);font-weight:700">⚠ Mississippi — ' + esc(settings.msContractorTax || 3.5) + '% contractor tax added to all lines</span>'; bg = 'rgba(186,117,23,0.08)'; bd = 'var(--amber)'; }
    else if (fin === 'MS') h = '<span data-gcsl-waived="1" style="color:var(--green)">MS — no contractor tax: ' + esc(b.why || 'the \u2699 MS tax setting leaves it out') + '</span>';
    else h = '<span style="color:var(--green)">' + esc(fin) + ' — no MS contractor tax</span>';
    h += L && L.hasLicense ? ' <span data-gcsl-lic="1" style="color:var(--text2);font-size:11px">· ' + esc(L.primary) + '</span>' : ' <span data-gcsl-nolic="1" style="color:var(--red,#b91c1c);font-weight:700;font-size:11px">· ⚠ ' + esc(L ? L.warning : '') + '</span>';
    if (srcTxt) h += ' <span style="color:var(--text3,#888);font-size:10px">(' + srcTxt + ')</span>';
    if (b.mismatch) h += '<div data-gcsl-mismatch="1" style="width:100%;color:var(--red,#b91c1c);font-weight:700;font-size:11px">' + esc(b.mismatch) + ' — <button type="button" data-gcsl-pick="" style="' + CHIP + '">Use ' + esc(b.det.state) + '</button></div>';
    h += '<details data-gcsl-ovr="1" style="width:100%;font-size:11px"' + (b.ov ? ' open' : '') + '><summary style="cursor:pointer;color:var(--text2)">Change state</summary>' + chips(b.ov) + '</details>';
  }
  disp.style.flexWrap = 'wrap'; disp.style.gap = '4px'; disp.innerHTML = h; disp.style.background = bg; disp.style.borderColor = bd; disp.style.visibility = fin ? '' : 'hidden';
  if (L && !L.hasLicense) staffWarn(L);
}
function detect(addr){
  if (!bOk()) return;
  var sl = bSlot(), job = bLinked(sl);
  var fromField = C.stateOfJob(s(addr == null ? val('ej-address') : addr)), fromJob = job ? C.stateOfJob(job) : { state: '' };
  var more = fromJob.state || fromField.state ? null : [savedEst(sl), job && job.leadId ? find(crm().leads, job.leadId) : null].map(function(x){ return x ? C.fromAddress(C.addrOf(x)) : null; }).filter(function(r){ return r && r.state; })[0];   /* patch STATEQUIET: the saved estimate's (its plan's) address, the lead's */
  var det = fromJob.state ? fromJob : more ? { state: more.state, source: more.source || 'address' } : fromField, ov = bOverride(sl), fin = ov || det.state;
  var mm = ov ? C.mismatch(fromJob.state ? job : s(addr), ov) : '';
  if (!mm && fromJob.state && fromField.state && fromField.state !== fromJob.state) mm = '⚠ The address typed here is in ' + fromField.state + '; the job address is in ' + fromJob.state;
  var hid = D.getElementById('ej-state'); if (hid) hid.value = fin || '';
  settings.jobState = fin || ''; settings.jobStateSrc = ov ? 'override' : (det.source || 'unknown');
  BLAST = { state: fin, det: det, ov: ov, job: job || { address: s(addr) }, mismatch: mm, why: '' };
  updWaiver();
  paint(BLAST);
  try { if (fin === 'MS' && !settings.msTaxWaived) addMsBanner(); else removeMsBanner(); } catch (e) {}
  try { saveSlotState(); } catch (e) {}
  try { renderLines(); renderSummary(); } catch (e) {}
  return BLAST;
}
function pick(st){ var sl = bSlot(); if (!sl) return; sl.stateOverride = C.code(st) || ''; detect(val('ej-address')); }
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcsl-pick]') : null; if (!b || !b.closest('#ej-state-display')) return; ev.preventDefault(); pick(b.getAttribute('data-gcsl-pick')); }, true);
D.addEventListener('change', function(ev){ var x = ev.target; if (x && x.hasAttribute && x.hasAttribute('data-gcsl-other') && x.closest('#ej-state-display') && x.value) pick(x.value); }, true);
function wrapRender(){
  if (typeof W.renderLines !== 'function' || W.renderLines.__gcsl) return !!(W.renderLines && W.renderLines.__gcsl);
  var o = W.renderLines; W.renderLines = function(){ try { updWaiver(); } catch (e) {} return o.apply(this, arguments); }; W.renderLines.__gcsl = true; return true;
}
if (!wrapRender()) { var wt = 0, wi = setInterval(function(){ if (wrapRender() || ++wt > 240) clearInterval(wi); }, 500); }
/* a job's estimate opened from the job / lead: its address with city / state / ZIP */
function addrOf(p){ return C.addrOf(p); }

/* ── ⚙ Admin settings → 🪪 Licenses by state & MS tax ── */
var UI = { box: null, draft: null, msg: '' };
var CO_L = { construction: 'GrayCo Construction Services', mitigation: 'GrayCo Mitigation', environmental: 'GrayCo Environmental' };
function draft(){ if (!UI.draft) UI.draft = JSON.parse(JSON.stringify(T)); return UI.draft; }
function inp(attr, v, ph, w, dis){ return '<input ' + attr + ' value="' + esc(v) + '" placeholder="' + esc(ph) + '"' + dis + ' style="width:' + w + ';padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;box-sizing:border-box">'; }
function render(box){
  UI.box = box || UI.box; if (!UI.box) return;
  var d = draft(), ed = canEdit(), dis = ed ? '' : ' disabled';
  var h = '<div data-gcsl-settings="1" style="font-family:Arial,sans-serif;color:#1f2937;max-width:900px">'
    + '<div style="font-size:16px;font-weight:800;margin-bottom:2px">🪪 Licenses by state</div>'
    + '<div style="font-size:12px;color:#4b5563;margin-bottom:10px">Every job paper (estimate, proposal, contract, change order, pay app, invoice, sub scope) prints the license of the state the job is in <b>first and in bold</b>, then the company’s other licenses. A state with no license here: the paper keeps the usual line and staff see “No license on file — check before bidding”. Numbers are never made up — Mitigation and Environmental stay empty until an admin enters theirs.</div>';
  C.COMPANIES.forEach(function(co){
    var rows = arr(d.companies[co]);
    h += '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:10px;background:#fff"><div style="font-weight:800;font-size:13px;margin-bottom:6px">' + esc(CO_L[co] || co) + '</div>';
    if (!rows.length) h += '<div style="font-size:12px;color:#92400e;margin-bottom:6px">No licenses entered yet — this company’s job papers show a staff warning until they are.</div>';
    else h += '<div style="display:grid;grid-template-columns:62px 1fr 70px 1.4fr 130px 28px;gap:6px;font-size:11px;color:#6b7280;font-weight:700;margin-bottom:3px"><span>State</span><span>License #</span><span>Class</span><span>Board</span><span>Expires</span><span></span></div>';
    rows.forEach(function(r, i){
      var a = ' data-gcsl-co="' + co + '" data-gcsl-i="' + i + '"';
      h += '<div style="display:grid;grid-template-columns:62px 1fr 70px 1.4fr 130px 28px;gap:6px;margin-bottom:4px;align-items:center">'
        + inp(a + ' data-gcsl-f="state" maxlength="2"', r.state, 'ST', '100%', dis) + inp(a + ' data-gcsl-f="number"', r.number, 'number', '100%', dis)
        + inp(a + ' data-gcsl-f="cls"', r.cls, 'e.g. BCB', '100%', dis) + inp(a + ' data-gcsl-f="board"', r.board, 'licensing board', '100%', dis)
        + '<input type="date"' + a + ' data-gcsl-f="expires" value="' + esc(r.expires) + '"' + dis + ' style="width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;box-sizing:border-box">'
        + (ed ? '<button type="button"' + a + ' data-gcsl-del="1" title="Remove" style="border:1px solid #fca5a5;background:#fff;color:#b91c1c;border-radius:6px;cursor:pointer;height:28px">✕</button>' : '<span></span>') + '</div>';
    });
    if (ed) h += '<button type="button" data-gcsl-add="' + co + '" style="margin-top:2px;padding:4px 10px;border:1px dashed #94a3b8;background:#f8fafc;border-radius:6px;cursor:pointer;font-size:12px;font-weight:700">+ Add a state</button>';
    var ex = rows[rows.length - 1]; if (ex && ex.state && ex.number) { var L = C.lineFor(ex.state, { table: d, company: co }); h += '<div style="font-size:11px;color:#374151;margin-top:6px">A ' + esc(C.NAMES[ex.state] || ex.state) + ' job prints: ' + L.html + '</div>'; }
    h += '</div>';
  });
  h += '<div style="border:1px solid #fcd34d;border-radius:10px;padding:10px;margin-bottom:10px;background:#fffbeb"><div style="font-weight:800;font-size:13px;margin-bottom:4px">Mississippi contractor’s tax (3.5%)</div>'
    + '<label style="display:block;font-size:13px;margin:3px 0"><input type="radio" name="gcsl-mode" value="all" data-gcsl-mode="1"' + (C.MODES.indexOf(d.msTaxMode) < 1 ? ' checked' : '') + dis + '> Apply on <b>every Mississippi job</b> (default)</label>'
    + '<label style="display:block;font-size:13px;margin:3px 0"><input type="radio" name="gcsl-mode" value="over75k" data-gcsl-mode="1"' + (d.msTaxMode === 'over75k' ? ' checked' : '') + dis + '> Apply <b>only to contracts over $75,000</b></label>'
    + '<label style="display:block;font-size:13px;margin:3px 0"><input type="radio" name="gcsl-mode" value="nonres10k" data-gcsl-mode="1"' + (d.msTaxMode === 'nonres10k' ? ' checked' : '') + dis + '> Apply <b>only to non-residential contracts over $10,000</b> (residential / insurance-residential MS jobs: none)</label>'
    + '<div style="font-size:11px;color:#78350f;margin-top:4px">For the owner to decide: Mississippi’s contractor’s tax and Material Purchase Certificate rules are tied to contracts over $75,000; the contract paper has cited the $10,000 non-residential rule. The contract paper\u2019s tax wording follows the mode chosen here. The tax is built into each line’s cost (not man-hours) and the proposal / contract show “Mississippi Contractor’s Tax (3.5%), included in the contract price”. A TN or AR job never gets it.</div></div>';
  h += '<div style="display:flex;gap:8px;align-items:center">' + (ed ? '<button type="button" data-gcsl-save="1" style="padding:8px 16px;background:#15803d;color:#fff;border:0;border-radius:8px;font-weight:800;cursor:pointer">Save</button><button type="button" data-gcsl-reset="1" style="padding:8px 12px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer">Undo changes</button>' : '<span style="font-size:12px;color:#6b7280">Only an admin can change these.</span>')
    + '<span data-gcsl-msg="1" style="font-size:12px;color:#374151">' + esc(UI.msg) + '</span>' + (T.updatedAt ? '<span style="margin-left:auto;font-size:11px;color:#9ca3af">Saved ' + esc(T.updatedAt.slice(0, 10)) + (T.by ? ' by ' + esc(T.by) : '') + '</span>' : '') + '</div></div>';
  UI.box.innerHTML = h;
}
function repaint(){ try { if (UI.box && UI.box.isConnected && !UI.draft) render(); } catch (e) {} }
D.addEventListener('input', function(ev){ var x = ev.target; if (!x || !x.getAttribute || !x.hasAttribute('data-gcsl-f')) return; var d = draft(), r = arr(d.companies[x.getAttribute('data-gcsl-co')])[+x.getAttribute('data-gcsl-i')]; if (!r) return; var f = x.getAttribute('data-gcsl-f'); r[f] = f === 'state' ? s(x.value).toUpperCase() : s(x.value); }, true);
D.addEventListener('change', function(ev){ var x = ev.target; if (x && x.hasAttribute && x.hasAttribute('data-gcsl-mode') && x.checked) draft().msTaxMode = C.MODES.indexOf(x.value) >= 0 ? x.value : 'all'; if (x && x.hasAttribute && x.hasAttribute('data-gcsl-f')) { var d = draft(), r = arr(d.companies[x.getAttribute('data-gcsl-co')])[+x.getAttribute('data-gcsl-i')]; if (r) r[x.getAttribute('data-gcsl-f')] = s(x.value); } }, true);
D.addEventListener('click', function(ev){
  var x = ev.target && ev.target.closest ? ev.target.closest('[data-gcsl-add],[data-gcsl-del],[data-gcsl-save],[data-gcsl-reset]') : null; if (!x || !canEdit()) return;
  ev.preventDefault(); var d = draft();
  if (x.hasAttribute('data-gcsl-add')) { var co = x.getAttribute('data-gcsl-add'); (d.companies[co] = arr(d.companies[co])).push({ state: '', number: '', cls: '', board: '', expires: '' }); UI.msg = ''; render(); }
  else if (x.hasAttribute('data-gcsl-del')) { arr(d.companies[x.getAttribute('data-gcsl-co')]).splice(+x.getAttribute('data-gcsl-i'), 1); UI.msg = 'Removed — Save to keep it.'; render(); }
  else if (x.hasAttribute('data-gcsl-reset')) { UI.draft = null; UI.msg = ''; render(); }
  else if (x.hasAttribute('data-gcsl-save')) {
    var bad = []; C.COMPANIES.forEach(function(co){ arr(d.companies[co]).forEach(function(r){ if ((r.state || r.number) && !(C.code(r.state) && s(r.number))) bad.push((CO_L[co] || co) + ': ' + (r.state || '?')); }); });
    if (bad.length) { UI.msg = 'Each row needs a 2-letter state and a number (' + bad.join(', ') + ').'; render(); return; }
    var dupe = []; C.COMPANIES.forEach(function(co){ var seen = {}; arr(d.companies[co]).forEach(function(r){ var k = C.code(r.state); if (k && seen[k]) dupe.push((CO_L[co] || co) + ' ' + k); seen[k] = 1; }); });
    if (dupe.length) { UI.msg = 'One license per state per company (' + dupe.join(', ') + ').'; render(); return; }
    UI.msg = 'Saving…'; render();
    save(d).then(function(r){ UI.draft = null; UI.msg = r.ok ? 'Saved.' : r.why; render(); });
  }
}, true);
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'statelic', after: 'address', ic: '🪪', t: 'Licenses by state & MS tax', d: 'The license each job paper prints first (by the job’s state, per company) · Mississippi contractor tax setting',
    render: function(box){ UI.draft = null; UI.msg = ''; render(box); pull(); }, count: function(){ return arr(T.companies.construction).length + ' GrayCo licenses' + (T.msTaxMode === 'over75k' ? ' · MS tax over $75k' : T.msTaxMode === 'nonres10k' ? ' · MS tax non-residential over $10k' : ''); } });
  return true;
}
if (!addSection()) { var at = 0, ai = setInterval(function(){ if (addSection() || ++at > 120) clearInterval(ai); }, 500); }
/* the same panel in a window of its own (the staff notice's link, ⚙ Proposal rules) */
function openSettings(){
  var ov = D.getElementById('gc-statelic-ov'); if (ov) ov.remove();
  ov = D.createElement('div'); ov.id = 'gc-statelic-ov'; ov.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.45);overflow:auto;padding:24px 16px;box-sizing:border-box';
  ov.innerHTML = '<div style="max-width:940px;margin:0 auto;background:#f9fafb;border-radius:12px;padding:16px;position:relative;box-shadow:0 12px 40px rgba(0,0,0,.3)"><button type="button" data-gcsl-close="1" style="position:absolute;top:10px;right:10px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:4px 10px;cursor:pointer">✕ Close</button><div data-gcsl-host="1"></div></div>';
  ov.addEventListener('click', function(ev){ if (ev.target === ov || (ev.target.closest && ev.target.closest('[data-gcsl-close]'))) ov.remove(); });
  (D.body || D.documentElement).appendChild(ov); UI.draft = null; UI.msg = ''; render(ov.querySelector('[data-gcsl-host]')); pull();
  return ov;
}

W._gcStateLic = {
  core: C, table: function(){ return T; }, pull: pull, save: save, canEdit: canEdit, openSettings: openSettings, render: render,
  stateOf: function(job){ return C.stateOfJob(job); }, lineFor: lineFor, rewrite: rewrite, jobOfEst: jobOfEst, addrOf: addrOf, companyOf: companyOf,
  setDocJob: setDocJob, docJob: docJob, headLine: headLine, pdfLine: pdfLine, rewriteDoc: rewriteDoc, staffWarn: staffWarn,
  /* the old "licenses by state" map (⚙ Proposal rules) — { ST: number } for a company */
  mapFor: function(co){ var o = {}; arr(T.companies[co || 'construction']).forEach(function(r){ o[r.state] = r.number + (r.cls ? ' ' + r.cls : ''); }); return o; },
  builder: { detect: detect, pick: pick, override: function(){ return bOverride(); }, job: bJob, last: function(){ return BLAST; }, preTax: preTax, updWaiver: updWaiver }
};
setTimeout(pull, 2500);
try { console.log('[GC] 🪪 Licenses by state + MS contractor tax by the job address (patch STATELIC) — window._gcStateLic, window._gcMsTax'); } catch (e) {}
})(window);
